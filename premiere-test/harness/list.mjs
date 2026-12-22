import { connect } from "./mcp.mjs"; import fs from "node:fs";
const c = await connect(); const t = await c.listTools(); fs.writeFileSync("../results/tools.json", JSON.stringify(t, null, 1));
console.log(JSON.stringify(c.init.serverInfo), "tools:", t.length);
const ro = t.filter(x => x.annotations?.readOnlyHint), de = t.filter(x => x.annotations?.destructiveHint);
console.log("readOnly", ro.length, "destructive", de.length);
console.log(t.map(x => (x.annotations?.readOnlyHint ? "r " : x.annotations?.destructiveHint ? "D " : "w ") + x.name).join("\n"));
c.close();
