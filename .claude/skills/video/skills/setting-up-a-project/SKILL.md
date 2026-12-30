---
name: setting-up-a-project
description: Builds the editor's Premiere Pro project for a work folder of footage - folders, bins, sequences, two cameras in sync and the safe-area guide - and checks the saved file. Use when the user asks to set up a project or prepare footage for editing, or says "세팅해줘", "프로젝트 만들어줘", "기본 세팅", "싱크 맞춰줘".
---

# Setting up a project

The setup is the editor's and is fixed. Run the commands as they stand and do not build any part of it by hand. When a program is missing, `npm run check` in the folder of the harness names it.

1. Get the work folder. It is on this Mac, is named like `26.12.17_[메타광고]닭가슴살`, and holds the footage in `1.원본`. The name of a folder below it, at any depth, decides what happens to its files:

   | Folder | Goes to |
   | --- | --- |
   | `항공샷` | second camera, V2 |
   | `사진` | its bin only |
   | `서브캠` | the bin `기타`, not the timeline |
   | `Proxies` | left out |
   | any other, such as `주말촬영` | main camera, V1 |

   Icons, pictures and sounds for the edit are in `3.자료`, recordings of the voice in `4.나레이션`.
2. Find out whether the footage holds one video or several topics shot at once. One video is the normal case. Use `--topics` only when the user says there are several. Topics that are stages of a Meta ad are named `1단계 콜아웃`, `2단계 페인`, `3단계 교육`, `4단계 증거`, `5단계 오퍼`.
3. Show the plan. It changes nothing:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/engine/setup/setup.mjs" "<work folder>" --dry-run
   ```

   Check the plan with the user before building:
   - `folders`: what each folder was taken for. Ask when a name does not fit what the user said, for example a second camera in a folder with another name.
   - `notes`: clips that found no sync. They go after the end of the sequence.
   - `skipped`: files that are left out, with the reason. Ask whether one of them belongs in the project.
   - `order`: `time of shooting` is normal. With `file name` a clip had no shooting time, so ask whether the order of the main clips is right.
4. Ask the user to open Premiere if it is not open, and tell them that setup closes its project at the end to finish the file. Other projects may stay open, but nobody should click in Premiere meanwhile. Then run the same command without `--dry-run`. For several topics add `--topics "1단계 콜아웃,2단계 페인"`. Claude Code's sandbox blocks the way to Premiere, so this command runs outside it. Setups of several folders may be started at once: they take turns by themselves.
5. Check the saved file. Setup is done only when this prints `the setup matches`:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/engine/setup/check.mjs" "<work folder>"
   ```

   If it lists faults, setup or its plan is wrong, not the check. Report them, and do not repair the project by hand.

Then open the project in Premiere again and show `01.원본`, so that the user is not left with a closed project.

Run `node "${CLAUDE_PLUGIN_ROOT}/engine/record/record.mjs" pending`. If it names earlier videos, ask in one line whether they are finished, so that their changes can be recorded.

A run that stops removes its own unfinished project and says why. Fix that cause and run it again. Do not open, change or delete a project that a person has worked on.

The three guides in `07.쇼츠폼` lie one after the other on V1. Editors place them in other ways too; that is no fault in a project that a person has worked on.

Setup does no colour correction. The sequence setting for HDR footage is part of the setup and is not a correction.
