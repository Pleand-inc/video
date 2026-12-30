// Menu control through the accessibility functions of macOS, called from Node.
import koffi from "koffi";
const AS = koffi.load("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices"), CF = koffi.load("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation");
const trusted = AS.func("bool AXIsProcessTrusted()"), app = AS.func("void *AXUIElementCreateApplication(int)"), copy = AS.func("int AXUIElementCopyAttributeValue(void *, void *, _Out_ void **)"), act = AS.func("int AXUIElementPerformAction(void *, void *)");
const mk = CF.func("void *CFStringCreateWithCString(void *, const char *, uint32_t)"), len = CF.func("long CFArrayGetCount(void *)"), at = CF.func("void *CFArrayGetValueAtIndex(void *, long)"), get = CF.func("bool CFStringGetCString(void *, _Out_ uint8_t *, long, uint32_t)"), typeOf = CF.func("unsigned long CFGetTypeID(void *)"), strType = CF.func("unsigned long CFStringGetTypeID()")(), boolv = CF.func("bool CFBooleanGetValue(void *)");
const U = 0x08000100, names = new Map(), cf = s => names.get(s) ?? (names.set(s, mk(null, s, U)), names.get(s));
const attr = (e, n) => { const o = [null]; const r = copy(e, cf(n), o); return r === 0 ? o[0] : (attr.last = r, null); };
const str = p => { if (!p || typeOf(p) !== strType) return null; const b = Buffer.alloc(1024); return get(p, b, 1024, U) ? b.toString("utf8", 0, b.indexOf(0)) : null; };
const kids = e => { const a = attr(e, "AXChildren"); return a ? Array.from({ length: Number(len(a)) }, (_, i) => at(a, i)) : []; };
const title = e => str(attr(e, "AXTitle"));
const inside = e => { const l = kids(e); return l.length === 1 && str(attr(l[0], "AXRole")) === "AXMenu" ? kids(l[0]) : l; };
export const isTrusted = trusted;
export function menu(pid, path) { let e = attr(app(pid), "AXMenuBar"); if (!e) throw new Error("no menu bar, code " + attr.last);
  for (const name of path) { const list = inside(e); const n = list.find(k => title(k) === name); if (!n) throw new Error(`no ${name}; there are: ${list.map(title).filter(Boolean).join(", ")}`); e = n; } return e; }
export const items = e => { return inside(e).map(k => ({ title: title(k), enabled: (() => { const v = attr(k, "AXEnabled"); return v ? boolv(v) : null; })() })); };
export const appOf = app, all = kids, role = e => str(attr(e, "AXRole")), name = title, desc = e => str(attr(e, "AXDescription"));
export const windows = pid => { const a = attr(app(pid), "AXWindows"); return a ? Array.from({ length: Number(len(a)) }, (_, i) => at(a, i)) : []; };
export const find = (e, test, depth = 8) => { if (test(e)) return e; if (depth) for (const k of kids(e)) { const f = find(k, test, depth - 1); if (f) return f; } return null; };
const post = AS.func("void CGEventPostToPid(int, void *)"), key = AS.func("void *CGEventCreateKeyboardEvent(void *, uint16_t, bool)");
export const type = (pid, code) => { for (const d of [true, false]) post(pid, key(null, code, d)); };
export const press = e => act(e, cf("AXPress"));
if (process.argv[1].endsWith("ax.mjs")) { const t = performance.now(); console.log("node trusted:", trusted()); try { const m = items(menu(+process.argv[2], process.argv.slice(3))); console.log("node:", m.length, "items in", Math.round(performance.now() - t), "ms;", m.slice(0, 4).map(x => `${x.title}(${x.enabled ? "on" : "off"})`).join(", ")); } catch (e) { console.log("node failed:", e.message); } }
