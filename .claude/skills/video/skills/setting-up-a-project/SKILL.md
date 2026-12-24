---
name: setting-up-a-project
description: Builds the editor's Premiere Pro project for a work folder of footage - folders, bins, sequences, two cameras in sync and the safe-area guide - and checks the saved file. Use when the user asks to set up a project or prepare footage for editing, or says "세팅해줘", "프로젝트 만들어줘", "기본 세팅", "싱크 맞춰줘".
---

# Setting up a project

The setup is the editor's and is fixed. Run the commands as they stand and do not build any part of it by hand.

1. Get the work folder. It is on this Mac, is named like `26.12.17_[메타광고]닭가슴살`, and holds the main camera in `1.원본` and the second camera in a folder below it, such as `1.원본/항공샷`. Icons, pictures and sounds for the edit are in `3.자료`.
2. Find out whether the footage holds one video or several topics shot at once. One video is the normal case. Use `--topics` only when the user says there are several. Topics that are stages of a Meta ad are named `1단계 콜아웃`, `2단계 페인`, `3단계 교육`, `4단계 증거`, `5단계 오퍼`.
3. Show the plan. It changes nothing:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/engine/setup/setup.mjs" "<work folder>" --dry-run
   ```

   Check the plan with the user before building:
   - `notes`: clips that found no sync. They go after the end of the sequence.
   - `skipped`: files that are left out, with the reason. Ask whether one of them belongs in the project.
   - `order`: `time of shooting` is normal. With `file name` a clip had no shooting time, so ask whether the order of the main clips is right.
4. Ask the user to open Premiere with no project open. Then run the same command without `--dry-run`. For several topics add `--topics "1단계 콜아웃,2단계 페인"`. Claude Code's sandbox blocks the folder through which Premiere is reached, so this command runs outside it.
5. Check the saved file. Setup is done only when this prints `the setup matches`:

   ```bash
   python3 -I "${CLAUDE_PLUGIN_ROOT}/engine/setup/check.py" "<work folder>"
   ```

   If it lists faults, setup or its plan is wrong, not the check. Report them, and do not repair the project by hand.

A run that stops removes its own unfinished project and says why. Fix that cause and run it again. Do not open, change or delete a project that a person has worked on.

Setup does no colour correction. The sequence setting for HDR footage is part of the setup and is not a correction.
