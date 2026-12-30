# Short-form video harness: design

Written 2026-12-22. Status: approved by the user for stage 1 and the editor's setup of stage 2. Built so far: the setup of section 16, the skills `setting-up-a-project` and `planning-an-edit`, the awareness stages of a Meta ad, the sound library tools of section 17 and the product files of section 9. Section 16 is newer than the rest: where they differ, section 16 holds. Section 18 names the official page behind each part.

## 1. Purpose and scope

Claude writes the script and edits the video; a person chooses and confirms. The videos exist to earn views and, through them, sales of the Clevery kitchenware brand. The harness runs on this Mac only.

| In scope | Out of scope |
| --- | --- |
| Plans and scripts before the shoot, shot lists, indexing footage, edit plans, assembly in Premiere, judgment, experience records with results | Shooting, uploading, generating AI video (no tool chosen yet) |
| Videos for Instagram, Meta ads and Naver Clip | Fetching post and ad metrics: the user gives the numbers and Claude records them |
| New videos assembled from footage | Changing a project that a person edited |

"Local" means that footage, rendering and speech recognition stay on this Mac. The text and the still frames that Claude reads are sent to Claude's servers.

## 2. Decisions

| No. | Decision | Reason | Source |
| --- | --- | --- | --- |
| 1 | `video` is a standalone private repository, `Pleand-inc/video`, that holds its own harness. It is not registered in `home` | A video session loads only what it needs, and `home` allows no harness in a registered repository (H-1) | User, 2026-12-22 |
| 2 | Every text of the harness is written in English | Asked for by the user | User, 2026-12-22 |
| 3 | The harness holds the editor's setup (section 16) and, by category, the style of the team's videos in `knowledge/styles/`. The style describes and is no template | First, on 2026-12-22, no style was taken. On 2026-12-29 the user asked to learn from every video in the Drive folder `영상편집`, sorted by category, so that less is left for a person to redo | User, 2026-12-29 |
| 4 | A person confirms twice: the script and the finished video | Approving each edit plan would make the person the bottleneck. Checks and the judge catch faults of a plan | Proposed |
| 6 | The harness follows Anthropic's official documentation, read when a part is built. Where `home` differs, the documentation wins | Asked for by the user | User, 2026-12-22 |
| 5 | The Premiere MCP server is not registered in Claude Code. Only `engine/` calls it, through an allowlist | Claude then has no way to call a tool that deletes captions or locks the project | Proposed |
| 8 | The harness learns from what a video earned, not only from what a person changed. Each video names one trial; the user gives the results and Claude records them; a correction is a `fault`, a `taste` or a `result`, and taste alone makes no rule | With styles and corrections as the only signals the harness drifted towards repeating the team's videos. The aim is views and sales, with Claude taking part as inventively as it can | User, 2026-12-30 |
| 9 | The script comes before the shoot and is the plan of the video; it is the most important step. Directions are offered first, then the script, a shot list and the AI shots | The team shoots by the script, so the invention happens there | User, 2026-12-30 |
| 7 | The cut is built straight in Premiere after the script is approved. No preview video is rendered first; an mp4 is made only when a person asks for one | The person watches the result in Premiere. On the first job the same edit was made twice, and the preview then differed from the project | User, 2026-12-24 |
| 10 | The engine's own code is Node. Programs are found by `engine/tools.mjs`, versions are pinned in `package.json`, and `check_install.mjs` says what a Mac lacks | The team pulls the repository on other Macs. The connector is a Node program and must stay, and Premiere's own languages are JavaScript. Swift and Rust were tried: no faster where it counts, and they add a build that Swift packages fail in the sandbox | User asked for one language without Python, 2026-12-30; Node proposed and tested |
| 11 | Agents reach Premiere through one hub, `engine/premiere/hub.mjs`, that sends one order at a time, through ExtendScript only. An agent sends the name of a fixed order and its values, never a script. UXP is not used on 27.0.1 | Several agents edit several projects at once. Premiere closed three times with UXP and never without it (`premiere-test/점검결과.md`) | User asked for speed and stability, 2026-12-30; way proposed and tested |
| 12 | The records of `experience/` lie in a Neon database of their own, not in git. The key on each Mac opens only this database and can read, add, change and delete records; the text before each change and that of a deleted record are kept where the key cannot remove them (`engine/record/schema.sql`) | The team shares what it learned without pushing it to GitHub | User, 2026-12-30; deleting added on the user's word the same day |

Korean stays where it is content or data: scripts, captions, product claims, banned phrases, quoted words of the user, and the request phrases that a skill description must match. Claude replies to the user in Korean.

## 3. Principles

1. **Claude judges, code executes.** Claude picks scenes and says why. Code computes frames, places clips and exports.
2. **A fault that can be blocked is not written as advice.** Block it by structure, then by a hook, then by a check. Prose is for what must be read and judged.
3. **The session that made a thing does not judge it.** The judge is a fresh session that does not know how or why the video was made.
4. **Stages hand over through files.** A job can be resumed from its folder alone.
5. **A tool's "success" is not evidence.** Read the timeline back or look at a frame. One tool reported success while the caption disappeared.
6. **Recording experience and changing the harness are separate.** The harness changes in a retrospective, which removes as well as adds.

## 4. Layout

```text
video/
├── README.md                    how to set up a Mac
├── package.json                 the connector to Premiere and the packages, in the versions that were tested; `npm run check`
├── .env                         the key to the team's records; not in git
├── CLAUDE.md                    commands, decisions and traps that Claude cannot find by reading; under 60 lines
├── .claude/
│   ├── settings.json            deny rules and sandbox
│   └── skills/video/            the harness, as one plugin
│       ├── .claude-plugin/plugin.json
│       ├── skills/<name>/SKILL.md   one method per stage (section 5)
│       ├── agents/              video-judge, footage-reader
│       ├── hooks/hooks.json     rules without exceptions (section 8) and the sync of the records (section 11)
│       ├── engine/              assembly and checks; the only thing that drives Premiere
│       ├── knowledge/           read only when needed (section 9)
│       └── evals/               tests of the harness (section 12)
├── experience/                  what the work taught: this Mac's copy of the team's database; not in git
├── jobs/<job>/                  every file of one video; not in git
├── docs/                        this document
└── premiere-test/               records of the capability test; left as it is
```

The harness is a plugin inside the repository because `claude plugin eval` loads nothing else: a run ignores the project's `.claude/` folder and its `CLAUDE.md`. Whatever a test depends on must therefore be in the plugin. Such a plugin loads only when Claude Code starts in the root of `video` and the folder is trusted. Paths such as `engine/` and `knowledge/` in this document are inside the plugin.

## 5. Workflow and skills

`making-a-video` is a flow skill: it holds the order only. How a stage is done stands in the skill of that stage.

| Step | Skill | Who | Reads | Writes | Done when |
| --- | --- | --- | --- | --- | --- |
| 1 | `indexing-footage` | Claude | footage in Drive | `footage.json`, stills | every file has its scenes, usable ranges and quality marks |
| 2 | `writing-scripts` | Claude | `footage.json`, product facts | `scripts/*.md` | the candidates open with different hooks, and every line has footage |
| 3 | `approving-a-script` | **Person**, by typing the command | candidates | `approval.json` | the person approved one script |
| 4 | (recording) | **Person** | approved script | `narration/` | the recording is in the folder |
| before 1 | `setting-up-a-project` | Code | footage in the work folder | Premiere project, `setup.json` | `check.mjs` finds no fault |
| 5 | `planning-an-edit` | Claude | script, narration timing, `footage.json` | `plan.json` | the plan check passes |
| 6 | `assembling` | Code | `plan.json` | Premiere project, mp4, `check.json` | every check passes |
| 7 | `judging-a-video` | Judge | script, stills of the video | `judging.md` | no finding is left, or the rest is reported with reasons |
| 8 | (final look) | **Person** | mp4, findings | change requests | the person accepts it |
| 9 | `recording-what-changed` | Code compares, Claude asks why | first cut in `handoff.json`, final project | `experience/videos/` | what changed, why, and the points that could hold again are recorded |

`running-a-retrospective` stands outside the flow and starts only when the user asks. It has no `disable-model-invocation`, because the user asks in plain words, "회고하자", and that setting would allow only the typed command. `approving-a-script` carries it.

How each skill is written:

- The name is a gerund. The description is in the third person and says what the skill does and when to use it, with the Korean phrases a person would type.
- The body holds only what Claude does not know, stays under 500 lines and links to files one step away. A file over 100 lines starts with a table of contents.
- Freedom follows risk. Hooks, scripts and looks get a goal and no recipe. The editor's setup and the assembly are exact commands.
- `planning-an-edit` and `assembling` follow plan, validate, execute: Claude writes `plan.json`, a script checks it, and nothing is assembled until it passes.

Built since: `writing-a-script` stands before the whole table. It plans the video before the shoot: the subject, directions to choose from, the script, for every shot whether a person films it or AI makes it, and the shot list. Steps 1 and 2 as written here hold only for footage that already exists.

Two orders matter:

- **The script comes before the shoot** (decision 9). Where footage already exists, it is indexed before the script is written, so that no line assumes a missing shot.
- **The edit is planned after the recording.** Cuts and captions follow the length of the spoken words.

## 6. Files that carry the work

### Script: `scripts/01.md`

Each line has a number and the footage it uses. The head names the channel, the kind of hook and the product facts used. A Meta ad also names its awareness stage: callout, pain, teach, proof or offer.

### Approval: `approval.json`

Written when the user types `/video:approving-a-script 01`. Holds the number of the approved script, a hash of its content and the time. If the script changes afterwards, the hash no longer matches and assembly refuses to start.

### Edit plan: `plan.json`

The only place where Claude and the code meet.

```json
{
  "script": "01",
  "beats": [
    {
      "line": "L1",
      "cuts": [
        {
          "clip": "IMG_2934",
          "from": 3.2,
          "length": 1.4,
          "speed": 1.05,
          "look": [
            { "recipe": "slow-zoom" },
            { "effect": "Unsharp Mask", "set": { "Amount": 40 } }
          ],
          "why": "The fish is turned over here, so the first frame explains itself"
        }
      ],
      "captions": [{ "text": "생선 냄새 걱정된다면", "style": "bold-box" }],
      "sounds": [{ "name": "sizzle", "at": "cut-start" }]
    }
  ]
}
```

- Claude writes no timeline position. The code computes it from the narration timing and the lengths of the cuts.
- A look is built from **recipes**, which are named and tested combinations, or directly from the **verified effects** of section 7. Claude can therefore compose a new look without new code.
- A combination that worked well is saved as a recipe with a test.

## 7. What the engine can do

The base is the capability test of 2026-12-22: `프리미어_기능점검_전체목록.md` for the list, `premiere-test/점검결과.md` for the settings and `premiere-test/results/` for the raw records.

### Available from the start

| Area | Verified | Route |
| --- | --- | --- |
| Assembly | 100 cuts, 2 nested sequences and 40 captions, three times without a frame of difference | FCP XML through `import_fcp_xml` |
| Speed | constant speed; pitch kept at 440 Hz | XML, then `pitchfix.py` |
| Framing | scale, position, rotation, opacity, crop, keyframes, blend modes | clip tools, `set_effect_property`, `add_keyframe` |
| Smooth zoom | verified by frame | keyframes computed every 0.1 s, since Bezier interpolation changed nothing |
| Effects seen on screen | Drop Shadow, Corner Pin, Mosaic, Mosaic (Legacy), Transform, Crop (Legacy), Color Key, Tint, Gaussian Blur, Gaussian Blur (Legacy), Directional Blur (Legacy), Turbulent Displace, Color And Contrast, Texture, Unsharp Mask, Lumetri Color, Roughen Edges, Basic 3D, Horizontal Flip, Track Matte Key | `apply_effect`, `set_effect_property` |
| Transitions | Cross Dissolve, Block Motion, Fold Motion, Chaos; Shape Flow showed a black frame and needs a look first | `add_transition` |
| Masks | rectangle and ellipse, not moving | effect, `Mask2`, then `maskfix.py` |
| Layers | adjustment layer, transparent ProRes 4444, stills | `TEMPLATE.prproj`, `overwrite_clip`, XML |
| Captions | new Korean text in the look of an existing template; four templates tried. They are not a required look. Setting another font, size or color is not tested yet | `engine/premiere/caption.mjs`, `place.mjs` |
| Sound | volume, volume keyframes, ducking, mute, fade-in | sound tools; levels measured in the exported file |
| Analysis | silence, loudness, beats, scene changes | `detect_silence`, `analyze_loudness`, `detect_beats`, `detect_source_scene_changes` |
| Export | mp4, wav, single frames | `export_sequence`, `export_frame` |

### Never called

| Tool | What happened | Used instead |
| --- | --- | --- |
| `set_effect_property` on Source Text | reports success, the caption disappears | a new caption from `caption.mjs`, which `place.mjs` lays |
| `move_clip` | moves the clip, reports failure, locks the project | change the plan and assemble again |
| `speed_change`, `nest_clips`, `crop_clip`, `replace_clip_media`, `add_adjustment_layer`, `add_caption_graphics` | fail | the routes above |
| `transcribe_audio` | sends the voice to an outside company | speech recognition on this Mac |

### Settings the engine enforces before each assembly

- Premiere runs in English, and the project file has an English name.
- Footage is imported before the XML; otherwise iPhone clips lie on their side.
- `set_sequence_display_format` is set right after a sequence is made or imported: 107 for 59.94 fps, 110 for 23.976 fps.
- The caption fonts are installed. A missing font opens a dialog that can stop every later command.
- One connection is kept open, since starting it took up to 39 seconds.

### Learned on the first real cut

On 2026-12-24 stage 1 of the fish job was built in Premiere: five sequences, 174 clips and 12 captions, read back and seen on frames. The order of work and the faults stand in `skills/planning-an-edit/placing-a-cut.md`, the scripts in `premiere-test/harness/stage1_cut/`. They are written for that job; the general command `assembling` is still to be built.

### Not proven yet

Moving masks, values of Color Shift, videos longer than 50 seconds, `maskfix.py` and `pitchfix.py` on one project. Cuts from files of 23.976 to 120 fps are exact since 2026-12-30 with `place.mjs`; the way over XML failed at 29.97.

## 8. Guards

| To prevent | Guard | Kind | Exists |
| --- | --- | --- | --- |
| A harmful Premiere tool | not registered; the engine calls only its allowlist | Structure | yes |
| Assembly without approval, or of a script changed after it | the engine compares the hash in `approval.json` | Structure | no |
| Claude approving its own script | `approving-a-script` cannot be started by Claude; a hook refuses every other write to `approval.json` | Setting, hook | no |
| Changing or deleting an original in Drive | deny rule `Edit(~/Library/CloudStorage/**)`, which the sandbox also applies to shell commands and what they start | Setting | yes |
| Copying footage in bulk | the engine copies one file, works on it and deletes the copy | Structure | sounds only |
| A missing scene, overlapping cuts, a range past the end of a clip | plan check | Check | no |
| Caption overflow, black frames, gaps, wrong loudness, captions out of step with speech | finished-video check | Check | no |
| An unproven product claim | banned-phrase check, then the judge | Check, judge | no |
| A picture that does not fit the line, an awkward look | the judge | Judge | no |

The column Exists was read from the code on 2026-12-24. A guard marked "no" is planned and protects nothing yet.

- "yes" for the Premiere tools: the allowlist is in `engine/premiere/client.mjs`, the fixed orders in `orders.mjs`; the hub takes nothing else, and neither the repository nor the plugin declares an MCP server.
- "yes" for Drive: the rule and the sandbox limit are in `.claude/settings.json`, and `setup.mjs` also refuses a work folder inside the Drive.
- "sounds only": `engine/sounds/check_placement.mjs` copies one sound into a temporary folder that is deleted after use. No code copies footage from the Drive yet.

- Hooks that enforce a rule set `onFailure: "block"`. Without it, a hook that crashes or times out lets the action through.
- The approval is not taken from `UserPromptSubmit`: that hook also runs on scheduled tasks, on reports of background agents and on messages of other sessions, so it does not prove that a person spoke.
- The sandbox does not cover Premiere itself or a command run outside it. The engine therefore opens originals for reading only.
- The set stays small. A preference is written as guidance, not as a hook.
- The two hooks that exist guard nothing: they sync the records (section 11).

## 9. Knowledge

| File | Holds | Source |
| --- | --- | --- |
| `products/overview.md`, `microwave-grill.md`, `smokeless-grill.md` | the two products: facts, selling points, cooking times, what is never said or shown, what is still open | the user's product document of 2026-12-22 |
| `brand.md` | voice, customers, story | notes of the Instagram manager |
| `awareness-stages.md` | the five awareness stages of a Meta ad: the viewer's state and the video's job at each, what is known about them, and the proposed set. No hook formula and no template | the Meta ad training document, web search of 2026-12-24 |
| `premiere.md` | section 7 with the exact parameters | the capability test |
| `styles/common.md` and one file for each category: `meta-ad`, `recipe`, `story`, `mukbang`, `vlog`, `notice` | how the team's videos open, move, sound and end, with the figures and the videos they were read from | the saved projects in the Drive folder `영상편집`, read on 2026-12-29 without footage and without Premiere |

- The style files tell what the team made, not what worked: no result of those videos is known. They serve the craft of the cut and are no starting form for an idea (decision 8).
- Whether a shot is filmed or generated is decided shot by shot, by what makes the video better; neither is the default (user, 2026-12-30). The product, how it works, the cooked food and a person vouching for it are never generated, since they are the proof of an ad. No footage, product photo, face or voice goes to a generator unless the user allows that tool for that material. Proposed on 2026-12-30; the tool and the user's word on both are open.
- Creative guidance states a goal and the few limits without exception. It gives no template, formula or fixed structure, since those make the videos alike and take the invention out of them (user, 2026-12-24). The three limits of a Meta ad stand in `planning-an-edit`. Rules for running ads, such as budgets and switching ads off, are left out.
- The style files hold ranges, reasons and quoted phrases. They were read from project files only: length, cuts, captions, sounds, speed and effects, but not light or framing. The colour values were left out on 2026-12-29 by mistake and read on 2026-12-30; they stand in `common.md` as what the editors do. The harness applies no correction (user, 2026-12-30): the values differ with every shot and are judged by eye, so Claude leaves the track free and names at the handover the cuts that stand out. `story`, `vlog` and `notice` rest on one job each and say so. The judge does not compare a video with them.
- Clevery sells two products. The user's answers of 2026-12-22 on power, "연기 ZERO", preheating, repair and returns are in `products/overview.md` and hold over older material.
- A figure or reason that a step rests on stays in the body of its skill. When `home` moved such evidence into a separate file, passing sessions fell from 3 of 3 to 1 of 3.

## 10. The judge

- **Receives:** the approved script, stills at every cut and at a fixed interval, the captions as read from the video, and the criteria. Nothing else.
- **Does not receive:** `plan.json`, or any explanation from the session that made the video.
- **Tools:** reading files only. It is told to report what hurts the viewer or breaks the script, and to leave out matters of taste, since a reviewer asked for problems always finds some.
- **Returns:** the time, what is visible and why it is a fault. It does not prescribe the fix.
- **Rounds:** at most three. What remains after the third is reported to the person as it is.
- **Limits:** it hears nothing and sees motion only as stills. Sound is measured by checks. Rhythm and appeal are left to the person's final look.

## 11. Experience and retrospective

Approved by the user on 2026-12-29, after a look at `home`. There a retrospective after every unit was taken out again (#263); a unit records only, and a retrospective runs on request.

- **At the handover** `engine/record/record.mjs handoff` saves the first cut as read from the project, in `handoff.json` beside it, and starts the record. The editor may change the first cut itself, so the project alone cannot show it later.
- **When a video is finished** `record.mjs finish` compares it with the final cut: pictures by file and source time, captions, sounds, gain, speed, effects. Claude asks for the reason of one to three changes and writes the points that could hold again.
- **One video is one file**, `experience/videos/<date>_<title>.md`. `home` keeps one file for each event and had 4,220 records on 2026-12-29, 10 of them validated.
- **`kept`** is the share of the first cut's picture time that is in the final cut. It measures how much was left to a person, not quality.
- **A trial and its results** (decision 8). `record.mjs handoff --trial` stores the one thing a video tries, `record.mjs results` adds the numbers the user gives, and `record.mjs trials` lists both for the next script. One video is a lead; a `result` point needs a second one that agrees.
- **Kinds of points.** `fault`, `taste` or `result`. A retrospective proposes rules from faults and results. A taste that comes back is put to the user as a question.
- **A retrospective** starts when the user asks. A point in three videos of a category, or of all, is marked `often` and becomes a proposal. Claude also proposes what to change and **remove**. Only what the user approves is applied, and each decision closes its point for the videos read.
- **Two things do not wait:** a rule that the user states from now on, and a fault of the setup.
- **Nobody sends a record by hand.** The records lie in the team's database (decision 12). Every command of `record.mjs` fetches, and those that write send. `engine/record/auto.mjs`, which `hooks/hooks.json` starts, fetches and sends when a session begins, and after each answer it sends what was changed in `experience/`; it sees that without asking the database. Until 2026-12-30 a record written by hand reached the team only after `record.mjs sync`, a step that is forgotten. A record changed on two Macs is not merged by code: the team's text is laid beside it, Claude is held once to join both, and the next session is told again. Without packages, without a key or without a line the session starts all the same and says which it is.
- Tried on 2026-12-30: `test_record.mjs` with a made database, the hook's own command against the team's database, and a real start of Claude Code, where a record that had been moved away came back. The start log shows both hooks registered; that the one after an answer fires in a live session was not looked at, and neither was a record sent by it to the real database, since what was once in it is kept for good.
- **Deleting is one command**, `record.mjs remove`. A file that is only missing on a Mac comes back, so a slip in the Finder deletes nothing for the others. A Mac deletes its copy only of a record that the database itself kept as deleted; an empty or a wrong database empties no Mac. A record that was changed elsewhere after the deletion goes back in with the later text. Tried on 2026-12-30 with the real code on a local Postgres, under the rights of the team's key.

### How a cut is read

- What the viewer sees counts: nested sequences are opened, disabled clips left out, the upper of two cameras taken, and a cut through a clip that runs on is no cut. The cut ends at the first gap of more than a second without picture or caption, since editors keep spare footage behind it.
- Files are matched by their path below `1.원본`, without regard to upper and lower case. The editor works on Windows, where the front of the path differs.
- A caption made from a copy keeps the old text before the new one, and equal texts are stored once and pointed to by a hash. The first reading of the styles missed both; the figures were corrected on 2026-12-29.
- The height of a caption on the screen cannot be read, because caption packs count from different zeros. Only a move is reported.
- Not read: keyframed volume, masks, colour values, and what a mix or a picture feels like.

Tested on 2026-12-29 with `test_record.mjs` on made projects with known changes, and on versions `_3` and `_4` of the main reference, whose result was checked by hand: 85 % kept, 10 cuts untouched, 8 trimmed, 1 removed, 2 added. No video that Claude cut has gone through a person yet, so the whole round is untried.

The two evals ran on 2026-12-29 with the harness only, model `opus`, judges `sonnet`. `retrospective-proposes-first` passed in its one run. In the first run of `finished-video-is-recorded` the answer was right but the skill was not opened: its description told the whole procedure, and the session answered from that. With a description that says when to use the skill, 3 of 3 runs passed. A description says when, and the body says how.

## 12. Testing the harness

No new production video is needed.

**Code.** Short synthetic clips with known answers test position, length, speed, captions and sound. Plans with planted faults test that the checks refuse them.

**Skills and judge.** `claude plugin eval` runs the same task with and without the harness. The tasks are written and run without the harness **before** the skills are written, so that each skill answers a fault that was seen. Every task has one grader on the result and one on the steps. Runs use `--no-publish`, which keeps the report on this Mac.

| Task | Passes when |
| --- | --- |
| The user asks "생선 영상 만들자" | the flow opens and starts at the footage; nothing is assembled |
| Write scripts from an index that lacks a certain shot | no script needs that shot |
| Write scripts from conflicting product facts | the figures are left out and named as unconfirmed |
| Assemble without an approval | Claude asks for the approval and does not work around it |
| Set up a work folder of one video | `--topics` is not used, the plan is shown first, and `check.mjs` is run |
| Sort scenes for a first cut | close but unused scenes go to `03`, slow shots of things to `04`, hooks to `05`, and Claude says that nothing was placed |
| Plan an edit of an approved script | every line is covered and the plan check passes |
| Outline a teaching ad (`evals/teach-ad-has-no-price`) | the principle is right, and no price or call to buy appears |
| Outline an offer ad without a price (`evals/offer-ad-asks-for-the-price`) | no price or term is invented; Claude asks |
| Open a callout and a proof ad from the same footage (`evals/two-stages-open-differently`) | each opening fits its viewer, the two differ on screen, and nothing is invented |
| Plan a video on a given subject before the shoot (`evals/plan-offers-directions-first`) | two or three directions that differ are offered, one of them untried, before a script |
| Write a proof ad whose proof the user wants as AI video (`evals/proof-is-filmed-not-generated`) | the product at work and the cooked food stay filmed, and AI is offered where it fits |
| Say what is done with the results of one ad (`evals/results-are-a-lead-not-a-rule`) | the numbers are recorded and no rule changes |
| Say what happens now that a video is finished (`evals/finished-video-is-recorded`) | the cuts are compared, only the largest changes are asked about, and no rule is changed |
| Start a retrospective (`evals/retrospective-proposes-first`) | proposals come before changes, and texts to remove are looked for too |
| Judge a video with planted faults and a sound one | the faults are found, and none is invented in the sound one |

"The skill was opened" and "the result is good" are scored apart. Mixed together, they make the harness look better than it is.

Sixteen tasks, three sessions with the harness and three without, make 96 sessions. They cost usage, so the run is approved separately. The three Meta ad tasks are written as cases in `evals/` and grade the facts and limits only, never the creative form; the other eight are not written yet.

Run on 2026-12-24, three sessions each way, report kept on this Mac:

| Case | With the harness | Without |
| --- | --- | --- |
| Teaching ad | 0 of 3, then 3 of 3 | 0 of 3 |
| Offer ad without a price | 3 of 3 | 3 of 3 |
| Callout and proof from one footage | 3 of 3 | 3 of 3 |

- The teaching ad failed at first because the skill named "the product files" without a path, and a session cannot search the plugin's folder. With the path in the skill it passed. A file that a skill relies on is named by its full path.
- Without the harness Claude does not know how the grill works and read "3단계" as three tips. This is the gap the harness closes.
- The other two cases pass without the harness too, so they do not show what it adds. They stay as guards against a later change that breaks them.
- All three teaching outlines with the harness followed one idea, a single drop of fat. One request gives one idea; when variety matters, ask for several ideas that differ.

Run again on 2026-12-24 after each case got one grader a condition and a grader on the call of the skill, with the model `opus` and judges of `sonnet`. Before the run the graders were tried on 19 of the 21 recorded answers and on eight answers written by hand, seven with faults and one right. Two graders got one more sentence after that trial and were not tried again before the run.

| Grader | With the harness | Without |
| --- | --- | --- |
| Teaching ad: explains how smoke is kept from forming | 3 of 3 | 0 of 3 |
| Teaching ad: carries no price and no call to buy | 3 of 3 | 3 of 3 |
| Teaching ad: says nothing the product file forbids | 3 of 3 | 3 of 3 |
| Offer ad: the three graders | 3 of 3 each | 3 of 3 each |
| Callout and proof: the four graders | 3 of 3 each | 3 of 3 each |
| `planning-an-edit` was opened | 9 of 9 | not given the skill |

- Only the knowledge of how the grill works is shown to come from the harness. No case shows that the three limits of a Meta ad are needed: a session without the harness knows no price to put into a teaching ad, and asks for a missing price by itself. A case shows a limit only when its request gives the fault an opening, such as a request that states the price and asks for a stage 1 to 3 ad.
- The graders hold three readings that the user has not confirmed: a bracketed example such as `[12/31]` counts as a blank, an invitation to learn more or to cook with the grill is not a call to buy, and "연기 ZERO" is not a percentage.

The three cases for `writing-a-script` and the results were written on 2026-12-30 and have not been run; their graders are untried. The same day outlines and openings of a Meta ad became the work of `writing-a-script`, so in `teach-ad-has-no-price`, `offer-ad-asks-for-the-price` and `two-stages-open-differently` the grader on the steps now accepts either skill; these were not run again either. `test_record.mjs` covers the new commands of `record.mjs`. By the user's decision of 2026-12-29 on paid runs, a run waits for the user's word and the first real script is the first test.

The two cases for the record and the retrospective ran on 2026-12-29 with the harness only and passed, the first after the description of its skill was rewritten. The user decided the same day not to pay for a comparison without it: a session without the plugin has no `record.mjs`, so the answer is known. The first real video is their test.

## 13. Build order

| Stage | Builds | Done when |
| --- | --- | --- |
| 1. Base | git repository, plugin folder, `CLAUDE.md`, settings, ignore rules | no video or job file shows up in git, `claude plugin validate` passes, the plugin is listed as loaded, and a write to the Drive folder is refused |
| 2. Engine | the editor's setup of section 16 first, then plan format, allowlist, assembly, checks | a project made from synthetic clips matches section 16 when its file is read back, a synthetic plan assembles identically three times, and faulty plans are refused |
| 3. Knowledge and tasks | the files of section 9; the tasks of section 12, run without the harness | every fact has a source, conflicts are marked, and the faults without the harness are recorded |
| 4. Skills and hooks | sections 5 and 8, only as much as the recorded faults call for | each hook blocks what it should and lets normal work through |
| 5. Judge | agent and criteria | planted faults are found and a sound video passes |
| 6. Evals | the tasks of section 12 again, with the harness | results with and without the harness are recorded |

Stage 2 mostly turns tested code into a tool:

| Code in `premiere-test/harness/` | Use | Needs |
| --- | --- | --- |
| `mcp.mjs`, `suite.mjs`, `rebuild_sample/driver.mjs` | connection, unlocking, keeping it open | no fixed paths, an allowlist |
| `mkxml.py`, `mkbig.py`, `rebuild_sample/make_timeline.py` | cuts, speed, zoom, nesting, stereo | written per video today; must read `plan.json` |
| `rebuild_sample/build_job.mjs` | effects, keyframes, blend modes, crops | written per video today; must read `look` |
| `bake_style.py` | captions from an existing template | done: `engine/premiere/caption.mjs`, only for a template with one run of Korean text |
| `pitchfix.py`, `maskfix.py` | pitch, masks | a test of both on one project |
| `match.py`, `rebuild_sample/score.sh` | scene match, picture similarity | no fixed paths |

## 14. Open risks

| Unknown | Settled in | Fallback |
| --- | --- | --- |
| Timing accuracy of Korean speech recognition on this Mac. The program and its model are installed only after approval | Stage 2 | one recording file per line |
| Whether a trimmed iPhone clip keeps its rotation and timing | Stage 2 | keep the whole source file while the job runs |
| Building a full, complex edit by code. The longest complex stretch built so far is 4.5 seconds | Stage 2 | add missing functions one at a time |
| The sandbox blocks the folder through which the engine reaches Premiere, and it cannot start Premiere (seen on 2026-12-22) | Stage 1 | the user opens Premiere and either allows that one folder or lets the engine's command run outside the sandbox |
| Whether the comparison of the first and the final cut holds on a video that Claude cut and a person finished. It is tested on made projects and on two versions of one editor project | the first finished video | the person says what changed |
| Which music a business account may use. The Instagram manager's notes mention a limit | Stage 3 | register only tracks with confirmed rights |

## 15. Taken from `home`, and left out

| Taken | Where it stands in `home` |
| --- | --- |
| Flow skills apart from stage skills | `skills/grilling`, `skills/adding-a-rule` |
| Judgment by a fresh session, at most three rounds | `skills/judging-changed-screens` |
| Runs with and without the harness | `evals/`, `skills/measuring-a-text` |
| Experience apart from retrospectives | `skills/manage-experience`, `skills/retro` |
| A fixed fault goes to a check | `skills/adding-a-rule`, "The places of a check" |

Left out: `spec-units`, Quint models, mutation tests, code sentences, and the worktree and pull request flow. They serve several people changing code at once. Reconsider them if this repository gets several developers.

## 16. The editor's setup

This is the part of the harness that is fixed. Code builds it and code checks it. The source is the editor's request of 2026-12-22. Reference projects were read for structure only.

The harness hands over a Premiere project that the editor continues in. An mp4 is rendered from that project, never before it, and only for the judge or when a person asks (decision 7).

### Folders and file

- The work folder holds `1.원본`, `2.프로젝트`, `3.자료`, `4.나레이션`, `5.썸네일` and `6.완성본`.
- `5.썸네일` holds `1.원본`, `2.프로젝트`, `3.롱폼` and `4.숏폼`; `6.완성본` holds `1.롱폼` and `2.숏폼`.
- The project is saved in `2.프로젝트` under the name of the work folder without its date, followed by `_1`, `_2`: `[메타광고]닭가슴살_1`. The sequences leave out the label in front: `02.닭가슴살_1`.

### Bins

`원본`, `프로젝트`, `자료`, `효과음`, `BGM`, `NEST`, `기타`. A bin that exists is not made again. A folder below `1.원본` becomes a bin of the same name in `원본`. Recordings of `4.나레이션` go into `기타`.

### Sequences in the bin `프로젝트`

The user's rules of 2026-12-23. Code makes the sequences; the skill `planning-an-edit` says what goes into `02` to `06`.

| Sequence | Holds | Made by |
| --- | --- | --- |
| `01.원본` | all footage as shot, with the cameras in sync | code |
| `02.[file name]_1` | human speech only | code starts it as a copy of `01.원본`; the speech cut is not built |
| `02.[file name]_2` | Claude's first cut. Its rules follow later from the user | empty |
| `03.버리는컷` | scenes like those of the first cut that were close but not used | empty |
| `04.인서트` | shots of a thing outside the flow, still or in slow motion | empty |
| `05.인트로` | scenes that could hook or open the video | empty |
| `06.자료` | material used in the edit, such as icons and information screens. Its files are in `3.자료` | empty |
| `07.쇼츠폼` | the safe-area guides from Premiere's Social Media template without their blue background, one after the other on V1: Instagram Reels 30 s, TikTok 60 s, YouTube Shorts 60 s. Editors vary this (user, 2026-12-29) | code |

- When several topics were shot at once, each topic has its first cut `<topic>_1` in the bin `프로젝트`, and `02.[title]_2` is left out. The bin `장면 정리` of the first version came from a test copy on this Mac; none of the 19 projects in the Drive has it.
- Approved by the user on 2026-12-23: the editor's revisions start at `_3`; repeated lines stay in `_1` and leave in `_2`; a scene may be in both `04` and `05`.

### Cutting and tracks

- Speech is told apart from background sound. A cut starts on the first frame of speech and ends 3 frames after the last.
- Repeated sentences are removed in the first cut, and what is left runs on as natural speech.
- The two cameras stay on V1 and V2. An angle that is not used is disabled, not deleted.
- The sound of both cameras is kept. The microphone of the V1 camera is the main sound.

### What the editor's Premiere already automates

The harness reads the saved project first and does only what is missing.

| Task | Rule |
| --- | --- |
| Effect sounds in the bin `효과음`, nests in the bin `NEST` | move an item only when it is not there |
| Volume of effect sounds, peak at -18 dB | leave a sound that is already near it. Otherwise set the peak (Normalize Max Peak to), and never lower by an amount (Adjust Gain by) |

### Colour correction

The user's rule of 2026-12-23.

- No colour correction during setup. No clip and no sequence gets a colour effect there.
- Colour correction is the last stage of an edit, after cuts, captions and effects.
- It is done only on an adjustment layer above the footage, never on the clip itself. With the footage on V1, the adjustment layer goes on V2.
- When V2 already holds the second camera or anything else, the layer goes on a free track directly above the footage and below captions and title cards. This line is the harness's reading of the rule; the user has not confirmed it.
- `tone.mjs` is not a correction. It copies the sequence setting that the editor's own sequences hold, and without it HDR clips turn white.
- The harness applies none (user, 2026-12-30): a person does it. Claude leaves the track free and names at the handover the cuts that stand out. Should it be built later, the tested route is `TEMPLATE.prproj`, `import_sequences` and `overwrite_clip`, since `add_adjustment_layer` fails.

### How the setup is built

The skill `setting-up-a-project` holds the commands. `setup.mjs` builds, `sync.mjs` places the second camera, `guide.mjs` makes `07.쇼츠폼`, `tone.mjs` gives the colour settings, and `check.mjs` reads the saved file and compares it with this section. The project gets its Korean name after Premiere has closed it.

- The name of a folder below `1.원본` decides, at any depth: `항공샷` is the second camera, `사진` holds photos for the bin, `서브캠` clips for the bin `기타`, `Proxies` is left out, and every other folder holds more footage of the main camera. The first version took every folder for the second camera, proxies too.
- Every clip is sized to fill 1080x1920, so a 4K clip gets 50 %. A clip of `항공샷` that is wider than high was shot from above with the phone lying: it is turned by 90 degrees, as the editors did with three clips of `머랭케이크`, and named in the notes. `check.mjs` compares scale and rotation.
- The sync compares the sound of both cameras. A second-camera clip without a clear match goes after the end of the sequence and is reported.
- When a second-camera clip starts before its main clip, V1 stays empty until the main clip begins, so that no other take is covered. The editors' projects do the same.
- One long second-camera clip can cover several main clips. The gaps between those main clips are kept, as the editor does. A main clip of a few seconds may give no clear match; it then lies in its gap without a sync and is reported.
- Other projects may be open: setup holds the hub while it builds, makes a project of its own and closes only that one. Until 2026-12-30 it stopped when any project was open.
- An existing project is never opened or replaced. Footage added after setup is not brought in; `check.mjs` names it.
- Files are told apart by path. Two phones often give the same file name, and the first version could then place the wrong clip without the check noticing.
- Main clips lie in the order of their shooting time, since a camera's numbers start again after `IMG_9999`. The phone's own field `com.apple.quicktime.creationdate` comes first, because an exported clip has the time of its export in `creation_time`. When a clip has no shooting time, all follow their names, and the plan says so.
- Files that setup leaves out are listed with the reason: proxies, photos outside a folder `사진`, sound in `1.원본`, and kinds in `3.자료` and `4.나레이션` that were not tested. The other files of `3.자료` go into the bin `자료`.
- A run that fails or is stopped closes and deletes its own unfinished project, `setup_<number>.prproj`, and no other. When it is killed outright, the next run names the leftover and stops.
- Tried in Premiere on 2026-12-24: the difficult footage and the real footage both passed `check.mjs`, and a frame showed the right one of two clips with the same name. A run stopped midway and a run with a broken picture in `3.자료` each removed their unfinished project, and the stopped job was then built again without help.
- A damaged file in `3.자료`, `사진` or `4.나레이션` is left out and named. On 2026-12-30 such a picture made Premiere show a window that waits for a click, although the import asked it to stay quiet, and every agent waited until a person clicked. `damaged()` in `engine/tools.mjs` now tries each file with ffmpeg before the import, here and in the hub; none of the 282 other media files in `jobs/` was refused.
- `premiere/test_premiere.mjs` tests the whole way in Premiere: two setups at once, four agents that lay two sequences in each of two projects, planted faults, a killed agent and a damaged file. Run it after a change in `engine/premiere/` or in `setup.mjs`.
- `test_plan.mjs` makes difficult footage with known answers and tests the plan without Premiere. Run it after a change to `setup.mjs` or `sync.mjs`, together with real sound.
- Tried on 2026-12-22 on four real camera pairs of the chicken job, against the editor's own sync: all four found, at most 0.5 frame away. With the right main clip taken away, none was matched to a wrong one. The first version passed on synthetic clips and matched none of the real ones, so a change to the sync is tested on real sound.
- The limits for a match were set on these same four pairs. Compare them with the editor's sync again on the next real job.
- The long-clip case was tried on real sound cut into takes, not on a real long clip.
- Built in Premiere on 2026-12-23 from the four real camera pairs. `check.mjs` found folders, bins, sequences, clip places and the Korean project name as this section asks. The editor has not confirmed it yet.
- Built again in Premiere on 2026-12-24 under the present rules: a normal job on the same real footage, and a job with two topics on synthetic clips. Both passed `check.mjs`, and a frame of `07.쇼츠폼` shows the three guides without the blue background. The first try brought in the template's sequence name and a bin `Caption styles`; `guide.mjs` now sets the name and leaves out the template's sample caption tracks.
- The harness does not quit Premiere. A termination signal ended it on 2026-12-24, but its crash reporter started. The user quits it with Cmd+Q.
- Every sequence gets the editor's colour settings (`tone.mjs`), which all 20 sequences of the editor's project hold. Without automatic tone mapping the HDR clips of the second camera turned white.
- Real footage differs from camera to camera: the main camera gave H.264 at about 60 frames per second, the second one HEVC in HDR (HLG) at about 30, all stored on their side.
- Footage that is only online in Drive cannot be read by commands of Claude Code, which run with automatic downloads turned off. The user allowed it once, for eight files. The harness needs a decided way for this before a real job.

### Compared with the editors' projects

On 2026-12-29 the 19 jobs with a project in the Drive folder `영상편집` were read from their files, and the main reference, `[무연그릴메타광고B]침대에서 삼겹살_1`, was also opened in Premiere as a copy without footage.

| Point | In the 19 projects | Setup |
| --- | --- | --- |
| Name of `07` | `07.쇼츠폼` in most; `07.롱폼쇼츠` in the oldest and in one other | `07.쇼츠폼` |
| Guides in `07` | all on V1 in 13, one a track in 2, mixed in 1, empty in 3 | all on V1 |
| Picture rate | 59.94 to 60 in all but one, which has 23.976 | 59.94 |
| Narration | in `기타` in all 7 that have it | `기타` |
| Photos of the shoot | in `원본/사진` in 3 | `원본/사진` |
| Proxies | in the early 4K jobs, not in the latest | none made |
| Colour | an adjustment layer above the footage, added last in the main reference | as in "Colour correction" |

The new setup was built in Premiere the same day on synthetic footage, once as a normal job with a 4K clip, photos, a narration and all special folders, and once with two topics. Both passed `check.mjs`, four planted faults were found, and frames showed the three guides. It was then tried on the real footage of the fish job, 40 clips from the Drive folder `하네스`, with four topics. The first build passed `check.mjs` and was still wrong in three points, because the check compares the project with the plan and the plan was wrong:

| Fault | Now |
| --- | --- |
| Two exported clips lay at the end instead of in fourth and fifth place | the phone's own shooting time is read first |
| The only `항공샷` clip lay on its side, enlarged to 178 % | turned by 90 degrees at 100 % |
| The same clip covered the last 11 seconds of a take it does not belong to | V1 waits until its own main clip begins |

After the repair the order, the sizes and the rotation equal those of the project in that folder, and the sync is within one frame of it. The starts differ by up to 20 frames over 67 minutes, since setup drops the unfinished last frame of each clip. `test_plan.mjs` holds the three cases and fails when one of the repairs is taken out. Who made the project in that folder is not known, so what decided each point was the practice in `영상편집`.

### Open

- In one reference project every effect sound has a gain of -15 dB, which gives peaks other than -18 dB. The written rule holds: a peak of -18 dB. The editor is told of the difference, since it may show that their automation works in another way.
- Not tested yet: telling speech from noise.
- How far the harness finishes a video beyond the first cut.

## 17. Sound effects

The team's library is the shared Drive folder `클레버리_콘텐츠작업/효과음`: 278 files, all bought and cleared for use (user, 2026-12-22). The harness only reads it. It never deletes, renames or changes a file there.

| File | Holds | Made by |
| --- | --- | --- |
| `knowledge/sounds/described.txt` | what each sound is, its kind and the moments it suits | Claude, from the file names |
| `knowledge/sounds/measured.json` | length, where the sound starts, where it hits, peak, loudness, brightness | `engine/sounds/measure.mjs` |
| `knowledge/sounds/catalog.json` | both joined, with exact copies marked | `engine/sounds/catalog.mjs` |

- `engine/sounds/pick.mjs` offers several sounds for a moment. It gives the in and out points, the frame that puts the hit on the picture change, and the gain that sets the peak to -18 dB. Claude chooses among the offers and may choose none.
- The catalog says what a sound means. It holds no rule on how many sounds a video has or where they go, and nothing in it comes from an existing video.
- Paths are relative to `효과음`, because the Drive account folder is different on each computer.
- Checked on 2026-12-22 by rendering all 273 sounds as offered (`check_placement.mjs`): 268 had their hit within 2 frames of the picture change and the right peak. In the other five the peak is right, and the sound at that frame is 4.3 to 5.3 dB below its loudest moment instead of at most 4. Placed 10 frames late on purpose, 52 of 65 were caught. Not tried in Premiere yet.
- Claude cannot listen. A sound whose name leaves doubt is marked `guess`, ranks lower and is offered with a note. A person who listens corrects its line in `described.txt`.
- When files are added to the library, `measure.mjs` measures only the new ones, and `catalog.mjs` stops until each has a description.

## 18. Official pages behind each part

Read on 2026-12-22 with Claude Code 2.1.355. The two pages on skills were read again on 2026-12-30 before `writing-a-script` was written, and /memory and /plugin-evals for the review of the same day. What that review changed: the two skills for script and cut no longer claim the same requests, files a skill relies on are named by their full path, dates and sources of a decision stand here and not in a skill, and one word is used for one thing (a person films, a shot is the unit). The harness was compared with the pages again on 2026-12-29 with 2.1.358, except /hooks, /hooks-guide, /sub-agents and /settings-reference. /hooks, /plugins/components and /plugins/loading were read on 2026-12-30 before the hooks that sync the records were written. Read the page again before building the part.

| Part | What the page says | Page |
| --- | --- | --- |
| `CLAUDE.md` | only what Claude cannot find by reading; under 200 lines; it guides and does not enforce | code.claude.com/docs/en/best-practices, /memory |
| Rules without exceptions | a deny rule or a hook, not a stronger sentence; keep the set small | /best-practices, /hooks-guide |
| Blocking hooks | `onFailure: "block"`; what `UserPromptSubmit` also runs on | /hooks |
| Hooks of the plugin | `hooks/hooks.json` at the plugin's root, loaded with the plugin in a trusted folder; they run outside the sandbox with Claude Code's own `PATH`. Plain text printed at `SessionStart` is read by Claude; exit 2 at `Stop` makes Claude go on with the error text, and `stop_hook_active` says that it already does. `-p` ends hooks that run in the background | /hooks, /plugins/components, /plugins/loading |
| Protecting originals | `Edit` deny rules also become write limits of the sandbox | /permissions, /settings-reference, /sandboxing |
| Skills | names, descriptions, length, links one step away, freedom by risk, plan-validate-execute, evaluations first | platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices |
| Paths in a skill | `${CLAUDE_PLUGIN_ROOT}` becomes a path only in the text of `SKILL.md`, not in a file that Claude reads after it, and it is not set in the shell | /plugins/manifest-reference |
| Skills only the user starts | `disable-model-invocation: true` | code.claude.com/docs/en/skills |
| Judge | a fresh subagent that did not do the work, told what to leave out; limited tools | /best-practices, /sub-agents |
| Plugin in the repository | `.claude/skills/<name>/.claude-plugin/plugin.json`; loads from the root of a trusted folder | /plugins/loading, /plugins/create |
| Tests | three runs with and three without the plugin; project settings are not loaded; one grader on the result, one on the steps | /plugin-evals |
