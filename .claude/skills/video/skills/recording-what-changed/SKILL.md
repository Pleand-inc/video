---
name: recording-what-changed
description: Holds the steps and commands for keeping the record of a video, at the handover of a first cut, after a person has finished it and when its results come in. Use as soon as the user says that a video is finished or was corrected, even when they only ask what happens next, such as "이 영상 끝났어", "최종본 나왔어", "작업자가 고쳤어", "기록해줘", "뭐가 바뀌었는지 봐줘", when the user gives numbers of a video that went out, such as "성과 나왔어", "조회수", "광고 결과", and when a first cut is ready for the editor. Not for a retrospective, which running-a-retrospective does.
---

# Recording what changed

The record is how the next video gets better at its aim, views and sales. It holds what the video tried, what a person changed and why, and what the video earned. It changes no rule by itself.

`record.mjs` below is `node "${CLAUDE_PLUGIN_ROOT}/engine/record/record.mjs"`, and `cut.mjs` lies beside it. They read saved project files, without Premiere and without footage, so a project in the shared Drive may be read where it lies.

The records belong to the team: they lie in its database, and `experience/` is this Mac's copy. Nobody sends or fetches them by hand: every command fetches what is new, those that write send it, and what you write into a record yourself is sent when your answer ends. When you are told that a record was changed on two Macs, join both texts in the file under `experience/` so that nothing of either is lost, then run `record.mjs settle <file>`, which sends it. When the team's records were not reached, go on and tell the user; they are sent once the database answers.

Delete a record only when the user asks for it and names it: `record.mjs remove <video>` takes the record and its handoff away on every Mac of the team. Say which video it is and wait for a yes first. Removing the file under `experience/` deletes nothing; it comes back. The database keeps the last text in `records_before`, so a deletion can be taken back: read it there and write the file again.

## When the first cut is handed over

Save the project, then run this once for each video, before a person edits it:

```bash
record.mjs handoff "<project.prproj>" <category> "<sequence of the first cut>" --trial "<what this video tries>"
```

The trial is the sentence at the end of the script: the one thing this video tries that the team has not proven, and the number that would show it. Without it a result later says nothing about why.

The category is the file in `knowledge/styles/` that you planned by. Without this step nothing can be compared later. When you change the cut again at the user's request and no person has edited it since, run it again with `--again`; the trial stays unless you give a new one.

## When the video is finished

1. Find the record with `record.mjs pending`, and the final cut with `cut.mjs list "<project>"`. The highest number is the usual one. Ask when the project was not named or when two sequences could be the final one.
2. Compare and write the result into the record:

   ```bash
   record.mjs finish "<video>" "<project.prproj>" "<final sequence>"
   ```

   `kept` is the share of the first cut's picture time that is still there. It says how much work was left to a person, not how good the video is.
3. Tell the user in a few lines what changed, and ask for the reason of the one to three changes that matter most for the next video, with the time in the video: "8초 자막을 둘로 나누신 이유가 있나요?". Do not ask for a list of changes, nor about steps that were left to the editor anyway, such as colour.
4. Fill in the record, `experience/videos/<video>.md`, in English with the user's words as they were said:
   - `# Why`: the reasons. Mark what is your own guess as a guess.
   - `# Points`: one line for each correction that could hold for another video, in the form ``- `split-long-captions` (taste): "한 줄에 하나만" (user), 5 captions divided``. Run `record.mjs points` first and reuse the name of a point that means the same, since the count goes by the name. What was true of this footage only is no point.
   - The word in brackets says what kind of correction it was. `fault`: wrong in any video, such as a false claim, a line that contradicts another or a caption outside the safe area. `taste`: the person liked it better another way. `result`: what a video earned speaks for it. When you cannot tell a fault from a taste, ask.
5. Say how much was kept, and which points are now marked `often`. Do not start a retrospective and do not offer new rules.

If there is no handoff, the video cannot be compared. Say so; do not guess what the first cut was.

## When the results come

The user gives the numbers of a video that went out; you record them. Ask how many days after the upload they were read and whether money was spent on it, when that was not said.

```bash
record.mjs results "<video>" days=7 views=12000 hold_3s=0.42 watch_avg=6.1 saves=85 shares=40 note="organic"
```

Use the names the user's numbers have, and for the usual ones these: `days`, `views`, `hold_3s`, `watch_avg`, `saves`, `shares`, and for an ad `spend`, `ctr`, `cpa`, `purchases`. Later numbers of the same video are added with the same command. Then read `record.mjs trials <category>` and tell the user in two or three lines how the video stands beside the others and what that says about its trial. One video proves little: call it a lead, and write a `result` point only when a second video agrees.

## What does not wait for a retrospective

- **The user states a rule from now on** ("앞으로는 이렇게 해"): write it now where it belongs, in the style file of the category or `common.md`, or in the skill or the code for the setup. Show the changed line, and end the point with `applied on <date>`.
- **The setup was wrong:** that is a fault, not a taste. Fix the code in `engine/setup/` and add the case to its test.
