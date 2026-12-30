---
name: running-a-retrospective
description: Looks back on the records of finished videos and proposes what to add to, change in and take out of the harness, then applies what the user approves. Use only when the user asks for a retrospective, such as "회고하자", "돌아보자", "기록 보고 개선하자". Not when a single video was finished, which recording-what-changed does, and never on Claude's own judgment.
---

# Running a retrospective

A retrospective turns what the videos earned, and the corrections that come back, into better guidance. It also takes away what did not help: each text that stays costs attention in every video. Its aim is videos that earn more, not first cuts that a person changes less.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/engine/record/record.mjs" retrospective`. It fetches the records of the whole team first. It writes `experience/retrospectives/<date>.md` with the finished videos, how much of each first cut was kept, what each video tried and earned, and the open points. When it says that there is no finished record, tell the user and stop.
2. Read the records of the videos it names. Points under two names that mean the same count as one: correct the name in the records, delete the new file and run step 1 again.
3. Look for what to propose:
   - **A `fault` marked `often`** (three videos): find the text that should have prevented it. Change or shorten that text before you add one. When code can measure the fault, propose a check instead of a sentence.
   - **A `taste` marked `often`:** do not propose a rule. Show it to the user and ask whether it is meant for every video or was a habit. A rule made from taste makes the videos alike.
   - **Trials:** compare what videos of one category earned, with the same days and the same kind of spend. Where two or more videos agree, propose what to keep doing or to stop. Where one video stands alone, propose the next trial that would settle it.
   - **A text that did not hold:** a line in the style file of a category that the final cuts contradict, or that people corrected although it was followed. Propose to change it or take it out.
   - **A point marked `seen`** stays open. Name it only when the user's words show that it is meant for every video.
4. Give the user the proposals in one short table: what came back, in which videos, what you would change, add or remove, and what you recommend. Then wait. Nothing in the harness changes before the answer.
5. Apply what was approved. A style stays a description with its range and its reason, never a template. Under `## Decisions of the user` write one line for each decided point, which closes it for these videos:

   ```text
   - `split-long-captions` -> changed: recipe.md, "그렇게 하자"
   ```

   The word after the arrow is `added`, `changed`, `removed` or `left`. The file and the corrected records reach the team by themselves when your answer ends.
6. Test what you changed: `node "${CLAUDE_PLUGIN_ROOT}/engine/record/test_record.mjs"`, the test beside any code you touched, and `claude plugin validate` on the plugin. Report what changed, what was left, what the results say so far, and whether `kept` rises. `kept` says how much work was left to a person, and nothing about how good a video is.
