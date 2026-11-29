# Direction approved

Shown on 2026-11-29 (see `index.html` for the board):

| Dir | Name | Logic and source | Shots |
|---|---|---|---|
| 1 | Desk app | Real reference: Things 3, Apple Voice Memos | `shots/dir-1-*.png` |
| 2 | Voice stage | Real reference: Wispr Flow dictation bar, TP-7 recorder (recommended) | `shots/dir-2-*.png` |
| 3 | Shagun card | Best designer: Indian consumer-app studio; App style #4 friendly fintech | `shots/dir-3-*.png` |

Alternates offered: Liquid Glass (roulette App #2), Bauhaus geometry (roulette Web #10), Hardware panel.

User's choice, verbatim: "go with option 3. Shagun card"

Implementation notes:
- Build Dir 3 into the real app (components/, app/), keeping all existing behaviour.
- Self-host Anek Latin + Anek Devanagari (variable width + weight) so Docker needs no network.
- Icons: lucide-react (one set), icon+text pairs inline-flex centred.
- Phone: envelope total on top, voice card, register; full-width mic in a bottom dock.
- Story: the "how it works" section from the draft, no scroll-progress line.
