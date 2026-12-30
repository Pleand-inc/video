# Placing a cut in Premiere

`engine/` is the folder of the plugin; `SKILL.md` gives its full path. The first real cut was built on 2026-12-24 with an XML file and many single calls. Since 2026-12-30 `place.mjs` lays footage, sounds and captions from a plan and compares the saved file with it.

## Before you start

- Work only on a project that the harness made and nobody has edited. Copy the project file to a safe place first.
- Premiere must be open. Claude cannot start it; the user does. Ask the user not to click in Premiere while you work.
- Everything goes to Premiere through the hub, `engine/premiere/hub.mjs`, which starts by itself and sends one order at a time. So several agents may work at once, in one project or in several. Never start a second connection. Claude Code's sandbox blocks the way, so these commands run outside it.

## Order of work

1. Bring what setup did not import into the bins: voices into `기타`, effect sounds into `효과음`, as shown under "Single tools". Set the peak of an effect sound to -18 dB in a copy in the work folder, never in the library file.
2. Write one plan for each sequence and lay it. `node engine/premiere/place.mjs --help` shows the form of a plan:

   ```bash
   node engine/premiere/place.mjs "<project.prproj>" first-cut.json inserts.json intro.json
   ```

   It fills the sequences that setup left empty, saves, reads the file back, and lays again what is missing or wrong. It is done only when it prints `the saved file agrees with the plan`. To change a cut, change the plan, set `"replace": true` and run it again: only what differs is touched.
3. Do what the plan cannot say with single tools: position, mirror (`Horizontal Flip`), a product name on V4 (`add_tracks` first), effects.
4. Export frames and look at them: captions must not cover a face or the food. Save.

Tracks of a first cut: footage on V1, V2 free for the colour layer, captions on V3, product name on V4; voice on A1, effect sounds on A2, original sound on A3, with `"mute": true` when it is only talk of the crew.

## Single tools

```js
import { enter } from "<engine>/premiere/door.mjs";
const p = await enter();
await p.hold(project);                      // nobody else reaches Premiere now, and every tool works in this project only
await p.must("import_media", { file_paths: [voice], target_bin: "기타" });
await p.order("save", { project });
await p.give();
p.close();
```

The tools that may be called are listed in `engine/premiere/client.mjs`. Hold the door for one row of calls and give it back: the other agents wait meanwhile.

## Faults and what to do

| What happens | Do this |
| --- | --- |
| A tool reports success and nothing changed, or the other way round | Read the saved file back, or look at a frame |
| A film with another frame rate starts on one of its own frames, up to three of ours early | Nothing; `place.mjs` allows for it. Do not lower the rate of a file for this |
| `place.mjs` says that a sequence holds clips the plan does not name | Look whose they are. `"replace": true` only when they are the harness's own |
| A caption template is refused because it holds none or several Korean texts | Choose a template with one text, or make one caption for each |
| A caption template is refused because it was made in After Effects, as all of `자막템플릿` in the shared Drive are | Leave `template` out, which takes the harness's own, or let the editor export one from Premiere |
| `the hub to Premiere ended` | Look whether Premiere is still open. After a crash it opens its recovered version by itself: count the sequences, close it without saving and open the file again. Then run the same plan again |
| `delete_sequence` and `delete_project_item` fail as soon as the project holds a caption or `07.쇼츠폼` | Do not delete; fill the sequences that setup made |
| `check.mjs` lists faults for `02` after the speech cut | Expected: it compares `02` with the full copy. Any other fault is real |

- Speech recognition invents words over the hum of a microwave. Keep a part in `02` only when both the voice detector and the text agree, and name what was left out.
- Stop at the first failure of a tool and read the message. Do not send the rest of the list.

## When an XML file is needed

A change of speed, nested sequences and stereo still go through `import_fcp_xml` (`docs/harness-design.md`, section 7). Then:

- A clip whose frame rate in the XML is not exactly the one Premiere measured comes in a second time, and a 4K clip then lies on its side; Premiere crashed a few minutes later (cause likely, not proven). Leave clips of uneven or 30 fps frame rate out and lay them with `place.mjs`. After the import no `.mov` may lie in the bin `프로젝트`: close without saving when there is one.
- Sounds imported before the XML come in twice. Move the ones that the XML brings.
- Set `set_sequence_display_format` to 107 in each new sequence, and run `engine/setup/tone.mjs` on the closed file, which gives them the colour settings.

The scripts of the first job are in `premiere-test/harness/stage1_cut/`: read them for the method, do not run them as they are.
