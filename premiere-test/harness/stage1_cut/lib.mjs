import { connect as c0 } from "/Users/pleand/coding/video/.claude/skills/video/engine/premiere/client.mjs";
export const S = "/private/tmp/claude-501/s/330925258719/scratchpad", J = "/Users/pleand/coding/video/jobs/26.12.18_[메타광고]생선", PROJ = (J + "/2.프로젝트/[메타광고]생선_1.prproj").normalize("NFC"), FT = 1001 / 60000;
export const connect = c0;
// Opens our project. Premiere's tool takes the Korean path for a failure, so the open project is read instead.
export async function openOurs(p, count = 11) {
  const isOurs = async () => { const n = await p.ask("get_project_info"); if (!n.ok || n.data.path.normalize("NFC") !== PROJ) throw new Error("not our project: " + n.text.slice(0, 300)); return n.data; };
  const b = await p.ask("get_project_info");
  if (!b.ok) { if (!/NO_PROJECT_OPEN/.test(b.text)) throw new Error(b.text.slice(0, 300)); await p.unlock(async () => { const n = await p.ask("get_project_info"); if (n.ok || !/NO_PROJECT_OPEN/.test(n.text)) throw new Error("expected no open project"); }); await p.ask("open_project", { path: J + "/2.프로젝트/[메타광고]생선_1.prproj" }, 180000); }
  const d = await isOurs(); if (d.numSequences !== count) throw new Error("sequences " + d.numSequences);
  await p.unlock(isOurs); return d;
}
