# Placing a cut in Premiere

Learned on 2026-12-24 while the first real cut was built (15 cuts, 11 captions, 40 clips of footage). `engine/` is the folder of the plugin; `SKILL.md` gives its full path.

## Before you start

- Tell the user, before it happens, that the project will close and open again and that this is no fault. Ask them not to touch Premiere meanwhile.
- Work only on a project that the harness made and nobody has edited. Copy the project file to a safe place first.
- Talk to Premiere only through `engine/premiere/client.mjs`. Claude Code's sandbox blocks that connection, so these commands run outside it. Claude cannot start Premiere; the user does.

## Order of work

1. Make one XML that holds all filled sequences, and import it with `import_fcp_xml` into the project that setup made. Give each sequence its final name. Leave out clips of uneven or 30 fps frame rate.
2. Set `set_sequence_display_format` to 107 in each new sequence.
3. Place the clips left out in step 1 with `set_item_in_out` on the item in the bin `원본`, then `overwrite_clip`. Clear the in and out points afterwards.
4. Set scale and position, mirror with `Horizontal Flip`, and disable what is not used.
5. Move voices to the bin `기타` and effect sounds to `효과음`.
6. Export frames and look at them. Save.
7. Add captions with `import_mogrt`. Look at them on the picture: they must not cover a face or the food.
8. Replace the sequences that setup left empty, as described below. Save and close, run `engine/setup/tone.py` on the closed file, and open it again.

Tracks of a first cut: footage on V1, V2 free for the colour layer, captions on V3, product name on V4; voice on A1, effect sounds on A2, original sound on A3, disabled when it is only talk of the crew.

## A short cut into an empty sequence

For about ten cuts, place them straight into the empty sequence that setup made (`set_item_in_out`, then `overwrite_clip`). Then no sequence has to be deleted and the project stays open. Setup gives three video tracks: add the fourth with `add_tracks` before the product name.

## Faults and what to do

| What happens | Do this |
| --- | --- |
| A clip whose frame rate in the XML is not exactly the one Premiere measured comes in a second time, and a 4K clip then lies on its side. Correcting the rate to 30 did not help | Leave it out of the XML (step 3). After the import no `.mov` may lie in the bin `프로젝트` |
| Premiere crashed a few minutes after an import with such second copies (cause likely, not proven) | Look for copies right after each import. Close without saving when there are any |
| `overwrite_clip` puts some sounds on the wanted audio track and on the one below it, over the original sound | Place the sounds first and the footage after them, then read A2 and A3 back |
| `import_mogrt` on a track that does not exist lands on the highest one, and each new caption first covers 5 seconds | Add the track first. Place captions in order of time, and after a repair place all later ones again |
| Sounds imported before the XML come in twice | Do not import them first. Move the ones that the XML brings |
| A clip of uneven frame rate ends a frame early and leaves a black frame | Give it two frames more, then place the clip after it. Check that every clip on V1 starts where the one before it ends |
| `overwrite_clip` on the same place, and `open_project` with a Korean path, report a failure though they worked | Read the project back, then call `unlock` |
| After a crash every edit is refused with `HOST_RECOVERY_REQUIRED` | Confirm what is open, then call `unlock` |
| After a crash Premiere opens its recovered version by itself | Count the sequences. Close without saving and open the file again |
| `delete_sequence` and `delete_project_item` fail as soon as the project holds a caption or `07.쇼츠폼` | Take the sequences out of the closed file. First compare: empty ones must be empty, and `02` must equal `01.원본` |
| `check.py` lists faults for `02` after the speech cut | Expected: it compares `02` with the full copy. Any other fault is real |

- Effect sounds peak at -18 dB in the project. Set the peak of the copy in the work folder, never of the library file.
- Speech recognition invents words over the hum of a microwave. Keep a part in `02` only when both the voice detector and the text agree, and name what was left out.
- Stop at the first failure of a tool and read the message. Do not send the rest of the list.

The scripts of that job are in `premiere-test/harness/stage1_cut/`. They hold its paths and clip numbers: read them for the method, do not run them as they are.
