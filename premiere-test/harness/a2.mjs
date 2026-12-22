import { suite, ROOT, FISH } from "./suite.mjs"; import fs from "node:fs";
const s = await suite("A_project_import"); const { T, raw, unlock } = s;
const pi = await raw("get_project_info"); const path = pi.j?.path ?? pi.x.match(/"path":\s*"([^"]+)"/)?.[1] ?? "";
console.log("path form: NFC?", path === path.normalize("NFC"), "NFD?", path === path.normalize("NFD"), "| disk:", fs.readdirSync(ROOT + "project").filter(f => f.startsWith("MCP")).map(f => f + (f === f.normalize("NFC") ? " NFC" : " NFD")));
await unlock();
for (const b of ["01.원본", "04.인서트", "07.쇼츠폼"]) await T("빈 만들기 " + b, "create_bin", { name: b });
const files = ["IMG_2934.MOV", "IMG_2922.MOV", "IMG_2925.MOV", "IMG_2931.MOV", "IMG_2938.MOV", "IMG_2940.MOV"].map(f => FISH + f);
await T("원본 6개 가져오기(한글 경로)", "import_media", { file_paths: files, target_bin: "01.원본" }, async () => { const r = await raw("search_project_items", { query: "IMG_" }); const n = files.filter(f => r.x.includes(f.split("/").pop())).length; return { pass: n === 6, note: n + "/6 visible in project" }; }, 90000);
for (const n of ["list_project_items", "get_full_project_overview"]) { const r = await raw(n); console.log("\n" + n, r.x.replace(/\s+/g, " ").slice(0, 1500)); }
s.done();
