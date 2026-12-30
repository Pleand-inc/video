# Video harness

Makes short-form videos for Clevery kitchenware on this Mac. The aim is views and, through them, product sales. The editor takes over the Premiere project that the harness builds.

The harness is the plugin in `.claude/skills/video/`. It loads only when Claude Code starts in this folder. The design and the reason for each part are in `docs/harness-design.md`.

## Rules

- Reply to the user in Korean. Write everything in the harness in English; Korean stays only where it is content, a name or a quoted phrase.
- Read the official Anthropic page for a part before building or changing it. Section 18 of the design lists the pages.
- The setup comes from the projects in the Drive folder `영상편집`, and so does the style, by category, in `knowledge/styles/`. Projects on this Mac are tests and no reference. A style describes; it is never a template.
- Originals in the shared Drive are read only. Copy one file, use it, delete that copy, then take the next.
- Do not edit a project that a person has worked on. Build a new one.
- Do not send voice or footage to an outside service.
- The script comes first and is approved before anything is filmed. Once the footage is there, build the cut straight in Premiere. Render an mp4 only when the user asks for one.

## Commands

- See whether this Mac has everything, and how to get what is missing: `npm run check`
- Check the plugin: `claude plugin validate .claude/skills/video`
- Read a project without Premiere: a `.prproj` is gzipped XML; the class `Project` in `engine/project.mjs` reads it
- Test the setup plan: `node .claude/skills/video/engine/setup/test_plan.mjs`
- Compare two cuts, or list the cuts of a project: `node .claude/skills/video/engine/record/cut.mjs`
- Test the comparison, the records and their sync: `node .claude/skills/video/engine/record/test_record.mjs`
- Record what a video earned, or list what each tried and earned: `node .claude/skills/video/engine/record/record.mjs results "<video>" views=12000 days=7`, `record.mjs trials`
- See whether the records here and the team's are alike, which the plugin's hooks keep so by themselves: `record.mjs sync`
- Delete a record for the whole team, only when the user names it: `record.mjs remove "<video>"`
- Lay footage, sounds and captions from a plan, outside the sandbox: `node .claude/skills/video/engine/premiere/place.mjs "<project>" <plan.json>`
- Test the whole way to Premiere after a change to it, outside the sandbox, about two minutes: `node .claude/skills/video/engine/premiere/test_premiere.mjs [<caption.mogrt>]`
- Offer sounds for a moment: `node .claude/skills/video/engine/sounds/pick.mjs --moment reveal --at 1.2`
- Words that `pick.mjs` knows: add `--words`
- Run the evals, with and without the plugin: `claude plugin eval .claude/skills/video --no-publish --model opus --judge-model sonnet -j 3 --max-cost-usd 10`
- Try one case once while changing it: add `--case <name> --runs 1 --ablation none`

## Traps

- A caption made from a copy keeps the old text before the new one, and equal texts are stored once and pointed to by a hash. Read captions with `cut.mjs`, not by searching the file.
- An editor's project opened in the Drive folder may make Drive download its footage. Read the file, or open a copy of it in a folder without footage.
- Test a change to the camera sync on real sound. A version that passed on synthetic clips matched no real pair.
- Run one heavy job at a time. This Mac is short of memory and disk.
- Premiere is reached only through `engine/premiere/door.mjs`. A second connection beside the hub closed Premiere in the tests.
- Premiere spells Korean paths taken apart (NFD). Compare paths after `nfc()` of `engine/base.mjs`.
- The records in `experience/` lie in the team's Neon database, not in git. The key is in `.env`; never print it. What is deleted there stays in `records_before` for good, so a test never writes to that database.
- Hooks load when a session starts. After a change to `hooks/hooks.json`, start a new session or run `/reload-plugins`, and look at it with `claude --init-only --debug-file <file>`.
- Other panels work in the same project at the same time; 영상 작업 도구 puts bins into every new one. Make bins with the order `bins`, never by looking first and making afterwards.
- A Premiere tool that reports success may have done nothing. Read the saved project back or look at a frame.
- Premiere saves only the project in front. Saving another open project reports success and writes nothing.
- A file that cannot be opened makes Premiere show a window that waits for a click and holds up every agent. Import only through the hub, which looks at the files first.
- A caption can be missing after an import that reported success. Compare the saved file with the plan, the text included.
- Find programs with `engine/tools.mjs`; a fixed path such as `/opt/homebrew` is wrong on another Mac.
- The Drive folder has another account name on each computer. Store paths relative to the shared folder.
- The evals cannot start inside Claude Code's sandbox: it refuses their temporary folder and the results folder. Run them outside it.
- `premiere-test/` holds records and test scripts of the capability test. Its media and projects are not in git.
