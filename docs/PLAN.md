# Yahin — build plan

Written on 28 Nov 2026. See [ARCHITECTURE.md](ARCHITECTURE.md) for the design and the reasons behind it.

## Deadline

Your dashboard says submission closes 30 Nov, 11:59 pm. The public hackathon page and the press release say Round 2 ends 29 Nov. **Confirm the real deadline on the hackathon Discord before anything else.** The plan below is ordered so that a working, submittable app exists early and everything after that is improvement.

## Decisions needed from you

| Decision | Default if you say nothing | Why it matters |
|----------|---------------------------|----------------|
| Demo neighbourhood | Indiranagar, Bengaluru | It must be well mapped, and ideally a place someone on the team knows on the ground so the test addresses are real |
| Wispr API access | Not available; browser speech is used | The API is approval-gated. If the hackathon gave you a key or you can request one, do it now |
| Theme | Public infrastructure and civic services | DIGIPIN is public address infrastructure; emergency calls are the second market |
| Name | Yahin | Appears in the deck, video and README |
| Rider languages | English, Hindi, Kannada | Each extra language is a template file plus a check by a native speaker |

## Definition of done

A judge runs `docker compose up`, opens port 3000 with no keys set, and can:

1. Press the microphone (or a sample button) and describe an address in Hindi-English.
2. See the transcript, then a pin with an uncertainty circle on the map.
3. Hear and answer one follow-up question when the description is ambiguous.
4. See the DIGIPIN and a share link.
5. Open the share link as the rider, pick Kannada, and see and hear the directions.

## Build order

Each stage ends with something that runs. Hours are effort estimates, not clock times.

| # | Stage | What gets built | Done when | Hours |
|---|-------|-----------------|-----------|-------|
| 0 | Skeleton | Next.js app, Dockerfile, `docker-compose.yml`, `.env.example`, public GitHub repo | `docker compose up` shows a page on port 3000 from a fresh clone | 1–2 |
| 1 | Data and DIGIPIN | Script that extracts landmarks and roads for the demo area; gazetteer with aliases and category words; DIGIPIN encode and decode | DIGIPIN tests pass against the official examples; a landmark search for "hanuman mandir" returns the right place | 3 |
| 2 | Parser and solver | Normaliser, constraint parser, solver, and the evaluation set of about 30 addresses | `npm run eval` prints a median error. This is the first real number | 5–6 |
| 3 | Customer screen | Microphone, live transcript, map with pin and uncertainty circle, spoken follow-up question, DIGIPIN card, sample buttons, text fallback | The flow in "Definition of done" steps 1–4 works in Chrome with no keys | 4 |
| 4 | Rider screen | Share link, directions from templates in three languages, text to speech | Step 5 works | 3 |
| 5 | Wispr | Server route and provider for the Wispr API, status notes for missing keys | With a key, transcription goes through Wispr; without one, the note shows and the flow continues | 2 |
| 6 | Hardening | Fresh-clone test on a second machine, README, attribution, error states | Someone who has never seen the project starts it from GitHub in one command | 3 |
| 7 | Submission | Deck as a text-heavy PDF, three-minute video, optional live link | All three required items are ready to upload | 4 |

Total: about 25–27 hours of work.

**Submittable checkpoint:** after stage 4 the app is complete enough to submit. Stages 5–7 make it better and get it submitted.

## What to cut, in this order, if time runs short

1. The optional language-model fallback for the parser (already a stretch item; not in the table above).
2. Voice corrections after the pin is shown ("thoda aage").
3. The third rider language.
4. The Wispr provider, **only** if API access never arrives. Keep the "key not set" note either way.

Never cut: sample buttons, the text fallback, the evaluation run, or the fresh-clone test.

## The evaluation set

This is the evidence that separates the project from a demo that works once.

- Write about 30 addresses the way people actually say them, mixing one-landmark, two-landmark and lane-count descriptions. Ask two or three people who know the area to speak a few; do not write them all yourself.
- Pick each true location by hand on the map.
- Keep 10 of them aside and never tune against them. Report the number from those 10.
- Compare against the 400 m average landmark-to-doorstep distance from the 2018 addressing study.

## Deck outline

Judges read the words, not the pictures, so each section is written as plain text.

1. **Problem and solution.** Indian addresses are spoken, not written. Failed deliveries and slow ambulances are the cost. Yahin turns the spoken description into a precise, shareable location.
2. **Who it is for.** Shoppers who cannot or do not pin a map; riders who do not share the customer's language; later, emergency callers. Use the shipment and failed-delivery figures from the research, each with its source.
3. **What it depends on.** Browser speech recognition, the Wispr API, OpenStreetMap data, DIGIPIN. For each: what happens if it becomes costly or stops working. The core parser and solver run with no outside service, which is the answer to most of this section.
4. **Launch plan.** First users through sellers and courier aggregators who pay per failed delivery avoided; then ambulance operators. Include the measured accuracy number.

## Video outline (3 minutes)

| Time | Shot |
|------|------|
| 0:00–0:20 | The problem in one line, with one number |
| 0:20–1:30 | Customer speaks an address; pin appears; one follow-up question; DIGIPIN shown |
| 1:30–2:10 | Rider opens the link and hears directions in Kannada |
| 2:10–2:35 | App started with no keys; the "key not set" note; a sample button |
| 2:35–3:00 | The measured accuracy number and who pays |

Record the product working first. Add narration afterwards.

## Using Wispr Flow while building

The hackathon expects teams to use Wispr Flow to develop and document their work by speaking. Dictate prompts, commit messages and the README with it, and say so in the README and the video. This is separate from calling the Wispr API inside the product.
