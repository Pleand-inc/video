import { connect } from "./mcp.mjs"; const c = await connect(); const t = async (n, a = {}) => (await c.call(n, a, 45000)).content.map(x => x.text).join("").replace(/\s+/g, " ").slice(0, 500);
console.log("open:", await t("get_project_info")); console.log("save:", await t("save_project")); c.close();
