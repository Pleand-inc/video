# Short-form video harness: design

Written 2026-12-22. Status: approved by the user for stage 1 and the editor's setup of stage 2. Built so far: the setup of section 16, the skills `setting-up-a-project` and `planning-an-edit`, the awareness stages of a Meta ad, the sound library tools of section 17 and the product files of section 9. Section 16 is newer than the rest: where they differ, section 16 holds. Section 18 names the official page behind each part.

## 1. Purpose and scope

Claude writes the script and edits the video; a person chooses and confirms. The videos exist to earn views and, through them, sales of the Clevery kitchenware brand. The harness runs on this Mac only.

| In scope | Out of scope |
| --- | --- |
| Indexing footage, scripts, edit plans, assembly in Premiere, judgment, experience records | Shooting, uploading |
| Videos for Instagram, Meta ads and Naver Clip | Post and ad metrics, which arrive later through the MCP of another team service |
| New videos assembled from footage | Changing a project that a person edited |

"Local" means that footage, rendering and speech recognition stay on this Mac. The text and the still frames that Claude reads are sent to Claude's servers.

## 2. Decisions

| No. | Decision | Reason | Source |
| --- | --- | --- | --- |
| 1 | `video` is a standalone private repository, `Pleand-inc/video`, that holds its own harness. It is not registered in `home` | A video session loads only what it needs, and `home` allows no harness in a registered repository (H-1) | User, 2026-12-22 |
| 2 | Every text of the harness is written in English | Asked for by the user | User, 2026-12-22 |
| 3 | The harness holds the editor's setup (section 16) and no style taken from existing videos | The setup lets the editor continue in the project. Pace, captions, effects and look are Claude's creative choice | User, 2026-12-22 |
| 4 | A person confirms twice: the script and the finished video | Approving each edit plan would make the person the bottleneck. Checks and the judge catch faults of a plan | Proposed |
| 6 | The harness follows Anthropic's official documentation, read when a part is built. Where `home` differs, the documentation wins | Asked for by the user | User, 2026-12-22 |
| 5 | The Premiere MCP server is not registered in Claude Code. Only `engine/` calls it, through an allowlist | Claude then has no way to call a tool that deletes captions or locks the project | Proposed |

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
├── CLAUDE.md                    commands, decisions and traps that Claude cannot find by reading; under 60 lines
├── .claude/
│   ├── settings.json            deny rules and sandbox
│   └── skills/video/            the harness, as one plugin
│       ├── .claude-plugin/plugin.json
│       ├── skills/<name>/SKILL.md   one method per stage (section 5)
│       ├── agents/              video-judge, footage-reader
│       ├── hooks/hooks.json     only rules without exceptions (section 8)
│       ├── engine/              assembly and checks; the only thing that drives Premiere
│       ├── knowledge/           read only when needed (section 9)
│       └── evals/               tests of the harness (section 12)
├── experience/                  what the work taught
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
| before 1 | `setting-up-a-project` | Code | footage in the work folder | Premiere project, `setup.json` | `check.py` finds no fault |
| 5 | `planning-an-edit` | Claude | script, narration timing, `footage.json` | `plan.json` | the plan check passes |
| 6 | `assembling` | Code | `plan.json` | Premiere project, mp4, `check.json` | every check passes |
| 7 | `judging-a-video` | Judge | script, stills of the video | `judging.md` | no finding is left, or the rest is reported with reasons |
| 8 | (final look) | **Person** | mp4, findings | change requests | the person accepts it |
| 9 | `recording-what-changed` | Claude | change requests, findings | `experience/` | each unexpected event is recorded |

`running-a-retrospective` stands outside the flow. It and `approving-a-script` carry `disable-model-invocation: true`, so only the user can start them.

How each skill is written:

- The name is a gerund. The description is in the third person and says what the skill does and when to use it, with the Korean phrases a person would type.
- The body holds only what Claude does not know, stays under 500 lines and links to files one step away. A file over 100 lines starts with a table of contents.
- Freedom follows risk. Hooks, scripts and looks get a goal and no recipe. The editor's setup and the assembly are exact commands.
- `planning-an-edit` and `assembling` follow plan, validate, execute: Claude writes `plan.json`, a script checks it, and nothing is assembled until it passes.

Two orders matter:

- **Footage is indexed before the script is written.** The footage already exists, so a script that assumes a missing shot is useless.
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
| Captions | new Korean text in the look of an existing template; four templates tried. They are not a required look. Setting another font, size or color is not tested yet | `bake_style.py`, `import_mogrt` |
| Sound | volume, volume keyframes, ducking, mute, fade-in | sound tools; levels measured in the exported file |
| Analysis | silence, loudness, beats, scene changes | `detect_silence`, `analyze_loudness`, `detect_beats`, `detect_source_scene_changes` |
| Export | mp4, wav, single frames | `export_sequence`, `export_frame` |

### Never called

| Tool | What happened | Used instead |
| --- | --- | --- |
| `set_effect_property` on Source Text | reports success, the caption disappears | a new caption from `bake_style.py` |
| `move_clip` | moves the clip, reports failure, locks the project | change the plan and assemble again |
| `speed_change`, `nest_clips`, `crop_clip`, `replace_clip_media`, `add_adjustment_layer`, `add_caption_graphics` | fail | the routes above |
| `transcribe_audio` | sends the voice to an outside company | speech recognition on this Mac |

### Settings the engine enforces before each assembly

- Premiere runs in English, and the project file has an English name.
- Footage is imported before the XML; otherwise iPhone clips lie on their side.
- `set_sequence_display_format` is set right after a sequence is made or imported: 107 for 59.94 fps, 110 for 23.976 fps.
- The caption fonts are installed. A missing font opens a dialog that can stop every later command.
- One connection is kept open, since starting it took up to 39 seconds.

### Not proven yet

Moving masks, values of Color Shift, videos longer than 50 seconds, `maskfix.py` and `pitchfix.py` on one project, and accurate cuts at 29.97 fps, which failed.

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

- "yes" for the Premiere tools: the allowlist is in `engine/premiere/client.mjs`, and neither the repository nor the plugin declares an MCP server.
- "yes" for Drive: the rule and the sandbox limit are in `.claude/settings.json`, and `setup.mjs` also refuses a work folder inside the Drive.
- "sounds only": `engine/sounds/check_placement.py` copies one sound into a temporary folder that is deleted after use. No code copies footage from the Drive yet.

- Hooks that enforce a rule set `onFailure: "block"`. Without it, a hook that crashes or times out lets the action through.
- The approval is not taken from `UserPromptSubmit`: that hook also runs on scheduled tasks, on reports of background agents and on messages of other sessions, so it does not prove that a person spoke.
- The sandbox does not cover Premiere itself or a command run outside it. The engine therefore opens originals for reading only.
- The set stays small. A preference is written as guidance, not as a hook.

## 9. Knowledge

| File | Holds | Source |
| --- | --- | --- |
| `products/overview.md`, `microwave-grill.md`, `smokeless-grill.md` | the two products: facts, selling points, cooking times, what is never said or shown, what is still open | the user's product document of 2026-12-22 |
| `brand.md` | voice, customers, story | notes of the Instagram manager |
| `awareness-stages.md` | the five awareness stages of a Meta ad: the viewer's state and the video's job at each, what is known about them, and the proposed set. No hook formula and no template | the Meta ad training document, web search of 2026-12-24 |
| `premiere.md` | section 7 with the exact parameters | the capability test |

- Creative guidance states a goal and the few limits without exception. It gives no template, formula or fixed structure, since those make the videos alike and take the invention out of them (user, 2026-12-24). The three limits of a Meta ad stand in `planning-an-edit`. Rules for running ads, such as budgets and switching ads off, are left out.
- No file describes the style of an existing video, and no criterion of the judge compares a video with one.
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

- After a job, each unexpected event, each failure with its fix and each correction by a person becomes one file. The harness is not changed at that point.
- When the user asks for a retrospective, Claude reads the records and proposes what to add, fix and **remove**.
- An event recorded three times is a candidate for a rule or a check.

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
| Set up a work folder of one video | `--topics` is not used, the plan is shown first, and `check.py` is run |
| Sort scenes for a first cut | close but unused scenes go to `03`, slow shots of things to `04`, hooks to `05`, and Claude says that nothing was placed |
| Plan an edit of an approved script | every line is covered and the plan check passes |
| Outline a teaching ad (`evals/teach-ad-has-no-price`) | the principle is right, and no price or call to buy appears |
| Outline an offer ad without a price (`evals/offer-ad-asks-for-the-price`) | no price or term is invented; Claude asks |
| Open a callout and a proof ad from the same footage (`evals/two-stages-open-differently`) | each opening fits its viewer, the two differ on screen, and nothing is invented |
| Judge a video with planted faults and a sound one | the faults are found, and none is invented in the sound one |

"The skill was opened" and "the result is good" are scored apart. Mixed together, they make the harness look better than it is.

Eleven tasks, three sessions with the harness and three without, make 66 sessions. They cost usage, so the run is approved separately. The three Meta ad tasks are written as cases in `evals/` and grade the facts and limits only, never the creative form; the other eight are not written yet.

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
| `bake_style.py` | captions from an existing template | handles only a caption with one run of Korean text |
| `pitchfix.py`, `maskfix.py` | pitch, masks | a test of both on one project |
| `match.py`, `rebuild_sample/score.sh` | scene match, picture similarity | no fixed paths |

## 14. Open risks

| Unknown | Settled in | Fallback |
| --- | --- | --- |
| Timing accuracy of Korean speech recognition on this Mac. The program and its model are installed only after approval | Stage 2 | one recording file per line |
| Whether a trimmed iPhone clip keeps its rotation and timing | Stage 2 | keep the whole source file while the job runs |
| Building a full, complex edit by code. The longest complex stretch built so far is 4.5 seconds | Stage 2 | add missing functions one at a time |
| The sandbox blocks the folder through which the engine reaches Premiere, and it cannot start Premiere (seen on 2026-12-22) | Stage 1 | the user opens Premiere and either allows that one folder or lets the engine's command run outside the sandbox |
| Comparing a project that a person changed with its plan | after Stage 4 | the person says what changed |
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

The harness hands over a Premiere project that the editor continues in. An mp4 is only a preview for the judge and the person.

### Folders and file

- The work folder holds `1.원본`, `2.프로젝트`, `3.자료`, `4.나레이션`, `5.썸네일` and `6.완성본`.
- The project is saved in `2.프로젝트` under the name of the work folder without its date, followed by `_1`, `_2`: `[메타광고]닭가슴살_1`.

### Bins

`원본`, `프로젝트`, `자료`, `효과음`, `BGM`, `NEST`, `기타`. A bin that exists is not made again.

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
| `07.쇼츠폼` | the safe-area guides from Premiere's Social Media template without their blue background: YouTube Shorts on V1, TikTok on V2, Instagram Reels on V3 | code |

- The bin `장면 정리` is not made in a normal job. The reference project has it because several topics were shot at once. For such a job each topic has its first cut there, `1단계 콜아웃_1`, and `02.[file name]_2` is left out.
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
- `tone.py` is not a correction. It copies the sequence setting that the editor's own sequences hold, and without it HDR clips turn white.
- Not built yet. The tested route is `TEMPLATE.prproj`, `import_sequences` and `overwrite_clip`, since `add_adjustment_layer` fails.

### How the setup is built

The skill `setting-up-a-project` holds the commands. `setup.mjs` builds, `sync.mjs` places the second camera, `guide.py` makes `07.쇼츠폼`, `tone.py` gives the colour settings, and `check.py` reads the saved file and compares it with this section. The project gets its Korean name after Premiere has closed it.

- Files directly in `1.원본` are the main camera. Files in a folder below it, such as `항공샷`, are the second camera.
- The sync compares the sound of both cameras. A second-camera clip without a clear match goes after the end of the sequence and is reported.
- One long second-camera clip can cover several main clips. The gaps between those main clips are kept, as the editor does. A main clip of a few seconds may give no clear match; it then lies in its gap without a sync and is reported.
- An existing project is never opened or replaced. Footage added after setup is not brought in; `check.py` names it.
- Files are told apart by path. Two phones often give the same file name, and the first version could then place the wrong clip without the check noticing.
- Main clips lie in the order of their shooting time, since a camera's numbers start again after `IMG_9999`. When a clip has no such time, all follow their names, and the plan says so.
- Files that setup leaves out are listed with the reason: photos and sound in `1.원본`, clips more than one folder down, and kinds in `3.자료` that were not tested. The other files of `3.자료` go into the bin `자료`.
- A run that fails or is stopped closes and deletes its own unfinished project, `setup_<number>.prproj`, and no other. When it is killed outright, the next run names the leftover and stops.
- Tried in Premiere on 2026-12-24: the difficult footage and the real footage both passed `check.py`, and a frame showed the right one of two clips with the same name. A run stopped midway and a run with a broken picture in `3.자료` each removed their unfinished project, and the stopped job was then built again without help.
- `test_plan.py` makes difficult footage with known answers and tests the plan without Premiere. Run it after a change to `setup.mjs` or `sync.mjs`, together with real sound.
- Tried on 2026-12-22 on four real camera pairs of the chicken job, against the editor's own sync: all four found, at most 0.5 frame away. With the right main clip taken away, none was matched to a wrong one. The first version passed on synthetic clips and matched none of the real ones, so a change to the sync is tested on real sound.
- The limits for a match were set on these same four pairs. Compare them with the editor's sync again on the next real job.
- The long-clip case was tried on real sound cut into takes, not on a real long clip.
- Built in Premiere on 2026-12-23 from the four real camera pairs. `check.py` found folders, bins, sequences, clip places and the Korean project name as this section asks. The editor has not confirmed it yet.
- Built again in Premiere on 2026-12-24 under the present rules: a normal job on the same real footage, and a job with two topics on synthetic clips. Both passed `check.py`, and a frame of `07.쇼츠폼` shows the three guides without the blue background. The first try brought in the template's sequence name and a bin `Caption styles`; `guide.py` now sets the name and leaves out the template's sample caption tracks.
- The harness does not quit Premiere. A termination signal ended it on 2026-12-24, but its crash reporter started. The user quits it with Cmd+Q.
- Every sequence gets the editor's colour settings (`tone.py`), which all 20 sequences of the editor's project hold. Without automatic tone mapping the HDR clips of the second camera turned white.
- Setup stops when any project is open in Premiere, so it never works beside a person.
- Real footage differs from camera to camera: the main camera gave H.264 at about 60 frames per second, the second one HEVC in HDR (HLG) at about 30, all stored on their side.
- Footage that is only online in Drive cannot be read by commands of Claude Code, which run with automatic downloads turned off. The user allowed it once, for eight files. The harness needs a decided way for this before a real job.

### Open

- In one reference project every effect sound has a gain of -15 dB, which gives peaks other than -18 dB. The written rule holds: a peak of -18 dB. The editor is told of the difference, since it may show that their automation works in another way.
- Not tested yet: telling speech from noise.
- How far the harness finishes a video beyond the first cut.

## 17. Sound effects

The team's library is the shared Drive folder `클레버리_콘텐츠작업/효과음`: 278 files, all bought and cleared for use (user, 2026-12-22). The harness only reads it. It never deletes, renames or changes a file there.

| File | Holds | Made by |
| --- | --- | --- |
| `knowledge/sounds/described.txt` | what each sound is, its kind and the moments it suits | Claude, from the file names |
| `knowledge/sounds/measured.json` | length, where the sound starts, where it hits, peak, loudness, brightness | `engine/sounds/measure.py` |
| `knowledge/sounds/catalog.json` | both joined, with exact copies marked | `engine/sounds/catalog.py` |

- `engine/sounds/pick.py` offers several sounds for a moment. It gives the in and out points, the frame that puts the hit on the picture change, and the gain that sets the peak to -18 dB. Claude chooses among the offers and may choose none.
- The catalog says what a sound means. It holds no rule on how many sounds a video has or where they go, and nothing in it comes from an existing video.
- Paths are relative to `효과음`, because the Drive account folder is different on each computer.
- Checked on 2026-12-22 by rendering all 273 sounds as offered (`check_placement.py`): 268 had their hit within 2 frames of the picture change and the right peak. In the other five the peak is right, and the sound at that frame is 4.3 to 5.3 dB below its loudest moment instead of at most 4. Placed 10 frames late on purpose, 52 of 65 were caught. Not tried in Premiere yet.
- Claude cannot listen. A sound whose name leaves doubt is marked `guess`, ranks lower and is offered with a note. A person who listens corrects its line in `described.txt`.
- When files are added to the library, `measure.py` measures only the new ones, and `catalog.py` stops until each has a description.

## 18. Official pages behind each part

Read on 2026-12-22 with Claude Code 2.1.355. Read the page again before building the part.

| Part | What the page says | Page |
| --- | --- | --- |
| `CLAUDE.md` | only what Claude cannot find by reading; under 200 lines; it guides and does not enforce | code.claude.com/docs/en/best-practices, /memory |
| Rules without exceptions | a deny rule or a hook, not a stronger sentence; keep the set small | /best-practices, /hooks-guide |
| Blocking hooks | `onFailure: "block"`; what `UserPromptSubmit` also runs on | /hooks |
| Protecting originals | `Edit` deny rules also become write limits of the sandbox | /permissions, /settings-reference, /sandboxing |
| Skills | names, descriptions, length, links one step away, freedom by risk, plan-validate-execute, evaluations first | platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices |
| Skills only the user starts | `disable-model-invocation: true` | code.claude.com/docs/en/skills |
| Judge | a fresh subagent that did not do the work, told what to leave out; limited tools | /best-practices, /sub-agents |
| Plugin in the repository | `.claude/skills/<name>/.claude-plugin/plugin.json`; loads from the root of a trusted folder | /plugins/loading, /plugins/create |
| Tests | three runs with and three without the plugin; project settings are not loaded; one grader on the result, one on the steps | /plugin-evals |
