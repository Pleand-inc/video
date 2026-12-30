// The orders that run inside Premiere, written in its own old JavaScript. Each names its project by path, so it does not matter which one is in front.
// Nothing else runs there: the hub takes the name of an order and its values, never a script.
import fs from "node:fs";

// Premiere reads the script in an old encoding, so every sign beyond plain English is written as a number.
const lit = value => JSON.stringify(value).replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
// Korean may be stored put together or taken apart, and a folder may be reached through a link.
const forms = text => [...new Set([text, (() => { try { return fs.realpathSync(text); } catch { return text; } })()].flatMap(t => [t.normalize("NFC"), t.normalize("NFD")]))];

const TOOLS = `
var started = new Date().getTime();
function among(text, list) { for (var i = 0; i < list.length; i++) if (String(text) === list[i]) return true; return false; }
function opened(paths) { for (var i = 0; i < app.projects.numProjects; i++) if (among(app.projects[i].path, paths)) return app.projects[i]; return null; }
function front(paths) { if (!app.project || !among(app.project.path, paths)) app.openDocument(paths[0], true, true, true, true); return app.project && among(app.project.path, paths); }
function when(ticks) { var t = new Time(); t.ticks = ticks; return t; }
function walk(bin, f) { for (var i = 0; i < bin.children.numItems; i++) { var c = bin.children[i]; if (c.type === ProjectItemType.BIN) walk(c, f); else f(c); } }
function took() { return new Date().getTime() - started; }
`;
const project = path => `${TOOLS} var P = opened(${lit(forms(path))}); if (!P) return __error("this project is not open in Premiere");`;
const sequence = name => `var S = null; for (var i = 0; i < P.sequences.numSequences; i++) if (among(P.sequences[i].name, ${lit(forms(name))})) S = P.sequences[i]; if (!S) return __error("the project has no such sequence");`;

export const ORDERS = {
  // The paths of all open projects, the one in front first.
  projects: () => `${TOOLS} var o = []; for (var i = 0; i < app.projects.numProjects; i++) o.push(String(app.projects[i].path)); return __result({ projects: o, front: app.projects.numProjects ? String(app.project.path) : null });`,

  // Opens a project, or brings an open one to the front.
  open: ({ project: path }) => `${TOOLS} if (!front(${lit(forms(path))})) return __error("it did not open"); return __result({ ms: took() });`,

  // Every clip in the bins, with the file behind it.
  items: ({ project: path }) => `${project(path)} var o = []; walk(P.rootItem, function (c) { var f = ""; try { f = c.getMediaPath(); } catch (e) {} if (f) o.push([c.nodeId, f]); }); return __result({ items: o, ms: took() });`,

  // Sees that each of these bins stands once at the top. Other panels make bins in a new project too, at any moment. This looks and makes in one go, so it never
  // makes a second one; where another panel did, what lies in it moves to the first and the empty one goes. Bins with other names are left alone.
  bins: ({ project: path, names }) => `${project(path)} var names = ${lit(names.map(forms))}, made = 0, merged = 0;
    function empty(b) { return !b.children || b.children.numItems === 0; }
    for (var n = 0; n < names.length; n++) {
      var same = []; for (var i = 0; i < P.rootItem.children.numItems; i++) { var c = P.rootItem.children[i]; if (c.type === ProjectItemType.BIN && among(c.name, names[n])) same.push(c); }
      if (!same.length) { P.rootItem.createBin(names[n][0]); made++; }
      for (var k = same.length - 1; k > 0; k--) { for (var i = same[k].children.numItems - 1; i >= 0; i--) same[k].children[i].moveBin(same[0]); if (empty(same[k])) { same[k].deleteBin(); merged++; } }
    }
    return __result({ made: made, merged: merged, ms: took() });`,

  // Removes, then lays cuts, sounds and captions into one sequence. Times are ticks, tracks count from 0. A cut without "to" is laid whole. missing: captions that Premiere did not lay.
  build: ({ project: path, sequence: name, remove = [], cuts = [], sounds = [], captions = [] }) => `${project(path)} ${sequence(name)}
    var gone = ${lit(remove)}, cuts = ${lit(cuts)}, sounds = ${lit(sounds)}, captions = ${lit(captions)}, m = {}, missing = [], looks = {}, SCALE = ${lit(["Scale", "비율 조정"])}, TURN = ${lit(["Rotation", "회전"])};
    function need(tracks, n, what) { if (n >= tracks.numTracks) throw new Error("no track " + what + (n + 1)); return tracks[n]; }
    function mark(c, k) { if (!c) throw new Error("an item is gone from the bins"); if (k.to) { c.setInPoint(k.from, 4); c.setOutPoint(k.to, 4); } }
    for (var i = 0; i < cuts.length; i++) { need(S.videoTracks, cuts[i].track, "V"); need(S.audioTracks, cuts[i].sound, "A"); }
    for (var i = 0; i < sounds.length; i++) need(S.audioTracks, sounds[i].track, "A");
    for (var i = 0; i < captions.length; i++) need(S.videoTracks, captions[i].track, "V");
    walk(P.rootItem, function (c) { m[c.nodeId] = c; });
    for (var i = 0; i < gone.length; i++) { var t = (gone[i].kind === "audio" ? S.audioTracks : S.videoTracks)[gone[i].track]; for (var k = t.clips.numItems - 1; k >= 0; k--) if (String(t.clips[k].start.ticks) === gone[i].at) { t.clips[k].remove(false, false); break; } }
    for (var i = 0; i < cuts.length; i++) { var k = cuts[i], c = m[k.id]; mark(c, k); S.overwriteClip(c, when(k.at), k.track, k.sound); looks[k.track + " " + k.at] = k; }
    for (var i = 0; i < sounds.length; i++) { var k = sounds[i], c = m[k.id]; mark(c, k); S.audioTracks[k.track].overwriteClip(c, when(k.at)); }
    for (var i = 0; i < cuts.length + sounds.length; i++) { var c = m[(i < cuts.length ? cuts[i] : sounds[i - cuts.length]).id]; c.clearInPoint(); c.clearOutPoint(); }
    // A sound file, or a clip with another frame rate, can come out a frame short or long. Only what was laid now is touched.
    function trim(tracks, ends) { for (var n = 0; n < tracks.numTracks; n++) for (var i = 0; i < tracks[n].clips.numItems; i++) { var c = tracks[n].clips[i], e = ends[n + " " + String(c.start.ticks)]; if (e && String(c.end.ticks) !== e) c.end = when(e); } }
    var seen = {}, heard = {};
    for (var i = 0; i < cuts.length; i++) { seen[cuts[i].track + " " + cuts[i].at] = cuts[i].end; heard[cuts[i].sound + " " + cuts[i].at] = cuts[i].end; }
    for (var i = 0; i < sounds.length; i++) heard[sounds[i].track + " " + sounds[i].at] = sounds[i].end;
    trim(S.videoTracks, seen); trim(S.audioTracks, heard);
    for (var n = 0; n < S.videoTracks.numTracks; n++) for (var i = 0; i < S.videoTracks[n].clips.numItems; i++) {
      var clip = S.videoTracks[n].clips[i], k = looks[n + " " + String(clip.start.ticks)]; if (!k) continue;
      if (k.off) clip.disabled = true;
      if (k.scale !== 100 || k.turn) for (var x = 0; x < clip.components.numItems; x++) if (clip.components[x].matchName === "AE.ADBE Motion") { var q = clip.components[x].properties; for (var y = 0; y < q.numItems; y++) { if (among(q[y].displayName, SCALE)) q[y].setValue(k.scale, true); if (among(q[y].displayName, TURN)) q[y].setValue(k.turn, true); } }
    }
    var still = {}; for (var i = 0; i < cuts.length; i++) if (cuts[i].mute) still[cuts[i].sound + " " + cuts[i].at] = true;
    for (var n = 0; n < S.audioTracks.numTracks; n++) for (var i = 0; i < S.audioTracks[n].clips.numItems; i++) { var c = S.audioTracks[n].clips[i]; if (still[n + " " + String(c.start.ticks)]) c.disabled = true; }
    for (var i = 0; i < captions.length; i++) { var k = captions[i], g =S.importMGT(k.path, k.at, k.track, 0); if (!g || String(g.start.ticks) !== k.at) missing.push(i); }
    return __result({ missing: missing, ms: took() });`,

  // Premiere saves only the project in front, and says nothing when another one is not written. So it comes to the front first, and the hub looks at the file.
  save: ({ project: path }) => `${project(path)} if (!front(${lit(forms(path))})) return __error("it did not come to the front"); app.project.save(); return __result({ ms: took() });`,
};
