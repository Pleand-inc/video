import * as ax from "./ax.mjs"; const pid = +process.argv[2], wait = ms => new Promise(r => setTimeout(r, ms)), t = performance.now();
const until = async (f, ms = 8000) => { for (const end = performance.now() + ms; performance.now() < end; await wait(60)) { try { const v = f(); if (v) return v; } catch {} } return null; };
const before = ax.windows(pid).length; const projects = ax.items(ax.menu(pid, ["Window", "Projects"])).find(x => x.title?.includes("FREE_TEST")); if (!projects) { console.log("node: the test project is not open"); process.exit(1); }
ax.press(ax.menu(pid, ["Window", "Projects", projects.title])); const on = await until(() => ax.items(ax.menu(pid, ["File", "New"])).find(x => x.title === "Adjustment Layer..." && x.enabled)); if (!on) { console.log("node: the menu item stayed off"); process.exit(1); }
const code = ax.press(ax.menu(pid, ["File", "New", "Adjustment Layer..."])); const dialog = await until(() => { const w = ax.windows(pid); return w.length > before && w.find(x => ax.name(x) === "Adjustment Layer"); });
if (!dialog) { console.log("node: no dialog; press gave", code, ax.windows(pid).map(w => ax.role(w) + ":" + ax.name(w)).join(" | ")); process.exit(1); }
const ok = ax.find(dialog, e => ax.role(e) === "AXButton" && ax.name(e) === "OK"); if (ok) ax.press(ok); else ax.type(pid, 36); const gone = await until(() => ax.windows(pid).length === before);
console.log(`node: ${gone ? "done" : "dialog still open"}, ${ok ? "OK button" : "Return key"}, ${Math.round(performance.now() - t)} ms`);
