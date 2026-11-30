# Lifafa — the shagun register you speak to

At an Indian wedding, a relative sits at the gift desk with a diary, writing down every envelope: who gave it, from where, how much. A year later the family needs one answer before the next wedding: **"what did they give us?"** The diary is slow at the desk and hard to search later.

Lifafa replaces the diary with voice. The person at the desk just says it, in Hindi, English or both:

> "शर्मा जी कानपुर वाले ग्यारह सौ एक"

and Lifafa writes the entry, recognises the family from earlier weddings, and says back: *"लिख लिया। शर्मा जी कानपुर वाले, ग्यारह सौ एक। पिछली बार इक्कीस सौ।"*

A year later, the register answers by voice too: *"Kanpur wale kaun aaye?"*, *"5000 se zyada kisne diya?"*, *"Rohit ki shaadi mein kisne kitna diya?"*

Built for the Scaler × Wispr "India Runs on Voice" hackathon, Round 2.

**Try it live:** https://lifafa-sable.vercel.app · **Demo video (2:46):** https://youtu.be/MKmcuCzG_ME

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No keys and no `.env` file are needed.

Without Docker: `npm install`, then `npm run dev`.

**Microphone:** browsers allow the mic only on `https://` or `http://localhost`, and speech recognition needs Chrome or Edge (Safari on iPhone). Opening the app on a phone at `http://<laptop-IP>:3000` blocks the mic, and the app says so ("Mic ke liye https chahiye"). For a phone, use an https deployment of the app. Without the mic, use the **demo bar** at the bottom of the voice card ("Chalao" runs the next of 13 scripted sentences) or type a sentence: both run exactly the same pipeline as speech. On a laptop you can also press **Space** to start and stop listening.

**हिंदी / English:** switches the whole desk: the labels, the replies on screen and spoken aloud, and the language the recogniser listens for. The choice is remembered.

**Voice search:** ask the main mic a question about the whole register (see the table below), or use the search box at the top of the register: type or tap its mic and say a name, a place, an amount or "UPI". Results cover every wedding in the register, with the total, and the answer is spoken.

**Weddings:** each wedding has its own register. Tap the wedding's name (in the header, or on the envelope on a phone) to start a new wedding or reopen an earlier one. "Last time" and search look across all of them.

**Editing:** tap any row in the register, or **Badlein / Edit** on the slip, to change the name, place, amount, method or item, or to delete the entry. A new place moves the entry to the matching family (for example from the Kanpur Sharmas to the Lucknow Sharmas); a spelling fix keeps the family and its history.

## What you can say

| Say | What happens |
|-----|--------------|
| `Sharma ji Kanpur wale gyarah sau ek` | Entry: Sharma, Kanpur, ₹1,101 cash, matched to the family's past gifts |
| `शर्मा जी 2100` | Two Sharma families are on record, so it asks "Kanpur wale ya Lucknow wale?" |
| `Lucknow wale` / `pehle wale` / `naye wale` | Answers that question |
| `Verma ji Aliganj wale` → `ikkis sau` | Asks for the missing amount, takes the short answer |
| `Verma ji 2100 online` | UPI entry |
| `Gupta ji ne ek saree di` | A gift that is not money |
| `Sharma ji 1100, Verma ji 2100 aur Das ji 501` | Three entries in one breath |
| `Pandey ji 1100… nahi nahi, 2100` | Correction in the same breath: writes ₹2,100 |
| `nahi, 2100` / `nahi, Lucknow wale` | Corrects the last entry |
| `pichhli entry hatao` | Removes the last entry |
| `Bade mama ne kya diya tha?` | Reads out what they gave at earlier weddings |
| `Kanpur wale kaun aaye?` | Search: every Kanpur family, at every wedding, with the total |
| `2100 kisne diye?` / `5000 se zyada kisne diya?` / `1000 se kam` | Search by amount: exact, more than, less than |
| `UPI wale dikhao` / `saamaan kisne diya?` / `chandi kisne di?` | Search by payment method or gift item |
| `Rohit ki shaadi mein kisne kitna diya?` | Search one wedding |
| `kul kitna hua` | Today's totals: cash, UPI, entries |
| `cash gina 45000` | End-of-night check: compares counted cash with the register and says if it is short |

Amounts work as Hindi words (`gyarah sau ek`, `dhai hazaar`, `sava lakh`), English words, digits, or a mix (`11 सौ 1`).

The app starts with a sample register from two earlier family weddings, so lookups have something to find. "Demo reset" restores it.

## Speech: browser by default, Sarvam when configured

| | Without a key | With `SARVAM_API_KEY` |
|---|---|---|
| Speech to text | Browser speech recognition (Chrome, Edge, Safari) | Sarvam Saaras v4, called from our server |
| Name hints | None | Register names and places as `keyterms` (up to 50) |
| Understanding | On the device, rule-based, no key | Same |
| Spoken replies | Browser speech synthesis, Hindi or English voice | Sarvam Bulbul voice, Hindi or Indian English (browser voice if it fails) |

Many phones and PCs have no Hindi voice installed, so with a key the replies are also spoken by Sarvam's Bulbul voice (`app/api/speak`). With Sarvam, the register's own family names and places are sent as keyterms, so a name the desk has heard before is recognised and spelled the same way next time. A switch above the mic picks Sarvam or browser speech; if Sarvam fails, the desk falls back to browser speech.

Without a key the app shows "Sarvam key not set" and works normally with browser speech. To enable Sarvam, copy `.env.example` to `.env` and set `SARVAM_API_KEY` (sign up at sarvam.ai; new accounts get free credit, and speech-to-text is billed per second). Sarvam takes up to 30 seconds per clip, plenty for one or two entries.

## How it works

```
mic ─► speech to text ─► parse ─► match family ─► register ─► reply (shown + spoken)
       browser / Sarvam   rules     sound keys      browser
                                    across scripts  storage
```

- **Parsing without a language model** ([lib/parse.ts](lib/parse.ts)). Each word is a known desk word (`wale`, `ji`, `diye`, `mama`, `online`…), part of a number, or a name/place. Simple grammar decides the rest: a word before `ji` is a name, a word before `wale` is a place. It runs offline in milliseconds and writes down exactly what was said. It cannot invent a name or round an amount.
- **Hindi numbers** ([lib/numbers.ts](lib/numbers.ts)). Hindi has a separate word for every number up to 99, in two scripts, plus `dedh`, `dhai`, `sava`, `sadhe`, `paune`. Replies say amounts the way people do: 1,101 is "ग्यारह सौ एक", not "one thousand one hundred one".
- **Recognising a family again** ([lib/ledger.ts](lib/ledger.ts), [lib/text.ts](lib/text.ts)). Names are reduced to a sound key that is the same in Devanagari and Latin script and across common spellings (शर्मा = Sharma, Agarwal = Aggarwal). Place and relation keep apart families who share a surname. When two families still fit, the desk is asked, never guessed.
- **The conversation** ([lib/desk.ts](lib/desk.ts)). One short question when something is missing or ambiguous; the answer can be just "1100" or "Kanpur wale".
- **Voice search** ([lib/parse.ts](lib/parse.ts), [lib/ledger.ts](lib/ledger.ts)). A question word (`kaun`, `kisne`), a search word (`dikhao`, `khojo`) or a comparison (`5000 se zyada`) turns a sentence into filters: family, place, amount, payment method, item, wedding. "Sharma ji ne kya diya tha?" stays a lookup of one family.

More detail and the reasons behind each choice: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Design

"Shagun card": the night's total sits in a rani-pink envelope block, the colour of the shagun envelope, beside a quiet rose-grey page so money reads calm. Mehendi green marks a written entry and marigold a question waiting, both only as small signals. Every spoken sentence is shown with each phrase tagged by the field it filled (Naam, Jagah, Rakam), then as a four-field slip; when two families match, the missing field is an empty box and the choices are large buttons. One typeface, Anek Devanagari, covers Hindi and English with tabular figures, and is bundled with the app. Phone, tablet and laptop each have their own layout; on a phone the mic is a full-width button at the bottom. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#design).

## Tests

```bash
npm test
```

38 tests cover Hindi, English and mixed amounts, name and place extraction in both scripts, family matching, corrections, multi-entry sentences, voice search, separate weddings, complete desk conversations, and the speech route with no keys and with Sarvam (network mocked).

## Layout

```
app/page.tsx                 the desk screen
app/api/transcribe/route.ts  Sarvam speech-to-text proxy (keeps the key on the server)
app/api/speak/route.ts       Sarvam voice for spoken replies
components/Desk.tsx          mic, transcript, reply, register
lib/text.ts                  script normalisation and sound keys
lib/numbers.ts               spoken amounts, both directions
lib/lexicon.ts               desk vocabulary in both scripts
lib/parse.ts                 sentence -> intent
lib/ledger.ts                register and family matching
lib/desk.ts                  conversation state and replies
lib/speech/                  browser recognition, recording for Sarvam, speech output
tests/                       parser and conversation tests
```

## Privacy

The register is stored only in this browser (localStorage). There are no accounts and no database. Audio is not stored: with browser recognition it goes to the browser's speech service; with Sarvam it goes to Sarvam.

## Limits, honestly

- Browser speech recognition needs Chrome, Edge or Safari and an internet connection; the browser sends the audio to its maker's speech service (Google, Microsoft or Apple).
- The parser knows the common words of a gift desk; unusual phrasing can be missed. It then says it did not understand and shows an example, rather than guessing.
- One device, one register. Sharing between family members is the next step.

Built with Wispr Flow for dictating code, prompts and docs.
