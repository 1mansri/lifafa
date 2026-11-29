# Polish log, Dir 3 (Shagun card)

## Round 1: the three worst problems

1. **1440 entry, voice card (left column).** About 200px of dead white space between the slip
   and the demo bar. The right column (envelope + register) is full, so the hero column looks
   unfinished and the two columns are out of balance. The slip, which is meant to be a hero card,
   is also too small to carry the screen.
   Fix: make the heard sentence and the slip larger (bigger field values, Rakam at display size,
   the reply on its own full-width row), make the mic larger, and tighten the right column a little
   so both columns end on the same line in the entry and ask states.

2. **390 entry and ask, first screen.** The envelope takes ~300px and the heard sentence wraps
   onto two lines with its tag bars, so the slip's Rakam (the result) and, in the ask state, both
   choice buttons are hidden behind the mic dock. The question wraps with a lone "से?" on its own line.
   Fix: a compact phone envelope, heard sentence sized to fit one line, a tighter 2x2 slip, and in
   the ask state put the two choices straight under the question (draft slip after them), with
   balanced wrapping on the question.

3. **1440 "how it works".** The heading is squeezed into a 340px column and breaks into three
   heavy lines; the step 1 sentence breaks as "ग्यारह / सौ एक"; the "Samjha" card is half empty
   at the bottom. The section reads as a draft next to the app above it.
   Fix: heading and lede on one row across the top, the three steps get the full width, balanced
   wrapping on the spoken sentence, parse rows spread to fill the card, facts as one line at the end.

Also fixed while there (craft, not in the top three): header brand, where "लिफ़ाफ़ा" floated above
the "Lifafa" baseline. Now baseline-aligned.

Note on screenshots: headless Chrome will not open a window narrower than 500px, so `shot.sh ... 390`
renders a 500px-wide layout and crops it to 390 (the right edge looks cut off). The 390 PNGs here
were re-shot through a 390px-wide iframe so they show the real phone layout.

## Round 1, after the fixes (re-shot and checked)

1. 1440: the heard sentence is now 42px, the mic 144px, the slip values 32px with Rakam at 48px,
   and the reply has its own full-width row. "Type instead" moved out from beside the mic to a row
   above the demo bar, next to the other secondary control. Both columns now end on the same line
   (about y=880) in the entry and ask states.
2. 390: the envelope is ~260px instead of ~300px (the wedding name now sits on the "Kul" line, so
   no text crosses the flap). The heard sentence fits on one line. The entry first screen shows the
   whole slip including Rakam and Pichhli baar. The ask first screen shows the question (balanced
   over two lines) and both choices. The engine status moved to the bottom of the card on phone.
3. How it works: the heading is one line at 1440 with the lede beside it, the steps use the full
   width, the spoken sentence fits on one line, and the Samjha rows fill the card. The two-Sharmas
   strip is spread out (no long empty question bar).

Broken things found while checking and fixed: the Samjha card collapsed on phone (rows overlapped)
and now has a minimum row height. Phone header controls are now 48px each with 44px segment
buttons, and the phone input is 16px so iOS does not zoom in.

Still open: on phone in the ask state, "Naya parivar" and the hint sit under the mic dock until
you scroll. There is no dark theme.
