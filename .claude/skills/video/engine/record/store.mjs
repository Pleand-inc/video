// Keeps experience/ on this Mac and the team's database alike. The database is the original; the folder is a copy to read and to write in.
// The text before each change and that of a deleted record are kept there, where no key of the team can remove them (schema.sql).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { neon } from "@neondatabase/serverless";
import { nfc, Stop } from "../base.mjs";
import { ROOT } from "../tools.mjs";

const PLACE = /^(videos|retrospectives|handoffs)\/[^/]+\.(md|json)$/;
const STATE = ".synced.json";   // path -> version and hash of the last text that both sides had
const THEIRS = ".theirs";       // the team's text of a record that was changed on both sides
const hash = body => crypto.createHash("sha1").update(body).digest("hex");

// The database of the team, or null when this Mac has no key. All its answers together are waited for that many milliseconds.
export function database(wait = 30_000) {
  let url;
  try { url = parseEnv(fs.readFileSync(path.join(ROOT, ".env"), "utf8")).NEON_RECORDS_URL; } catch { /* no file */ }
  if (!url) return null;
  // The driver would find this out too, but its message shows the whole key.
  if (!/^postgres(ql)?:\/\/[^\s:@/]+:[^\s@/]+@[^\s:@/]+(:\d+)?\/[^\s/?]+(\?\S*)?$/.test(url)) throw new Stop("the key NEON_RECORDS_URL in .env is not whole; copy it again");
  const sql = neon(url, { fetchOptions: { signal: AbortSignal.timeout(wait) } });
  return {
    list: () => sql`select path, version from records`,
    read: paths => sql`select path, body, version, changed_by, changed_at from records where path = any(${paths})`,
    // Both answer with the new version, or with nothing when somebody else was first.
    add: async (file, body, who) => (await sql`insert into records (path, body, changed_by) values (${file}, ${body}, ${who}) on conflict do nothing returning version`)[0]?.version,
    change: async (file, body, version, who) => (await sql`update records set body = ${body}, version = version + 1, changed_by = ${who} where path = ${file} and version = ${version} returning version`)[0]?.version,
    remove: async (file, version) => (await sql`delete from records where path = ${file} and version = ${version} returning path`).length > 0,
    // Which of these were in the database once. Asked about records that are not there now.
    removed: async paths => (await sql`select distinct path from records_before where path = any(${paths})`).map(r => r.path),
  };
}

export function write(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fresh = `${file}.${process.pid}.new`;   // several sessions may write the same file in one moment
  fs.writeFileSync(fresh, body);
  fs.renameSync(fresh, file);
}

const load = root => { try { return JSON.parse(fs.readFileSync(path.join(root, STATE), "utf8")); } catch { return {}; } };
const save = (root, state) => write(path.join(root, STATE), JSON.stringify(state, null, 1));

function local(root) {
  const out = new Map();
  for (const part of ["videos", "retrospectives", "handoffs"]) {
    const folder = path.join(root, part);
    for (const n of fs.existsSync(folder) ? fs.readdirSync(folder) : []) {
      const place = nfc(`${part}/${n}`);
      if (PLACE.test(place) && !n.startsWith(".")) out.set(place, fs.readFileSync(path.join(folder, n), "utf8"));
    }
  }
  return out;
}

// Records that were written or changed here since the last sync. Asks nobody, so it costs nothing to look often.
export function unsent(root) {
  const state = load(root);
  return [...local(root)].filter(([p, body]) => hash(body) !== state[p]?.hash).map(([p]) => p);
}

// The team's texts of the records that were changed on both sides and still wait for someone to join them.
export function waiting(root) {
  const out = new Map();
  for (const part of ["videos", "retrospectives", "handoffs"]) {
    const folder = path.join(root, THEIRS, part);
    for (const n of fs.existsSync(folder) ? fs.readdirSync(folder) : []) out.set(nfc(`${part}/${n}`), fs.readFileSync(path.join(folder, n), "utf8"));
  }
  return out;
}

// Sends what was changed here and fetches what was changed elsewhere. A record that was changed on both sides stays as it is on both,
// and the team's text is laid beside it for someone to join them: see settle. A record that is only missing here comes back; to delete one, see remove.
export async function sync(root, db, who = os.userInfo().username) {
  const state = load(root), here = local(root), there = new Map((await db.list()).map(r => [r.path, r.version])), out = { sent: [], fetched: [], removed: [], differ: [] };
  const changed = p => here.has(p) && hash(here.get(p)) !== state[p]?.hash;
  const wanted = [...there.keys()].filter(p => PLACE.test(p) && (there.get(p) !== state[p]?.version || !here.has(p)));
  const theirs = new Map((wanted.length ? await db.read(wanted) : []).map(r => [r.path, r]));
  // Only what the database kept as deleted is deleted here: an empty or a wrong database must not empty this Mac.
  const missing = [...here.keys()].filter(p => state[p] && !there.has(p)), removed = new Set(missing.length ? await db.removed(missing) : []);
  const agree = (p, body, version) => { state[p] = { version, hash: hash(body) }; save(root, state); fs.rmSync(path.join(root, THEIRS, p), { force: true }); };
  const lay = r => { write(path.join(root, THEIRS, r.path), r.body); out.differ.push(`${r.path}, changed by ${r.changed_by}`); };
  for (const p of [...new Set([...here.keys(), ...theirs.keys()])].sort()) {
    const other = theirs.get(p), body = here.get(p);
    if (other) {
      if (other.body === body) agree(p, body, other.version);
      else if (changed(p)) lay(other);
      else { write(path.join(root, p), other.body); agree(p, other.body, other.version); out.fetched.push(p); }
    } else if (changed(p)) {   // one that was deleted elsewhere and changed here goes back in: the later text is not thrown away
      const version = there.has(p) ? await db.change(p, body, state[p].version, who) : await db.add(p, body, who);
      if (version) { agree(p, body, version); out.sent.push(p); }
      else {   // changed elsewhere in this very moment: on another Mac, or by another session of this Mac that sent the same text
        const [now] = await db.read([p]);
        if (now?.body === body) agree(p, body, now.version); else if (now) lay(now);   // deleted in this moment: the next sync sees it
      }
    } else if (removed.has(p)) {
      fs.rmSync(path.join(root, p));
      delete state[p];
      save(root, state);
      out.removed.push(p);
    }
  }
  return out;
}

// Says that the text here now holds both changes. The next sync sends it.
export async function settle(root, db, place) {
  const p = nfc(place), beside = path.join(root, THEIRS, p);
  if (!PLACE.test(p) || !fs.existsSync(beside)) throw new Stop(`${p} was not changed on both sides`);
  const [other] = await db.read([p]);
  if (!other) throw new Stop(`${p} was deleted by the team meanwhile. The text here goes back in with the next sync, unless you delete it too`);
  if (fs.readFileSync(beside, "utf8") !== other.body) {
    write(beside, other.body);
    throw new Stop(`${p} was changed again by ${other.changed_by}. The new text is in ${beside}; join it too, then settle again`);
  }
  const state = load(root);
  state[p] = { version: other.version, hash: hash(other.body) };
  save(root, state);
  fs.rmSync(beside);
}

// Takes a record away from the team and from this Mac. The other Macs let go of it with their next sync.
export async function remove(root, db, place) {
  const p = nfc(place), [now] = PLACE.test(p) ? await db.read([p]) : [];
  if (!now) throw new Stop(`the team has no record ${p}`);
  if (local(root).get(p) !== now.body) throw new Stop(`${p} is not the same here and in the database. Run record.mjs sync and look at it first`);
  if (!await db.remove(p, now.version)) throw new Stop(`${p} was changed by someone else in this moment and is not deleted`);
  const state = load(root);
  delete state[p];
  save(root, state);
  fs.rmSync(path.join(root, p));
}
