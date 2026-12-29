import { T, C, VO, X } from "./plan3.mjs"; import fs from "node:fs"; const S = "/private/tmp/claude-501/s/180990478285/scratchpad/s2/mg2/", f = s => Math.round(s * 60000 / 1001), P = [];
T.forEach(([ko, en, s, e, look = "usual"], i) => { for (const [lang, text] of [["ko", ko], ["en", en]]) if (text) P.push({ lang, text, look, s: f(s), e: f(e), out: `${S}${String(i).padStart(2, "0")}_${lang}.mogrt` }); });
fs.writeFileSync(S + "plan.json", JSON.stringify(P)); console.log(P.length, "gaps in cuts", C.slice(1).filter((c, i) => c[2] !== C[i][3]).length);
