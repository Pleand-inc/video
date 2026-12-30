import ApplicationServices
import Foundation
let pid = Int32(CommandLine.arguments[1])!, app = AXUIElementCreateApplication(pid), t = Date()
func attr(_ e: AXUIElement, _ n: String) -> CFTypeRef? { var v: CFTypeRef?; AXUIElementCopyAttributeValue(e, n as CFString, &v); return v }
func name(_ e: AXUIElement) -> String { attr(e, "AXTitle") as? String ?? "" }
func role(_ e: AXUIElement) -> String { attr(e, "AXRole") as? String ?? "" }
func kids(_ e: AXUIElement) -> [AXUIElement] { let l = attr(e, "AXChildren") as? [AXUIElement] ?? []; return l.count == 1 && role(l[0]) == "AXMenu" ? kids(l[0]) : l }
func menu(_ p: [String]) -> AXUIElement? { guard let b = attr(app, "AXMenuBar") else { return nil }; var e = b as! AXUIElement; for n in p { guard let k = kids(e).first(where: { name($0) == n }) else { return nil }; e = k }; return e }
func windows() -> [AXUIElement] { attr(app, "AXWindows") as? [AXUIElement] ?? [] }
func find(_ e: AXUIElement, _ d: Int = 8, _ f: (AXUIElement) -> Bool) -> AXUIElement? { if f(e) { return e }; if d > 0 { for k in kids(e) { if let r = find(k, d - 1, f) { return r } } }; return nil }
func until<T>(_ f: () -> T?) -> T? { let end = Date().addingTimeInterval(8); while Date() < end { if let v = f() { return v }; usleep(60000) }; return nil }
func press(_ e: AXUIElement) -> Int32 { AXUIElementPerformAction(e, "AXPress" as CFString).rawValue }
let before = windows().count
guard let p = menu(["Window", "Projects"]).flatMap({ kids($0).first { name($0).contains("FREE_TEST") } }) else { print("swift: the test project is not open"); exit(1) }
_ = press(p)
guard let item = until({ () -> AXUIElement? in guard let m = menu(["File", "New", "Adjustment Layer..."]), attr(m, "AXEnabled") as? Bool == true else { return nil }; return m }) else { print("swift: the menu item stayed off"); exit(1) }
let code = press(item)
guard let dialog = until({ windows().count > before ? windows().first { name($0) == "Adjustment Layer" } : nil }) else { print("swift: no dialog; press gave", code, windows().map { role($0) + ":" + name($0) }); exit(1) }
let ok = find(dialog) { role($0) == "AXButton" && name($0) == "OK" }
if let ok { _ = press(ok) } else { for d in [true, false] { CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: d)?.postToPid(pid) } }
let gone = until { windows().count == before ? true : nil }
print("swift: \(gone == true ? "done" : "dialog still open"), \(ok != nil ? "OK button" : "Return key"), \(Int(Date().timeIntervalSince(t) * 1000)) ms")
