# Lifafa UI: shared spec for three direction drafts

Every direction uses this exact content. Only the design differs, so the user can compare.

## What it is

Lifafa is a voice-first shagun (wedding gift envelope) register for Indian weddings. At the gift
table, a relative opens each envelope and says one sentence, for example
"शर्मा जी कानपुर वाले ग्यारह सौ एक". Lifafa fills a slip (name, place, method, amount), recognises the
family from earlier weddings ("last time they gave ₹2,100"), speaks a short Hindi reply, and keeps
the night's total. When two families match, it asks instead of guessing ("Kanpur wale ya Lucknow
wale?") and the next sentence can be just the answer.

Who uses it: the uncle or aunt at the gift desk, eyes on envelopes and cash, at a noisy wedding;
on a laptop at the desk or a phone. Who judges it: hackathon judges (Scaler x Wispr, "India runs
on voice") watching a 3-minute demo and opening the app at http://localhost:3000.

Emotional tone: trustworthy with money, calm under pressure, unmistakably Indian-wedding, modern.
The user said the current UI looks like AI slop: the header is weak, the scroll-progress line is
bad, icons and text are misaligned, it is text heavy. The user prefers less text.

## Output format (same for all three)

- One self-contained responsive HTML page: `design-demos/dir-N.html`.
- The first screen at 1440x900 IS the working app (mic, what was heard, the slip, the register).
  No marketing hero above it.
- Below the app: ONE "how it works" section, about one screen tall at 1440x900.
- It must also be designed for a phone at 390x844 (not just "not broken").
- `?state=ask` in the URL switches the app to the ask state (see below). Default is the entry state.
- Allowed external resources: Google Fonts stylesheets; Lucide icons via
  `https://unpkg.com/lucide@0.469.0/dist/umd/lucide.min.js` (`<i data-lucide="mic"></i>` then
  `lucide.createIcons()`). Nothing else. Small inline JS is fine.

## Hard rules

- Readability: body text >= 14px (16px on phone), labels >= 12px, text contrast >= 4.5:1,
  tap targets >= 44px on phone.
- **Header**: one clean row. Brand at the left, the wedding name, controls grouped at the right.
  Every control the same height, on one centre line. No floating pill in the middle of the header.
  The demo stepper needs a proper home (for example a slim bar attached to the voice area, or a
  "Demo" control that opens the script), not a toast-like pill.
- **Icons**: one set only (Lucide). Every icon+text pair is `display:inline-flex; align-items:center`
  with a fixed gap; icon size matched to the text (16px icon with 13-14px text, 20px with 16-18px).
  No vertical-align hacks. Zoom into your screenshots and check every icon sits on the text's
  centre line.
- **No scroll-progress bars, no decorative lines that move with scroll, no fade-in on scroll.**
- No template decoration: no all-caps eyebrow label above every heading, no "A · B · C" middle-dot
  chains, no trailing "→" on buttons, no single coloured word in a heading, no 01/02/03 on things
  that are not a sequence, no purple or violet, no gradient glow, no emoji, no rounded card with a
  coloured left border, no glassmorphism blur cards.
- Avoid the model's default look (warm cream page + heavy high-contrast serif headline + terracotta
  or brick-red accent). The current app is exactly that; do not rebuild it.
- Amounts always in Indian grouping with tabular figures: ₹1,101, ₹8,802.
- Colour: derive from the subject (wedding colours: rani pink, marigold/haldi, mehendi green,
  kumkum red, peacock blue, ivory) and write one sentence on why. Keep chroma controlled:
  large areas low chroma, accent only in small areas. Follow 60-30-10 (neutral / secondary / accent).

## Content (use these exact strings)

Brand: "Lifafa" (Hindi: लिफ़ाफ़ा). Wedding: "Rahul weds Priya", 29 Nov.

Controls in the app:
- Mic button. Idle prompt: "Dabaiye aur boliye" (or press Space).
- Speech engine status: "Browser speech". Small note: "Wispr key not set".
- Reply language toggle: हिंदी / English. Sound on/off. Theme (light/dark) optional.
- Type instead of speaking: input with placeholder "Verma ji 2100 online", button "Likho".
- Demo stepper: step 1 of 11, "Nayi entry", sentence "Sharma ji Kanpur wale gyarah sau ek",
  buttons previous / "Chalao" (play) / next.
- Register actions: "CSV" (export), "Demo reset".

Entry state (default), what was just heard: "शर्मा जी कानपुर वाले ग्यारह सौ एक"
- Words tagged by the field they filled: शर्मा जी -> Naam, कानपुर वाले -> Jagah, ग्यारह सौ एक -> Rakam.
- Slip: Naam "शर्मा जी", Jagah "कानपुर", Tareeka "Cash", Rakam "₹1,101". Status: "Likh liya".
- Pichhli baar (last time): ₹2,100, "Rohit ki shaadi", Nov 2024.
- Spoken reply (Hindi): "लिख लिया। पिछली बार इक्कीस सौ।"

Ask state (`?state=ask`), what was just heard: "शर्मा जी 2100"
- Question: "दो शर्मा परिवार मिले। कौन से?" (Do Sharma parivar mile. Kaun se?)
- Draft slip: Naam "शर्मा जी", Jagah = the missing field (this is the question), Tareeka "Cash",
  Rakam "₹2,100".
- Choices: "Kanpur wale" (Pichhli baar ₹2,100, Rohit ki shaadi, Nov 2024);
  "Lucknow wale" (Pichhli baar ₹1,100, Neha ki shaadi, Feb 2023); "Naya parivar".
- Hint: "Bas boliye: Kanpur wale".

Today's register ("Aaj ka register", 5 lifafe), newest first:

| Time | Naam | Jagah | Tareeka | Rakam | Pichhli baar |
|---|---|---|---|---|---|
| 2:58 pm | Sharma ji | Kanpur | Cash | ₹1,101 | ₹2,100 (2024) |
| 2:55 pm | Verma ji | Aliganj | UPI | ₹2,100 | ₹1,100 (2023) |
| 2:51 pm | Bade mama | Lucknow | Cash | ₹5,100 | ₹5,100 (2024) |
| 2:47 pm | Gupta ji | Gomti Nagar | Saamaan | Saree | ₹1,100 (2024) |
| 2:40 pm | Tiwari ji | Jhansi | Cash | ₹501 | new family, no history |

Totals: Kul ₹8,802. Cash ₹6,702. UPI ₹2,100. 1 saamaan (Saree). "Abhi aane baaki: 9" (families on
record who have not come yet).

Earlier weddings in the register: "Neha ki shaadi" (Feb 2023), "Rohit ki shaadi" (Nov 2024).

## The "how it works" section (one screen, little text)

Heading: "Shaadi ki diary, ab bolkar". One line under it:
"Ek vaakya boliye. Lifafa naam, jagah aur rakam khud likh leta hai."
Then show the mechanism visually (not three identical cards): the spoken sentence becoming the
filled slip, and the two-Sharmas question. Three real steps (a true sequence, numbering allowed):
Boliye / Samjha / Likh liya. Optional single line of facts: "Koi key nahi. Offline parser.
Data aapke phone par."

## Screenshots to make and look at yourself

Use headless Chrome from the command line (do NOT use the Playwright or Chrome DevTools MCP tools:
other designers are using that browser at the same time):

```bash
bash design-demos/shot.sh dir-N.html 1440 900  dir-N-1440.png
bash design-demos/shot.sh dir-N.html 1440 900  dir-N-1440-ask.png "?state=ask"
bash design-demos/shot.sh dir-N.html 390  844  dir-N-390.png
bash design-demos/shot.sh dir-N.html 390  844  dir-N-390-ask.png "?state=ask"
bash design-demos/shot.sh dir-N.html 1440 2000 dir-N-1440-full.png
bash design-demos/shot.sh dir-N.html 390  2600 dir-N-390-full.png
```

Files land in `design-demos/shots/`. Open every one with the Read tool and look closely.
