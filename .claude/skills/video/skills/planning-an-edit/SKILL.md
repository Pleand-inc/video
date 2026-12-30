---
name: planning-an-edit
description: Cuts footage that exists into a Clevery short-form video in Premiere - what goes into each sequence (the speech cut, the first cut, spare takes, inserts and intro candidates), how the team finishes each category of video, the limits of a Meta ad, how the cut is built, and what is left to the editor for colour. Use when planning or making a first cut or sorting scenes from footage, or when the user says "컷편집", "1차 컷", "영상 만들어줘", "컷 넣어줘", "인서트 골라줘", "인트로 골라줘", "버리는 컷", "색 보정". Not for the idea or the script of a video, which writing-a-script does.
---

# Planning an edit

The approved script decides what the video is. When there is none, write it first with the skill `writing-a-script`; a script for footage that already exists is written the same way, from what was filmed. For the craft of the cut, read `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/common.md` and the file of the category, which tell how the team's finished videos are paced, captioned and sounded:

| Category | The video is about | File |
| --- | --- | --- |
| Meta ad (메타광고) | a trouble or wish, and the grill as its answer | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/meta-ad.md` |
| Recipe (레시피) | how one dish is made | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/recipe.md` |
| Story (썰) | something that happened to the person | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/story.md` |
| Eating (먹방) | eating what was made | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/mukbang.md` |
| Season, mood (감성·브이로그) | an evening, a season, a feeling | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/vlog.md` |
| Notice (모집·공지) | a call to take part | `${CLAUDE_PLUGIN_ROOT}/knowledge/styles/notice.md` |

Name the category to the user in one line, and ask only when two fit equally. These files describe and do not prescribe: never copy the hook, the lines or the order of an old video, and let the script and the footage decide against a figure. Where the idea of the script asks for another pace, look or sound, follow the script and tell the user where you left the team's habit. One shoot can give videos of several categories.

Then see what people corrected in earlier videos: `node "${CLAUDE_PLUGIN_ROOT}/engine/record/record.mjs" points <category>`. Avoid every `fault`. A `taste` is one person's choice on one video: a hint, and no reason to give up what the script tries.

What each sequence holds is fixed. `[title]` is the name of the project without its label in front: `[메타광고]생선` gives `생선`.

| Sequence | What goes in |
| --- | --- |
| `02.[title]_1` | Human speech only, from `01.원본`. A cut starts on the first frame of speech, with none before it, and ends 3 frames after the last. Repeated lines stay, so another take can still be chosen |
| `02.[title]_2` | Your first cut, made to follow the flow of the video. Repeated lines are removed here |
| `03.버리는컷` | Scenes like those in the first cut that were close but not used |
| `04.인서트` | Shots of a thing that do not carry the story: still, or with slow motion of the camera or the thing |
| `05.인트로` | Scenes that could hook the viewer or open the video. Offer several, since the editor chooses |
| `06.자료` | Material from outside the shoot, such as icons, information screens and AI shots |

- A scene that suits both `04` and `05` goes into both.
- For several topics shot at once, `<topic>_1` in the bin `프로젝트` is the first cut of that topic, in place of `02.[title]_2`.
- The editor's own revisions start at `_3`, or at `_2` for a topic. Never write into them.
- Main camera on V1, second camera on V2. Disable the angle that is not used and do not delete it. Keep the sound of both; the microphone of V1 is the main one.
- Captions and important pictures stay inside the guides of `07.쇼츠폼`: Instagram from 0 s, TikTok from 30 s, YouTube from 90 s, all on V1. An editor may have placed them otherwise, so look before you rely on it.

## Meta ads

A Meta ad belongs to one awareness stage: `1단계 콜아웃`, `2단계 페인`, `3단계 교육`, `4단계 증거` or `5단계 오퍼`. Ask for the stage when it is not given. It decides what the viewer should think at the end; read `${CLAUDE_PLUGIN_ROOT}/knowledge/awareness-stages.md` for the five states. Everything else is your invention, and no stage has a template.

Three limits have no exception, because a wrong price or claim in a paid ad costs money and trust:

- Stages 1 to 3 carry no price, no discount and no call to buy.
- An offer names only the price and terms that the user confirmed for this ad. Without them, ask before writing.
- Proof shows only what the footage really shows or what was measured.

At every stage, what is said about a product comes from its file. Read `${CLAUDE_PLUGIN_ROOT}/knowledge/products/overview.md` first, for what holds for both, and then the file of the product, for what it does and what may not be claimed: `${CLAUDE_PLUGIN_ROOT}/knowledge/products/microwave-grill.md` (전자레인지 그릴) or `${CLAUDE_PLUGIN_ROOT}/knowledge/products/smokeless-grill.md` (무연 그릴).

## Colour correction

A person corrects the colour, last, after cuts, captions and effects, and only on an adjustment layer above the footage: footage on V1, layer on V2. When V2 is taken, it is the free track directly above the footage and below captions. Leave that track free and apply no correction yourself: colour is judged by eye and differs with every shot, and a still tells you too little.

At the handover say that the colour is still to be corrected, and name the cuts that stood out on the frames you checked, with the time and what you saw: a white surface burnt out, one scene yellower or darker than the cuts beside it. Name what you saw, not a value to set.

## Building the cut

Once the user has approved the script, build the cut in the Premiere project. Never render a separate preview video first: the user watches the result in Premiere, and a preview means that the same edit is made twice and then differs from the project. Render an mp4 only when the user asks for one.

1. Set the project up with the skill `setting-up-a-project`, unless that is done. Open it and lay the cut in its sequences first. A shot that must be made outside Premiere, such as an effect or a 3D picture, comes after that: agree on it with the user, leave its place in the cut, and bring it in through the bin `자료` and the sequence `06.자료`.
2. Read [placing-a-cut.md](placing-a-cut.md) before the first call to Premiere. It holds the order of work and the faults that already cost a rebuild. The folder it calls `engine/` is `${CLAUDE_PLUGIN_ROOT}/engine/`.
3. Fill every sequence of the table above that the footage has something for, not only the first cut.
4. Check frames exported from Premiere, and read the timeline back.
5. Save, leave the project open on the first cut and tell the user what to look at. You cannot hear: ask the user to judge the sound.
6. Hand the cut over with the skill `recording-what-changed` before a person edits it, with the trial that the script names. Without that step nobody can later tell what was changed, or what the video was meant to find out.

Until a narration is recorded, a voice made on this Mac may hold its place. Say that it is temporary.

`place.mjs` lays footage, sounds and captions; the rest is done tool by tool. Say plainly what has not been placed.
