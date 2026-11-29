# Yahin — architecture

"Yahin" (यहीं, "right here") is a working name. Change it freely.

## What the prototype does

A person describes where they live the way they would to a delivery rider on the phone:

> "Hanuman mandir ke peeche, teesri gali, neela gate"

The app turns that into a pin on a map, the official 10-character DIGIPIN for that spot, and spoken directions for the rider in the rider's own language.

That is the one core flow. Everything in this document exists to make that flow work end to end, with no secret keys, from a single `docker compose up`.

## The flow

```mermaid
flowchart LR
    A[Customer speaks] --> B[Speech to text]
    B --> C[Normalise]
    C --> D[Parse into constraints]
    D --> E[Look up landmarks]
    E --> F[Solve for location]
    F -->|unsure| G[Ask a follow-up by voice]
    G --> A
    F -->|confident| H[Pin + DIGIPIN]
    H --> I[Share link]
    I --> J[Rider hears directions in their language]
```

| Step | Input | Output | Runs where |
|------|-------|--------|-----------|
| Speech to text | Microphone audio | Transcript | Browser by default; Wispr API when a key is set |
| Normalise | Transcript in Devanagari or Latin script | One consistent phonetic form, number words turned into numbers | Server |
| Parse | Normalised text | List of constraints (see below) | Server |
| Look up landmarks | Landmark phrases | Matching places with coordinates | Server, from a bundled file |
| Solve | Constraints + places | Best location and an uncertainty radius | Server |
| Follow-up | Uncertainty too large, or two landmarks match | One spoken question | Browser |
| DIGIPIN | Latitude and longitude | 10-character code | Server |
| Rider directions | Constraints + rider language | Sentences, shown and spoken | Browser |

## The core idea: every phrase is a constraint

This is the part that is hard to copy, and the part to explain to judges.

We do not ask a language model "where is this?". We turn each spoken phrase into a constraint and then find the spot on the map that satisfies the most constraints.

| Spoken phrase | Constraint | What it means for a candidate point |
|---------------|-----------|-------------------------------------|
| "mandir ke paas" | `NEAR(mandir)` | Closer to the landmark scores higher |
| "school ke saamne" | `OPPOSITE(school)` | Across the nearest road from the landmark |
| "mandir ke peeche" | `BEHIND(mandir)` | On the far side of the landmark from the main road it faces |
| "bank ke bagal mein" | `BESIDE(bank)` | Same side of the same road, adjacent |
| "5th cross pe" | `ON_ROAD(5th cross)` | On that named road |
| "teesri gali" | `NTH_LANE(3, from previous landmark)` | On the third side street counted from the landmark |
| "neela gate", "doosri manzil" | `DETAIL(...)` | No effect on the pin; passed to the rider as a last-metre note |

How the solver works:

1. Take the landmarks the parser found and collect candidate points: one every 10 m along every road and lane within 400 m of them. A delivery always ends on a road or lane, so that is where we look.
2. Score each candidate against every constraint. Each constraint gives a soft score between 0 and 1, not a hard pass or fail, so one slightly wrong phrase does not wipe out the answer.
3. The answer is the centre of the best-scoring cluster. The uncertainty radius is how far the near-best candidates spread.
4. If the radius is above 40 m, or two landmarks matched the same phrase, ask one follow-up question out loud ("Kaun sa mandir: Hanuman mandir ya Ganesh mandir?" or "Aas-paas aur kya hai?"). At most two follow-ups, then show the best guess with its radius.

Why this design:

- **Two landmarks combine naturally.** "School ke saamne aur medical store ke paas" is simply two constraints; the solver finds where they overlap.
- **It knows when it is unsure.** The uncertainty radius drives the follow-up question, which is what makes the conversation feel intelligent.
- **It cannot invent a location.** Coordinates only ever come from map data and geometry code.
- **It is testable.** A fixed set of spoken addresses with known true locations gives a measured error in metres (see "How we prove it works").

Known limits, stated honestly:

- **"Left" and "right"** depend on which way the person is travelling. In this version they become rider notes unless the speaker also gave an approach landmark.
- **"Behind"** depends on which way a building faces. We approximate it as the side away from the nearest major road.

## Optional language model, with a strict boundary

If the rule-based parser cannot make sense of a phrase and an `ANTHROPIC_API_KEY` is set, the transcript is sent to a Claude model, which returns the same constraint list as structured output. The model never returns coordinates. Geometry stays in code.

This is a stretch item. The demo flow must work without it.

## Speech in and speech out

| Need | Default (no keys) | Upgrade (key set) | Why |
|------|-------------------|-------------------|-----|
| Speech to text | Browser speech recognition (Chrome, Edge) | Wispr Voice Interface API, called from the server | Judges will not add keys, so the default must work alone. Wispr is built for mixed Hindi-English speech, which is exactly what this input is. |
| Text to speech | Browser speech synthesis | None in this version | Free and instant. Directions are always shown as text too, because not every device has a Kannada or Tamil voice. |
| No microphone at all | "Try a sample" buttons and a text box | — | Browsers block the microphone on a non-HTTPS address other than localhost. A judge opening the app on a remote machine must still see the whole flow. |

Speech to text sits behind one small interface with two implementations (browser, Wispr). The rest of the app only ever sees a transcript, so swapping providers changes nothing downstream.

When the Wispr key is missing, the app shows a small "Wispr key not set, using browser speech recognition" note and carries on. That is the behaviour the hackathon rules ask for.

**Wispr API status:** third-party sources say the API exists (REST and streaming) but access is by approval, and I could not read the official documentation. The adapter's endpoint and request format must be taken from Wispr's developer docs once you have access. Until then the adapter is a stub and the browser path is used.

## Rider directions without translation

Rider directions are not machine-translated. They are generated from the constraint list using sentence templates written per language (English, Hindi, Kannada first).

- **Why:** the content is structured, so templates give correct, predictable sentences with no key and no translation errors.
- **Landmark names** are spoken as they are. A rider knows "Hanuman Mandir" in any language.

## Map data

- **Source:** OpenStreetMap, extracted once by a script into a JSON file committed to the repository. It holds named landmarks (with type and aliases) and the road network for one neighbourhood.
- **Why bundled:** no key, no rate limits, no network dependency at run time, and the same input always gives the same output.
- **Why one neighbourhood:** landmark coverage varies sharply. Measured on 28 Nov 2026 over roughly 2 km × 2 km squares: Indiranagar in Bengaluru has 2,241 named places and 72 places of worship; Vijay Nagar in Indore has 413 and 4. The demo uses the well-mapped area and the deck says so plainly.
- **Category words:** "mandir", "masjid", "petrol pump", "medical store" and similar words map to place types, so "mandir ke paas" works even when the speaker does not name the temple.
- **Map display:** Leaflet with OpenStreetMap tiles. No key needed; attribution is shown.

How this becomes an advantage over time (not built in the prototype): every confirmed address teaches the system a landmark name, an alias, or a correction. Thin map coverage in smaller cities is the reason incumbents struggle there, and a voice product collects exactly the data that fixes it.

## DIGIPIN

- **What:** India Post's open grid code. Ten characters identify a cell of about 4 m × 4 m.
- **How:** a direct port of the official algorithm (Apache 2.0, `INDIAPOST-gov/digipin`): a 4×4 character grid applied over ten levels inside the bounds 2.5–38.5°N, 63.5–99.5°E.
- **Format:** stored as ten continuous characters; displayed grouped 3-4-3 with spaces, per India Post's guidelines. No hyphens.
- **Check:** unit tests use the two examples from the official README (`4T396F42L7` for 13.11179621, 80.20264269, and `4P3JK852C9` decoding to 12.971601, 77.594584).

## Technology choices

| Choice | Why this, for this prototype | What we did not choose, and why |
|--------|------------------------------|---------------------------------|
| One Next.js app (TypeScript) for pages and API routes | One codebase, one container, one port. API routes keep optional keys on the server. The same code deploys to an HTTPS host for the live link, which the microphone needs. | A separate Python backend: two services doubles the ways the app can fail to start for a judge. |
| Rule-based parser with an optional model behind it | Works with no keys, runs in milliseconds, and every decision can be explained and tested. | Model-only parsing: needs a key, so judges would see "key not set" at the main step. |
| Bundled map extract | Deterministic and keyless. | Live map APIs: keys, quotas and network failures during judging. |
| No database | Nothing in the one flow needs storing. The share link carries the DIGIPIN and rider notes in the URL. | A database: another container and another thing to break, for no benefit to the flow. |
| Turf.js for geometry | Distances, nearest road, and side-of-road tests are solved, tested functions. | Hand-written geometry: slow to write and easy to get wrong. |
| Vitest for tests | Fast unit tests for the parser, solver and DIGIPIN, plus the evaluation run. | — |

## Layout of the code

```
app/
  page.tsx                  customer flow: speak, pin, code
  r/[code]/page.tsx         rider view: directions in the rider's language
  api/resolve/route.ts      transcript -> constraints, location, DIGIPIN
  api/transcribe/route.ts   audio -> text through Wispr (needs key)
  api/status/route.ts       which optional services are configured
lib/
  speech/                   one interface, two providers: browser, wispr
  normalize.ts              script and number-word normalisation
  parse.ts                  phrases -> constraints
  gazetteer.ts              landmark lookup: names, aliases, category words
  solve.ts                  constraints -> location + uncertainty radius
  dialogue.ts               chooses the follow-up question, applies corrections
  digipin.ts                encode and decode
  directions.ts             constraints -> rider sentences per language
data/
  area/indiranagar.json     landmarks and roads for the demo area
  eval/addresses.json       spoken addresses with true coordinates
scripts/
  build-area.ts             OpenStreetMap -> data/area
  eval.ts                   prints median error and share within 50 m
```

`lib/` has no dependency on the web framework. It is plain functions, which is what makes it testable and is where the hackathon's "write your own code" requirement is clearly met.

## How we prove it works

A 2018 study by MIT-affiliated researchers found that the landmark written in an Indian address is on average about 400 m from the actual doorstep. That is the baseline.

`data/eval/addresses.json` holds around 30 spoken-style addresses in the demo area, each with the true location picked by hand on the map. `npm run eval` reports:

- median error in metres,
- share of addresses resolved within 50 m,
- how many needed a follow-up question.

Whatever the numbers turn out to be, they go in the deck as measured. The target is a median under 50 m; that is a target, not a result.

## Privacy

- **Audio is never stored.** With the browser provider it goes to the browser vendor's speech service; with Wispr it goes to Wispr. The app keeps only the transcript, in memory.
- **No accounts and no database.** An address exists only in the share link the user chooses to send.
- **Keys stay on the server** and are never sent to the browser.

## How the hackathon rules are met

| Rule | How |
|------|-----|
| Starts from `docker-compose.yml` with one command | One service, built from one Dockerfile |
| App on a declared port | `3000:3000` |
| Main screen works with no secret keys | Browser speech, rule-based parser, bundled map data |
| "Key not set" message where a feature needs one | Shown for Wispr and for the optional model; the flow continues |
| `.env.example`, and starts without `.env` | All variables optional: `WISPR_API_KEY`, `WISPR_API_URL`, `ANTHROPIC_API_KEY` |
| About 300 or more lines of own code | Parser, solver, DIGIPIN, directions and dialogue are all original |
| Public GitHub repository | Includes OpenStreetMap (ODbL) and DIGIPIN (Apache 2.0) attribution |

## Risks

| Risk | What we do about it |
|------|---------------------|
| "Why not just drop a pin on a map?" | The demo shows a case where a pin is not enough: gate, lane and floor details, and a rider who speaks another language. The deck leads its second market with emergency calls, where the caller has no map. |
| Speech recognition mangles landmark names | Phonetic matching against the gazetteer, plus a follow-up question when two places match |
| Judge has no microphone | Sample buttons and a text box run the identical pipeline |
| Wispr API access not granted in time | Browser provider is the default; the Wispr adapter is isolated behind the interface |
| Solver is inaccurate on real descriptions | The evaluation set shows it early; we tune weights against it, and report the real number |
| Kannada or Tamil voice missing on a device | Directions are always shown as text |
