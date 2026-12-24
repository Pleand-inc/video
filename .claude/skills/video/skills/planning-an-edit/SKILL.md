---
name: planning-an-edit
description: Decides what goes into each sequence of a Clevery short-form video - the speech cut, the first cut, spare takes, inserts and intro candidates - what a Meta ad of each awareness stage must do, and how colour is corrected. Use when planning or making a first cut, sorting scenes or planning a Meta ad or ad set, or when the user says "컷편집", "1차 컷", "인서트 골라줘", "인트로 골라줘", "버리는 컷", "색 보정", "메타 광고 소재", "콜아웃", "페인", "교육 소재", "증거 소재", "오퍼 소재".
---

# Planning an edit

Pace, order and look are your creative choice. Never take them from an existing video. What each sequence holds is fixed.

| Sequence | What goes in |
| --- | --- |
| `02.[name]_1` | Human speech only, from `01.원본`. A cut starts on the first frame of speech, with none before it, and ends 3 frames after the last. Repeated lines stay, so another take can still be chosen |
| `02.[name]_2` | Your first cut, made to follow the flow of the video. Repeated lines are removed here |
| `03.버리는컷` | Scenes like those in the first cut that were close but not used |
| `04.인서트` | Shots of a thing that do not carry the story: still, or with slow motion of the camera or the thing |
| `05.인트로` | Scenes that could hook the viewer or open the video. Offer several, since the editor chooses |
| `06.자료` | Material from outside the shoot, such as icons and information screens |

- A scene that suits both `04` and `05` goes into both.
- For several topics shot at once, `<topic>_1` in the bin `장면 정리` is the first cut of that topic, in place of `02.[name]_2`.
- The editor's own revisions start at `_3`, or at `_2` for a topic. Never write into them.
- Main camera on V1, second camera on V2. Disable the angle that is not used and do not delete it. Keep the sound of both; the microphone of V1 is the main one.
- Captions and important pictures stay inside the guides of `07.쇼츠폼`.

## Meta ads

A Meta ad belongs to one awareness stage: `1단계 콜아웃`, `2단계 페인`, `3단계 교육`, `4단계 증거` or `5단계 오퍼`. Ask for the stage when it is not given. It decides what the viewer should think at the end; read `${CLAUDE_PLUGIN_ROOT}/knowledge/awareness-stages.md` for the five states. Everything else is your invention, and no stage has a template.

Three limits have no exception, because a wrong price or claim in a paid ad costs money and trust:

- Stages 1 to 3 carry no price, no discount and no call to buy.
- An offer names only the price and terms that the user confirmed for this ad. Without them, ask before writing.
- Proof shows only what the footage really shows or what was measured.

At every stage, what is said about a product comes from its file. Read `${CLAUDE_PLUGIN_ROOT}/knowledge/products/overview.md` first; it names the file of each product and what may not be claimed.

## Colour correction

Do it last, after cuts, captions and effects, and only on an adjustment layer above the footage: footage on V1, layer on V2. When V2 is taken, use the free track directly above the footage and below captions.

## What code cannot do yet

No code finds speech, places these cuts or adds the adjustment layer yet. Give the user the plan as a list of file, start, end, sequence and reason, and say that it has not been placed in Premiere.
