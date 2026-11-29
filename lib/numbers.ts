// Spoken amounts, in both directions.
//
// Hindi has a separate word for every number from 0 to 99, people say
// "gyarah sau ek" (eleven hundred one) for 1,101, and amounts arrive as
// Devanagari words, Latin words, digits, or a mix ("11 सौ 1"). This module
// turns any of those into a number, and a number back into natural Hindi.

import { devNorm, hasDevanagari, latKey, type Token } from "./text";

// [Devanagari spellings, Latin spellings] for 0..99. The first Devanagari
// spelling is the one used when speaking a number back.
const UNITS: [string[], string[]][] = [
  [["शून्य"], ["shunya"]],
  [["एक"], ["ek", "aik"]],
  [["दो"], ["do"]],
  [["तीन"], ["teen", "tin"]],
  [["चार"], ["char"]],
  [["पाँच", "पांच"], ["paanch", "panch"]],
  [["छह", "छः", "छे", "छै"], ["chhah", "chhe", "chah", "cheh"]],
  [["सात"], ["saat"]],
  [["आठ"], ["aath"]],
  [["नौ"], ["nau"]],
  [["दस"], ["das", "dus"]],
  [["ग्यारह"], ["gyarah", "gyara", "giyarah"]],
  [["बारह"], ["barah"]],
  [["तेरह"], ["terah"]],
  [["चौदह"], ["chaudah", "chodah"]],
  [["पंद्रह", "पन्द्रह", "पंदरह"], ["pandrah", "pandra", "pundrah", "pandhrah"]],
  [["सोलह"], ["solah"]],
  [["सत्रह", "सतरह"], ["satrah", "sattrah"]],
  [["अठारह", "अट्ठारह"], ["atharah", "athara", "attharah"]],
  [["उन्नीस"], ["unnis", "unees"]],
  [["बीस"], ["bees", "bis"]],
  [["इक्कीस"], ["ikkis", "ekkis", "ikees"]],
  [["बाईस", "बाइस"], ["bais", "baees"]],
  [["तेईस", "तेइस"], ["teis", "teyis", "tayis"]],
  [["चौबीस"], ["chaubis", "chobis"]],
  [["पच्चीस"], ["pachis", "pachchis", "pacchis", "pachhis"]],
  [["छब्बीस"], ["chhabbis", "chabbis"]],
  [["सत्ताईस", "सत्ताइस"], ["sattais", "sataees", "sattayis"]],
  [["अट्ठाईस", "अट्ठाइस", "अठाईस"], ["atthais", "athais", "athaees"]],
  [["उनतीस", "उन्तीस"], ["untis", "unatis"]],
  [["तीस"], ["tees", "tis"]],
  [["इकतीस", "इकत्तीस"], ["ikatis", "iktis", "ikattis"]],
  [["बत्तीस"], ["battis"]],
  [["तैंतीस", "तेंतीस"], ["taintis", "tentis"]],
  [["चौंतीस"], ["chauntis", "chontis", "chautis"]],
  [["पैंतीस"], ["paintis", "pentis"]],
  [["छत्तीस"], ["chhattis", "chattis"]],
  [["सैंतीस"], ["saintis", "sentis"]],
  [["अड़तीस"], ["adtis", "adatis", "artis"]],
  [["उनतालीस", "उनचालीस"], ["untalis", "unchalis"]],
  [["चालीस"], ["chalis"]],
  [["इकतालीस"], ["iktalis", "ikatalis"]],
  [["बयालीस"], ["bayalis", "byalis"]],
  [["तैंतालीस"], ["taintalis", "tentalis"]],
  [["चौवालीस", "चवालीस"], ["chauvalis", "chavalis"]],
  [["पैंतालीस"], ["paintalis", "pentalis"]],
  [["छियालीस"], ["chhiyalis", "chiyalis"]],
  [["सैंतालीस"], ["saintalis", "sentalis"]],
  [["अड़तालीस"], ["adtalis", "adatalis", "artalis"]],
  [["उनचास"], ["unchas", "unanchas"]],
  [["पचास"], ["pachas"]],
  [["इक्यावन"], ["ikyavan", "ikkyavan", "ekyavan", "ikavan", "ikyawan"]],
  [["बावन"], ["bavan"]],
  [["तिरपन"], ["tirpan", "tirepan", "tirapan"]],
  [["चौवन"], ["chauvan", "chovan"]],
  [["पचपन"], ["pachpan", "pachapan"]],
  [["छप्पन"], ["chhappan", "chappan"]],
  [["सत्तावन"], ["sattavan", "satavan"]],
  [["अट्ठावन", "अठावन"], ["atthavan", "athavan"]],
  [["उनसठ"], ["unsath", "unasath"]],
  [["साठ"], ["saath", "sath"]],
  [["इकसठ"], ["iksath", "ikasath"]],
  [["बासठ"], ["basath"]],
  [["तिरसठ"], ["tirsath", "tirasath"]],
  [["चौंसठ"], ["chaunsath", "chausath", "chonsath"]],
  [["पैंसठ"], ["painsath", "pensath"]],
  [["छियासठ"], ["chhiyasath", "chiyasath"]],
  [["सड़सठ"], ["sadsath", "sarsath", "sadasath"]],
  [["अड़सठ"], ["adsath", "arsath", "adasath"]],
  [["उनहत्तर"], ["unhattar", "unahattar"]],
  [["सत्तर"], ["sattar"]],
  [["इकहत्तर"], ["ikhattar", "ikahattar"]],
  [["बहत्तर"], ["bahattar"]],
  [["तिहत्तर"], ["tihattar"]],
  [["चौहत्तर"], ["chauhattar"]],
  [["पचहत्तर"], ["pachhattar", "pachahattar", "pichhattar"]],
  [["छिहत्तर"], ["chhihattar", "chihattar"]],
  [["सतहत्तर"], ["sathattar", "satahattar"]],
  [["अठहत्तर"], ["athhattar", "athahattar"]],
  [["उनासी", "उन्यासी"], ["unasi", "unyasi"]],
  [["अस्सी"], ["assi"]],
  [["इक्यासी"], ["ikyasi", "ikkyasi"]],
  [["बयासी"], ["bayasi", "byasi"]],
  [["तिरासी"], ["tirasi"]],
  [["चौरासी"], ["chaurasi", "chorasi"]],
  [["पचासी"], ["pachasi", "pichasi"]],
  [["छियासी"], ["chhiyasi", "chiyasi"]],
  [["सत्तासी"], ["sattasi"]],
  [["अट्ठासी", "अठासी"], ["atthasi", "athasi"]],
  [["नवासी"], ["navasi"]],
  [["नब्बे"], ["nabbe", "nabbey"]],
  [["इक्यानवे", "इक्यानबे"], ["ikyanve", "ikyanbe", "ikyanave"]],
  [["बानवे", "बानबे"], ["banve", "banbe", "banave"]],
  [["तिरानवे", "तिरानबे"], ["tiranve", "tiranbe"]],
  [["चौरानवे", "चौरानबे"], ["chauranve", "chauranbe"]],
  [["पंचानवे", "पंचानबे", "पचानवे"], ["panchanve", "pachanve", "panchanbe"]],
  [["छियानवे", "छियानबे"], ["chhiyanve", "chiyanve", "chhiyanbe"]],
  [["सत्तानवे", "सत्तानबे"], ["sattanve", "satanve", "sattanbe"]],
  [["अट्ठानवे", "अट्ठानबे", "अठानवे"], ["atthanve", "athanve", "atthanbe"]],
  [["निन्यानवे", "निन्यानबे"], ["ninyanve", "ninyanbe", "ninanve"]],
];

const ENGLISH_UNITS: [string, number][] = [
  ["zero", 0], ["one", 1], ["two", 2], ["three", 3], ["four", 4], ["five", 5],
  ["six", 6], ["seven", 7], ["eight", 8], ["nine", 9], ["ten", 10],
  ["eleven", 11], ["twelve", 12], ["thirteen", 13], ["fourteen", 14],
  ["fifteen", 15], ["sixteen", 16], ["seventeen", 17], ["eighteen", 18],
  ["nineteen", 19], ["twenty", 20], ["thirty", 30], ["forty", 40],
  ["fourty", 40], ["fifty", 50], ["sixty", 60], ["seventy", 70],
  ["eighty", 80], ["ninety", 90],
];

type NumWord =
  | { kind: "unit"; value: number; english?: boolean }
  | { kind: "mult"; value: number }
  /** A complete fractional quantity: dedh (1.5), dhai (2.5). */
  | { kind: "frac"; value: number }
  /** Modifies the number that follows: sadhe (+0.5), sava (+0.25), paune (-0.25). */
  | { kind: "mod"; value: number };

const WORDS = new Map<string, NumWord>();

function add(forms: string[], word: NumWord) {
  for (const f of forms) {
    const key = hasDevanagari(f) ? devNorm(f) : latKey(f);
    if (!WORDS.has(key)) WORDS.set(key, word);
  }
}

UNITS.forEach(([dev, lat], value) => add([...dev, ...lat], { kind: "unit", value }));
ENGLISH_UNITS.forEach(([w, value]) => add([w], { kind: "unit", value, english: true }));
add(["सौ", "sau", "sou", "hundred"], { kind: "mult", value: 100 });
add(["हज़ार", "hazar", "hazaar", "hajar", "thousand"], { kind: "mult", value: 1000 });
add(["लाख", "lakh", "lac", "lacs", "lakhs"], { kind: "mult", value: 100000 });
add(["करोड़", "crore", "karod", "karor"], { kind: "mult", value: 10000000 });
add(["डेढ़", "dedh", "derh"], { kind: "frac", value: 1.5 });
add(["ढाई", "अढ़ाई", "dhai", "adhai"], { kind: "frac", value: 2.5 });
add(["साढ़े", "sadhe", "sade", "sarhe"], { kind: "mod", value: 0.5 });
add(["सवा", "sava"], { kind: "mod", value: 0.25 });
add(["पौने", "paune", "pone"], { kind: "mod", value: -0.25 });

const AND = new Set(["and", "aur", devNorm("और")]);

function classify(tok: Token): NumWord | null {
  if (/^\d+$/.test(tok.norm)) return { kind: "unit", value: Number(tok.norm) };
  return WORDS.get(tok.norm) ?? null;
}

export function isNumberToken(tok: Token): boolean {
  return classify(tok) !== null;
}

export type NumberSpan = {
  /** Index of the first token of the number. */
  start: number;
  /** Index one past the last token. */
  end: number;
  value: number;
};

/**
 * Read one number starting at token i. Returns null if no number starts there.
 *
 *   gyarah sau ek         -> 1101      ek hazaar ek sau ek -> 1101
 *   dhai hazaar           -> 2500      sadhe teen hazaar   -> 3500
 *   sava lakh             -> 125000    twenty one hundred  -> 2100
 *   11 सौ 1               -> 1101
 */
export function readNumber(tokens: Token[], i: number): NumberSpan | null {
  let total = 0;
  let current: number | null = null;
  let mod = 0;
  let last: "unit" | "mult" | "mod" | null = null;
  let lastUnit: NumWord | null = null;
  let j = i;

  for (; j < tokens.length; j++) {
    let word = classify(tokens[j]);

    // "five hundred and one": "and" belongs to the number only when a number follows.
    if (!word && last !== null && AND.has(tokens[j].norm) && tokens[j].norm === "and") {
      const after = tokens[j + 1] ? classify(tokens[j + 1]) : null;
      if (after && after.kind === "unit") continue;
    }
    if (!word) break;

    if (word.kind === "frac") word = { kind: "unit", value: word.value };

    if (word.kind === "mod") {
      if (last === "unit" || last === "mod") break;
      mod = word.value;
      last = "mod";
      continue;
    }

    if (word.kind === "unit") {
      let v = word.value;
      if (mod) {
        v += mod;
        mod = 0;
      }
      if (last === "unit") {
        // English tens and ones combine ("twenty one"); Hindi never does.
        const prev = lastUnit as Extract<NumWord, { kind: "unit" }>;
        const combines =
          prev.english && word.english && prev.value >= 20 && prev.value % 10 === 0 && word.value < 10;
        if (!combines) break;
        current = (current ?? 0) + v;
      } else {
        current = (current ?? 0) + v;
      }
      last = "unit";
      lastUnit = word;
      continue;
    }

    // multiplier
    const base: number = current ?? (mod ? 1 + mod : 1);
    mod = 0;
    if (word.value === 100) {
      current = base * 100;
    } else {
      total += base * word.value;
      current = null;
    }
    last = "mult";
    lastUnit = null;
  }

  // A dangling "sadhe" or "paune" with nothing after it is not a number.
  if (last === "mod") j -= 1;
  if (j === i) return null;
  const value = Math.round(total + (current ?? 0));
  return { start: i, end: j, value };
}

/** Find every number in the utterance. */
export function findNumbers(tokens: Token[], skip: (i: number) => boolean = () => false): NumberSpan[] {
  const spans: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (skip(i)) {
      i++;
      continue;
    }
    const span = readNumber(tokens, i);
    if (span) {
      // Never let a number run across a token the caller asked us to skip.
      let end = span.end;
      for (let k = span.start + 1; k < span.end; k++) {
        if (skip(k)) {
          end = k;
          break;
        }
      }
      if (end !== span.end) {
        const shorter = readNumber(tokens.slice(0, end), i);
        if (shorter) spans.push(shorter);
        i = end;
        continue;
      }
      spans.push(span);
      i = span.end;
    } else {
      i++;
    }
  }
  return spans;
}

const HINDI = UNITS.map(([dev]) => dev[0]);

/**
 * A number the way it is said aloud at a wedding desk:
 *   1101 -> ग्यारह सौ एक      2100 -> इक्कीस सौ
 *   5001 -> पाँच हज़ार एक      125000 -> एक लाख पच्चीस हज़ार
 */
export function toHindiWords(n: number): string {
  n = Math.round(Math.abs(n));
  if (n < 100) return HINDI[n];

  // "Eleven hundred" style, used in everyday speech for 1,100 to 9,999
  // whenever the hundreds do not land on a round thousand.
  const hundreds = Math.floor(n / 100);
  if (n >= 1100 && n <= 9999 && hundreds % 10 !== 0) {
    const rest = n % 100;
    return `${HINDI[hundreds]} सौ${rest ? " " + HINDI[rest] : ""}`;
  }

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;
  if (crore) parts.push(`${toHindiWords(crore)} करोड़`);
  if (lakh) parts.push(`${HINDI[lakh]} लाख`);
  if (thousand) parts.push(`${HINDI[thousand]} हज़ार`);
  if (hundred) parts.push(`${HINDI[hundred]} सौ`);
  if (rest) parts.push(HINDI[rest]);
  return parts.join(" ");
}

/** ₹1,25,000 style, the grouping used in India. */
export function formatRupees(n: number): string {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
