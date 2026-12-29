import { connect } from "/Users/pleand/coding/video/.claude/skills/video/engine/premiere/client.mjs";
export const S = "/private/tmp/claude-501/s/180990478285/scratchpad", J = "/Users/pleand/coding/video/jobs/_test/26.12.18_[메타광고]생선", FT = 1001 / 60000;
export const PROJ = (J + "/2.프로젝트/[메타광고]생선_1.prproj").normalize("NFC"), nf = s => (s ?? "").normalize("NFC"), F = x => Math.round(x / FT), one = t => t.replace(/\s+/g, " ").slice(0, 300);
export async function open(count = 11) {
  const p = await connect();
  const mine = async () => { const n = await p.ask("get_project_info"); if (!n.ok || nf(n.data.path) !== PROJ || n.data.numSequences !== count) throw new Error("project " + one(n.text)); };
  await mine(); await p.unlock(mine);
  const maybe = async (n, a, t) => { const r = await p.ask(n, a, t); if (!r.ok) { console.log("  ?", n, one(r.text)); await p.unlock(mine); } return r; };
  const tracks = async t => { const out = []; for (let off = 0; ;) { const r = await p.must("get_full_sequence_info", { clip_limit: 50, clip_offset: off, track_type: t }); r[t + "Tracks"].forEach((k, i) => { out[i] ??= []; out[i].push(...k.clips.map(c => ({ id: c.nodeId, name: nf(c.name), s: F(c.startSeconds), e: F(c.endSeconds), i: F(c.inPointSeconds), on: c.enabled }))); }); const n = r.pagination?.nextOffset; if (n == null || n <= off) return out; off = n; } };
  const seqs = async () => Object.fromEntries((await p.must("list_sequences")).map(s => [nf(s.name), s.id]));
  const go = async name => p.must("set_active_sequence", { sequence_id: (await seqs())[name] });
  const bin = async n => (await p.must("list_project_items")).find(x => nf(x.name) === n).nodeId;
  const items = async n => { const o = {}, c = await p.must("get_bin_contents", { bin_id: await bin(n), recursive: true, limit: 200 }); for (const x of c.items) o[nf(x.name)] = x.nodeId; return o; };
  const show = (T, k) => T.forEach((t, i) => console.log(k + (i + 1), t.map(c => `${c.name.slice(0, 14)}:${c.s}-${c.e}${c.on === false ? "x" : ""}`).join(" ")));
  return { p, mine, maybe, tracks, go, bin, items, show };
}
