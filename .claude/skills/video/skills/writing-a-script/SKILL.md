---
name: writing-a-script
description: Plans and writes a Clevery short-form video before it is filmed - the subject, directions to choose from, the script, which shots a person films and which are made as AI video, and the list for the shoot. Use when a video or a Meta ad of an awareness stage is thought up, outlined or written, when a script is rewritten, or when the user says "대본 써줘", "대본 짜줘", "구성안", "기획해줘", "기획안", "소재 추천", "어떤 영상 만들까", "아이디어 줘", "뭐 찍을까", "콘티", "촬영 리스트", "AI 영상", "AI 컷". Not for cutting footage in Premiere, which planning-an-edit does.
---

# Writing a script

The script is the plan of the video, and the plan matters most: the team films what it says, and the edit can only use what was filmed. The videos exist to earn views and, through them, sales. What the team made before is something to learn from and no form to repeat.

Work in this order and stop where the user decides:

1. Read what is known (below).
2. Subject: propose some when none is given. **The user chooses.**
3. Directions: two or three. **The user chooses.**
4. Script, with the source of every shot and the trial. **The user approves.**
5. Shot list for the shoot.

## What to read first

- The job: the product, where the video runs, what must be in it, who acts and where. Ask only for what the request does not tell.
- The product, since everything said or shown about it comes from its file: `${CLAUDE_PLUGIN_ROOT}/knowledge/products/overview.md`, then `${CLAUDE_PLUGIN_ROOT}/knowledge/products/microwave-grill.md` (전자레인지 그릴) or `${CLAUDE_PLUGIN_ROOT}/knowledge/products/smokeless-grill.md` (무연 그릴).
- For a Meta ad, its awareness stage: `${CLAUDE_PLUGIN_ROOT}/knowledge/awareness-stages.md` says what each stage has to do. Ask for the stage when it is not given.
- What earlier videos tried and earned, and what people corrected: `python3 -I "${CLAUDE_PLUGIN_ROOT}/engine/record/record.py" trials` and the same with `points`. A result of one video is a lead and no proof.
- What the team has made: `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/common.md` and the file of the category in the same folder: `meta-ad.md`, `recipe.md`, `story.md`, `mukbang.md`, `vlog.md` or `notice.md`. They tell what was made, not what worked.
- For a kind of video the team has not made, or when the user asks: search the web for what holds viewers in short videos of this field now. Take the mechanism and say where it comes from. Never take lines.

## The subject

The subject is what the video is about: a dish, a trouble at home, a moment of a day, a question people ask. When the user names none, propose three to five and say for each who would care, why now, and which product it leads to and how. Look in the product files, in what earned well and what was never tried, in the season and the days ahead, and in what people cook, complain about and search for. A subject is worth making when a stranger would stop for it even without the product; the product is then its natural answer.

## Directions

Offer two or three before a whole script, each in a few lines. A weak direction is not saved by good lines.

- who the viewer is and what is on their mind, the idea in one sentence, and what they see and hear in the first two seconds
- why this viewer would stop and stay, and what it should make them do or think
- what it tries that the team has not proven
- what a person would film and what would be made as AI video

At least one direction is something the team has not made. One may stay close to what earned well. Say which you would choose and why. For a Meta ad, two directions can both be made: the ad test then decides, not an opinion.

## The script

Use this table, and add a column when the video needs one:

```markdown
| Time | Picture | Source | Line | Sound |
| --- | --- | --- | --- | --- |
| 0-2 s | <what is seen> | 촬영, AI or 자료: <why> | <what is said> | <music, effect, silence> |

Trial: <the one thing this video tries, and the number that would show it>
```

- **Lines are speech.** Write them as a person talks to a friend, not as text reads: "아니 어제 고등어 구웠거든요. 근데 회사 사람들이 다 알아요." Say each one in your head.
- **The first two seconds work without sound.** Most viewers start muted.
- **One story.** Read the finished script from the top as a viewer. No line may contradict another, and the product must answer the trouble that was shown, not one that was never named. Correct it and read again until nothing is left.
- **The trial** is one thing the team has not proven, with its number: "The food opens the video and the face comes second; the hold at 3 seconds should beat the last ad." It goes into the record with the first cut.

Three limits have no exception, because a wrong price or claim in a paid ad costs money and trust:

- Stages 1 to 3 of a Meta ad carry no price, no discount and no call to buy.
- An offer names only the price and terms that the user confirmed for this ad. Without them, ask before writing.
- Proof shows only what a camera really recorded or what was measured, and nothing is claimed that the product file does not allow.

Save the script as `대본.md` at the top of the job folder, `jobs/<date>_<title>/`, and show it with the split of the shots: how many are filmed, how many are AI, and why. Nothing is filmed or generated before the user approves it.

## Camera or AI, shot by shot

Decide for every shot which source makes the video better. Neither is the default. Weigh:

- **What must the viewer believe?** The product, how it works, the cooked food and a person vouching for it are the proof of the video. They are always filmed: a generated one is a false claim.
- **What does each do well?** A camera gives real faces, hands, food and the small clumsy moments that the team's humour lives on. AI gives what no camera can: an exaggeration, a thought made visible, a place or a scale the shoot cannot reach, a scene that would be dangerous or would take a day to build.
- **Will it sit beside the filmed shots?** An AI shot between two filmed ones shows at once when the light, the room or the person differ. It fits best where the video leaves the real room anyway: an imagined scene, a comparison, a title.
- **What does it cost?** A shot that needs another place, another day or a prop nobody has may be better as an AI shot. A shot the actor can do in a minute is better filmed.
- **What if it fails?** Hands, text, known faces and exact products often come out wrong. Write beside each AI shot what is filmed in its place, so that the script never hangs on one result.

For each AI shot write a description to make it from: the subject, what moves, the camera, the light and colour of the shots around it, upright 9:16, its length, and what must not appear, such as text or a logo. A few seconds carry an idea.

- No footage, product photo, face or voice goes to an AI video tool, unless the user has allowed that tool for that material.
- Ask which tool the team uses before the first AI shot. The files go into `3.자료/AI/` of the job and are named in the record, so that a marking that the platform or the law asks for is not forgotten.

## The shot list

After the approval, add to the same file what the team needs on the day:

- The filmed shots in the order of the shoot, by place and setup, not in the order of the script.
- For each: what must be visible, how close, how long to keep rolling, and what to say or do. Everything is filmed upright, 9:16.
- The shots without which the script fails, marked. And a few spare ones that cost nothing while the camera is there: other openings, a slow shot of the product and of the food, a second way to act the turn, and the filmed shot that stands in for each AI shot. They give the edit a choice.

When the footage is in the job folder, the skill `setting-up-a-project` builds the project and `planning-an-edit` cuts it. If the shoot differs from the script, change the script first and say what changed.
