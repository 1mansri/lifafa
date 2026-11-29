# Dir 2 (Voice stage): polish log

## Before the round: construction fixes (first shots)

- `?state=ask`: `display: revert` on the state switch reset the keys grid and question flex to block,
  so the keys stacked over the mic. Now each state hides the other's elements; nothing is reverted.
- Devanagari sat 2 to 3px above the Latin centre line in every control (Anek Devanagari has
  ascent 1.01em and descent 0.69em). Every text run beside an icon now uses
  `text-box: trim-both cap alphabetic`, so हिंदी, लिफ़ाफ़ा and the Hindi reply sit on the icon's centre line.
- Readouts clipped the reph in शर्मा जी (`overflow: hidden`), and the Devanagari values sat 6px above
  "Cash" and "₹1,101". Clipping removed; values trimmed to cap and baseline, so all four share one baseline.
- Geist Mono money looked like code (slashed zero, a full-cell comma: "₹8 , 802"). Money now uses
  Anek Latin tabular figures; Geist Mono stays for times, counters and device labels.
- Headless Chrome will not lay a window out narrower than 500px, so shot.sh at 390 cropped a 500px
  layout. `dir-2-phone.html` frames the page at a true 390px; the 390 shots come from it.

## Round 1: the three worst problems

1. **390, entry and ask, readouts 2x2**: the Tareeka cell gets a stray left hairline and indent,
   because `nth-child` counts the hidden ask/entry copy of the Jagah cell. Header: "Rahul weds Priya"
   loses the descender of the y (reads "Priva"), because the trimmed box is also `overflow: hidden`.
   Fix: place the cells by field class, not position; untrim the truncating wedding name on the phone.
2. **1440, register rail, under Kul**: the cash/UPI split bar is a thin horizontal bar under the
   total. It reads as a progress line, the thing the user called ugly, and it needs a legend.
   Fix: remove the bar and the legend squares. The four figures already say it.
3. **1440 ask, stage**: the choice keys sit about 20px from the mic bezel, and a dead 110px gap sits
   between the question and the readouts. The answer keys float away from the empty Jagah they fill.
   Fix: in ask state the readouts follow the question directly, the keys attach under them, and the
   free space goes above the console.

Also fixed (small breakage): on the phone the "Boliye" sentence broke inside a phrase (ग्यारह / सौ एक),
so phrases are now kept whole; the phone rail footer wrapped unevenly, so it is now a short column.

## After round 1

Re-shot all six and checked each one. All three are fixed: on the phone the 2x2 readouts have clean
hairlines and "Priya" keeps its descender, the rail has no bar, and in ask state the keys sit right
under the readouts with room above the mic.

Still open:
- At 1440 the rail has about 140px of empty space between the last row and the footer. It was left
  empty on purpose so the footer lines up with the demo strip.
- The 390x2600 capture ends at the "Likh liya" slip. The ask example and the facts row fall below it.
- The `text-box` trim needs Chrome 133+ or Safari 18.2+. Elsewhere Devanagari sits about 2px high again.
