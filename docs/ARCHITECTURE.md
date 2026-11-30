# Lifafa — architecture

Lifafa is a voice-first shagun (wedding gift) register. The person at the gift desk speaks each envelope; Lifafa writes it down, recognises the family from earlier weddings, and answers "what did they give last time?" out loud. Later, anyone in the family can search the whole register by voice: "Kanpur wale kaun aaye?", "5000 se zyada kisne diya?".

This document explains how it is built and why each choice fits a prototype that judges must be able to start with one command and no keys.

## The one core flow

1. The desk person taps the mic and says: *"शर्मा जी कानपुर वाले ग्यारह सौ एक"*.
2. Speech becomes text (browser recognition, or Sarvam when a key is set).
3. The parser turns the text into an intent: an entry for **name** शर्मा, **place** कानपुर, **amount** ₹1,101, **mode** cash.
4. The family matcher finds the Sharmas of Kanpur from earlier weddings (written in Latin script back then) and not the Sharmas of Lucknow.
5. The entry is saved, and the app says back, in Hindi: *"लिख लिया। शर्मा जी कानपुर वाले, ग्यारह सौ एक। पिछली बार इक्कीस सौ।"*

If something is missing or ambiguous, step 5 is a question instead ("दो परिवार मिले… कौन से?"), and the next utterance can be just the answer ("Lucknow wale").

A question about the register goes through the same pipeline: *"Kanpur wale kaun aaye?"* becomes a search (place = Kanpur, every wedding), the register shows the matching entries with their total, and the answer is spoken: *"Kanpur वाले: 2 परिवार, 4 एंट्री, कुल चौवन सौ एक रुपये। …"*

## Components

```mermaid
flowchart LR
    Mic[Mic] --> STT{Speech to text}
    STT -->|default| B[Browser recognition]
    STT -->|SARVAM_API_KEY set| S[/api/transcribe → Sarvam/]
    B --> P[Parser]
    S --> P
    Typed[Typed text / sample buttons] --> P
    P --> D[Desk conversation]
    D <--> M[Family matcher]
    D <--> L[(Register in localStorage)]
    D --> R[Reply: text + Hindi speech]
```

| Piece | File | What it does |
|-------|------|--------------|
| Speech in | [lib/speech/browser.ts](../lib/speech/browser.ts), [lib/speech/record.ts](../lib/speech/record.ts) | Browser recognition with live transcript; or record, convert to 16 kHz WAV, send to Sarvam through our server |
| Speech proxy | [app/api/transcribe/route.ts](../app/api/transcribe/route.ts), [app/api/speak/route.ts](../app/api/speak/route.ts) | Holds the key on the server; sends known names and places as Sarvam's `keyterms`; speaks replies with Sarvam's Bulbul voice |
| Script handling | [lib/text.ts](../lib/text.ts) | Normalises Devanagari and Latin spellings; builds sound keys that match across scripts |
| Amounts | [lib/numbers.ts](../lib/numbers.ts) | Reads Hindi, English, digit and mixed amounts; speaks amounts back in natural Hindi |
| Vocabulary | [lib/lexicon.ts](../lib/lexicon.ts) | The gift-desk words in both scripts: wale, ji, diye, relations, payment modes, items, commands |
| Parser | [lib/parse.ts](../lib/parse.ts) | Sentence → intent (entry, lookup, search, correction, undo, total, cash count, answer) |
| Register and matching | [lib/ledger.ts](../lib/ledger.ts) | Stores weddings, families and gifts; decides whether a spoken name is a known family, a new one, or ambiguous; runs searches |
| Conversation | [lib/desk.ts](../lib/desk.ts) | Applies intents, remembers the pending question, writes the reply |
| Screen | [components/Desk.tsx](../components/Desk.tsx), [components/Turn.tsx](../components/Turn.tsx) | Mic, tagged transcript, slip or question, reply, envelope total, register, family history |

## Why it is built this way

| Choice | Why, for this prototype | Not chosen, and why |
|--------|-------------------------|---------------------|
| **Rule-based parser, no language model** | Works with no key, offline, in milliseconds. Every decision can be explained and tested. Writes exactly what was said: it cannot round ₹1,101 to ₹1,100 or invent a name, which matters for money records. | An LLM: needs a key (judges would see "key not set" at the main step), adds latency at a busy desk, and may "tidy up" amounts or names. |
| **Sound keys for names** | The same family is spoken as "शर्मा" today and typed as "Sharma" last year. A consonant skeleton (`srm`) matches across scripts and spellings without any service. | Transliteration APIs or embeddings: need a network or a key, and are harder to explain. |
| **Ask, don't guess** | When two families fit, a wrong guess silently corrupts the register for years. One spoken question costs two seconds. | Picking the closest match: fast but wrong in exactly the case that matters (two Sharma families). |
| **Browser speech by default, Sarvam as an upgrade** | Default works for every judge with no key. Sarvam's Saaras model is trained on 22 Indian languages and code-mixed speech, takes the register's names as `keyterms`, writes amounts as digits, and its key is available on sign-up. If Sarvam gets costly or goes down, the desk falls back to browser speech or typing, through the same parser. | Cloud speech only: judges without a key could not run the main flow, and an outage would stop the desk. |
| **Replies spoken in Hindi** | The desk person's eyes and hands are on envelopes and cash. Amounts are spoken as people say them ("ग्यारह सौ एक"). With a Sarvam key the voice is Sarvam's Bulbul, since many devices have no Hindi voice; without one, the browser's. | Screen-only confirmation: forces looking down after every envelope. |
| **One Next.js app, one container** | Page and the small Sarvam proxy in one codebase, one port, one `docker compose up`. | Separate frontend and backend: two services, twice the ways to fail at start-up. |
| **Register in the browser (localStorage)** | Nothing to set up, works offline at a venue, nothing leaves the device. Judges open the app and talk to it at once, with no sign-up. | A database with accounts: another container, a login screen between the judge and the voice feature, and every judge writing into one shared register on the public link. Planned for family sharing (see Limits). |
| **Search as filters, not free text** | A spoken question becomes the same kinds of fields an entry has (family, place, amount, method, item, wedding), so the parser, matcher and tests are shared, and the answer can be checked against the list on screen. | Full-text search over the transcripts: misses "शर्मा" vs "Sharma" and cannot answer "more than 5000". |
| **Typed input and sample buttons** | The mic only works on https or localhost and in Chrome/Edge. Judges on another machine still see the full flow, through the identical pipeline. | Mic only: the demo fails silently on the wrong browser. |

## What the parser understands

Each word is one of three things:

- a **known desk word**, in either script: `wale/वाले`, `ji/जी`, `diye/दिए`, `online`, `mama/मामा`, `hatao/हटाओ`…
- part of a **number**: `gyarah sau ek`, `ग्यारह सौ एक`, `1101`, `11 सौ 1`, `dhai hazaar`, `sava lakh`;
- **open vocabulary**: a name or a place.

A small grammar assigns open words:

| Pattern | Meaning |
|---------|---------|
| `X ji`, `Shri X` | X is the name |
| `X wale` | X is the place (`Gomti Nagar wale`, `Sector 15 wale`) |
| `X mama`, `bade mama` | relation, with X as the name if present |
| `office wale`, `gaon wale` | group |
| `X se` | place, when a name is also given |
| `… nahi nahi Y` | the part after the correction wins |
| `X 1100, Y 2100` | two entries |
| `kaun`, `kisne`, `dikhao`, `khojo` + filters | a search over every wedding |
| `5000 se zyada`, `1000 se kam`, `more than 5000` | amount more or less than |
| `X ki shaadi mein`, `X wali shaadi` | one wedding (a search filter, never a name) |

Edge cases handled: surnames that are number words (`Das ji`), `likh do` where "do" is the verb not "two", quantities before items (`ek saree`), `₹`, commas and `/-` in amounts.

## Recognising a family again

A spoken name is compared with every family on record:

- **name**: sound keys of each word must agree; "Ramesh Sharma" and "Suresh Sharma" are different people;
- **place / group**: if both sides have one, they must agree; this separates the Sharmas of Kanpur from the Sharmas of Lucknow;
- **relation**: "mama" fits "bade mama"; "chhote mama" does not.

Result: one clear match (use it, and add any new detail such as a place), no match (new family), or a tie (ask).

## Design

**Concept:** "Shagun card". The night's total is the one number everyone asks, so it lives in a rani-pink envelope block, the colour of the shagun envelope. Every sentence fills a slip: each spoken phrase is tagged with the field it filled, a missing field is an empty box, and the question offers large buttons.

The direction was chosen from three full drafts (a native desk app, a dark voice stage, and this one); the drafts and the decision record are in `design-demos/`.

### Colour: 60-30-10

| Share | Role | Value | Where it appears |
|-------|------|-------|------------------|
| 60% | Quiet rose-grey page, white cards | `#f4f1f1`, `#ffffff`, `#f8f5f5` | Page, voice card, register, slip |
| 30% | Rani pink | `#c2205c` (flap `#a91a50`, band `#9e184b`) | The envelope total block, the field tags, the brand mark |
| 10% | Small signals | mehendi `#3b6a1c`, marigold `#f4a81d` | "Likh liya" chip; a question waiting, the empty field, the शुभ seal |

Ink `#1d1517` carries text and the mic. Every text pair meets WCAG AA (4.5:1).

### Type

- **Anek Devanagari** (Ek Type) for everything, Latin and Devanagari, so Hinglish and Hindi share one skeleton.
- Its width axis gives the big totals their weight (`font-stretch: 108-114%`) without a second font; amounts use tabular figures and Indian grouping (₹1,10,871).
- Bundled in `public/fonts`, so the Docker build needs no font download.

### Icons

One set, Lucide (`lucide-react`). Every icon and text pair is an inline-flex row with a fixed gap, and the text is trimmed to its cap height so icons sit on its centre line.

### Layout by screen

| Width | Layout |
|-------|--------|
| Phone, up to 760px | Envelope total on top, then the voice card (what was heard, the slip or question, typing, demo bar), then the register with its search box. The mic is a full-width button docked at the bottom; the weddings list opens as a bottom sheet. |
| Tablet, 761-1023px | The same single column, with the big mic inside the voice card. |
| Laptop, 1024px and up | Voice card on the left; envelope and register on the right (528px, 440px below 1180px). |

The voice card and the register adapt to their own width (container queries): the slip folds to two by two and register rows to two lines when space is short.

### Motion

- **Moves:** the field tags under a spoken sentence, once; question choices rising in; the mic ring following your voice level.
- **Does not move:** anything repeated every few seconds at the desk, such as writing an entry or updating the total.
- **How it works section:** Lenis smooth scroll driven by GSAP's ticker; the field tags settle into place once when the section appears, and the voice bars move only while it is on screen. Nothing starts hidden, and there is no scroll-progress bar.
- **Reduced motion:** animations are replaced by a short fade or removed.

## Testing

`npm test` runs 38 tests with Node's built-in test runner: amounts in all forms, extraction in both scripts, matching across scripts and spellings, corrections, multi-entry sentences, voice search (place, amount ranges, method, item, wedding), separate weddings, complete conversations including the "which Sharma?" question and the end-of-night cash count, and the speech route with no keys and with Sarvam (its network call mocked).

## Limits and next steps

| Limit now | Next step |
|-----------|-----------|
| One device, one register | Share one family register across phones; export already works as CSV |
| Vocabulary is the common gift-desk words | Add words seen in real desks; an optional LLM fallback for sentences the rules cannot parse, returning the same intent shape, never writing amounts itself |
| Browser recognition needs internet | On-device recognition where browsers support it; Sarvam for noisy venues |
| UPI gifts are spoken like cash | Log UPI gifts automatically from a payment link or QR (e.g. Razorpay) and keep voice for cash and items |

## Hackathon rules

| Rule | How it is met |
|------|---------------|
| Starts with `docker compose up` | One service from one Dockerfile |
| Port declared | `3000:3000` |
| Works with no secret keys | Browser speech, local parser, local storage |
| "Key not set" message | "Sarvam key not set" above the mic; the flow continues with browser speech |
| `.env.example`, starts without `.env` | Every variable optional |
| About 300+ lines of own code | About 9,800 lines across lib, components, styles and tests |
