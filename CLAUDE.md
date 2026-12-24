# Video harness

Makes short-form videos for Clevery kitchenware on this Mac. The aim is views and, through them, product sales. The editor takes over the Premiere project that the harness builds.

The harness is the plugin in `.claude/skills/video/`. It loads only when Claude Code starts in this folder. The design and the reason for each part are in `docs/harness-design.md`.

## Rules

- Reply to the user in Korean. Write everything in the harness in English; Korean stays only where it is content, a name or a quoted phrase.
- Read the official Anthropic page for a part before building or changing it. Section 18 of the design lists the pages.
- Take only the editor's setup from existing projects. Never turn the style of an existing video into a rule.
- Originals in the shared Drive are read only. Copy one file, use it, delete that copy, then take the next.
- Do not edit a project that a person has worked on. Build a new one.
- Do not send voice or footage to an outside service.

## Commands

- Check the plugin: `claude plugin validate .claude/skills/video`
- Test the setup plan: `python3 -I .claude/skills/video/engine/setup/test_plan.py`
- Offer sounds for a moment: `python3 -I .claude/skills/video/engine/sounds/pick.py --moment reveal --at 1.2`
- Words that `pick.py` knows: add `--words`
- Run the evals, with and without the plugin: `claude plugin eval .claude/skills/video --no-publish --model opus --judge-model sonnet -j 3 --max-cost-usd 10`
- Try one case once while changing it: add `--case <name> --runs 1 --ablation none`

## Traps

- Test a change to the camera sync on real sound. A version that passed on synthetic clips matched no real pair.
- Run one heavy job at a time. This Mac is short of memory and disk.
- A Premiere tool that reports success may have done nothing. Read the saved project back or look at a frame.
- The Drive folder has another account name on each computer. Store paths relative to the shared folder.
- The evals cannot start inside Claude Code's sandbox: it refuses their temporary folder and the results folder. Run them outside it.
- `premiere-test/` holds records and test scripts of the capability test. Its media and projects are not in git.
