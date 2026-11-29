# Dir 1 (Desk app): polish round 1

Round 1 shots: `shots/dir-1-*.png` (first pass). Three worst problems, worst first.

1. **390, entry state: the bottom sheet buries the register.** The sheet is about 590px tall, so
   "Aaj ka register" is sliced in half by the sheet's top edge and not one row is visible. The
   sheet repeats itself ("Likh liya" at the top, "लिख लिया।..." again at the bottom) and the history
   row is broken ("R... Nov 2024": the hidden dot left the name in a 20px column). In the ask state
   the sheet covers the total with no scrim, so the cut-off "₹8,802" looks like a layout bug.
   Fix: merge status and spoken reply into one line on phone, swap the timeline for a single
   "Pichhli baar" row, tighten the summary and the demo tray so the newest row sits fully above
   the sheet; give the ask state a scrim because it is a blocking question.

2. **1440, inspector: about 300px of dead panel under the slip, in both states.** The slip, the
   thing the desk uncle checks, is small for the space it has, and the reply floats mid-panel.
   Fix: give the heard sentence its recording (a Voice Memos style clip line), make the slip
   the hero (bigger values, ₹ amount at 36px), and pin the spoken reply to the bottom of the
   panel on the same bottom line as the voice dock, so input (dock) and output (reply) pair up.
   Ask state: larger choice rows (72px).

3. **1440 and 390, voice dock idle: the waveform reads as a dashed divider.** At 14% height the
   bars collapse into dots, so the capsule, where this direction spends its boldness, looks
   empty when idle. The missing-field highlight in the ask slip also crashes into the card's
   rounded corner and flap.
   Fix: show the last clip as a real low-contrast waveform when idle (pink only while
   listening); draw the missing Jagah field as an inset rounded dashed field.

## After the fixes (re-shot, checked)

- 390 entry: the newest row (Sharma ji, ₹1,101) now sits fully above the sheet; the sheet is one
  status/reply line, tagged sentence, slip and one "Pichhli baar" row. Ask: scrim plus sheet.
- 1440: the reply bubble is pinned level with the dock's main bar (same top and bottom, same
  20px radius); the slip is larger; the heard clip line fills the top. Some air remains between
  the timeline and the reply, but it now reads as deliberate.
- The idle dock waveform reads as a recording. The Jagah field is inset and dashed; the caret no
  longer blinks to invisible, so it shows in still screenshots.
- Also: the two-Sharmas strip in "how it works" now spaces its columns evenly.
- Phone shots are taken through `dir-1-phone.html` (a 390px iframe) in a 500px window and then
  cropped to 390, because headless Chrome will not lay out narrower than 500px.
