// Script handling for mixed Hindi-English speech.
//
// Speech recognition returns Hindi in Devanagari ("ग्यारह सौ एक"), typed text
// usually arrives in Latin ("gyarah sau ek"), and real speech mixes both. This
// module gives every token one normalised form per script so the rest of the
// parser never has to care which script it was written in.

const DEVANAGARI = /[ऀ-ॿ]/;

export function hasDevanagari(s: string): boolean {
  return DEVANAGARI.test(s);
}

const DEV_DIGITS = "०१२३४५६७८९";

/** Devanagari digits to ASCII digits. */
export function asciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}

/**
 * Normalise a Devanagari word: drop the nukta (हज़ार = हजार), treat
 * chandrabindu as anusvara (पाँच = पांच), remove zero-width joiners.
 */
export function devNorm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[‌‍]/g, "")
    .replace(/़/g, "")
    .replace(/ँ/g, "ं");
}

/**
 * Normalise a Latin-script Hindi word so common spelling variants collapse:
 * gyaarah = gyarah, bees = bis, hazaar = hajar, ikkis = ikis.
 */
export function latKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ph/g, "f")
    .replace(/([a-z])\1+/g, "$1");
}

/** The normalised form of a token, whichever script it is in. */
export function normToken(raw: string): string {
  return hasDevanagari(raw) ? devNorm(raw) : latKey(raw);
}

// ---------------------------------------------------------------------------
// Devanagari -> Latin, used only to build sound keys for names and places.

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l",
};

const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e",
};

const MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};

const VIRAMA = "्";
const ANUSVARA = "ं";
const VISARGA = "ः";
const LABIALS = "पफबभम";

/** Rough transliteration. Vowel accuracy does not matter: sound keys drop vowels. */
export function devanagariToLatin(word: string): string {
  const s = devNorm(word).replace(/ज्ञ/g, "ग्य");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1];
    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      const followedByVowelSign = next !== undefined && (MATRAS[next] !== undefined || next === VIRAMA);
      const atEnd = next === undefined || !DEVANAGARI.test(next);
      if (!followedByVowelSign && !atEnd) out += "a";
    } else if (VOWELS[ch]) {
      out += VOWELS[ch];
    } else if (MATRAS[ch]) {
      out += MATRAS[ch];
    } else if (ch === ANUSVARA) {
      out += next !== undefined && LABIALS.includes(next) ? "m" : "n";
    } else if (ch === VISARGA) {
      out += "h";
    } else if (ch === VIRAMA) {
      // suppresses the inherent vowel; nothing to emit
    } else if (!DEVANAGARI.test(ch)) {
      out += ch;
    }
  }
  return out;
}

/**
 * A consonant skeleton that is the same for one name in either script and
 * across common spellings:
 *   Sharma / शर्मा -> srm      Verma / Varma / वर्मा -> vrm
 *   Srivastava / Shrivastav / श्रीवास्तव -> srvstv
 *   Agarwal / Aggarwal / अग्रवाल -> agrvl      Singh / सिंह -> snh
 */
export function soundKey(word: string): string {
  let s = hasDevanagari(word) ? devanagariToLatin(word) : word;
  s = s.toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return "";
  s = s
    .replace(/ngh/g, "nh")
    .replace(/ck/g, "k")
    .replace(/chh/g, "c")
    .replace(/ch/g, "c")
    .replace(/sh/g, "s")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/bh/g, "b")
    .replace(/ph/g, "f")
    .replace(/jh/g, "j")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks");
  const startsWithVowel = /^[aeiou]/.test(s);
  const leadingY = s[0] === "y";
  s = s.replace(/[aeiouy]/g, "");
  if (leadingY) s = "y" + s;
  if (startsWithVowel) s = "a" + s;
  return s.replace(/(.)\1+/g, "$1");
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Two sound keys are the same name if identical, or one edit apart when long enough to be safe. */
export function keysMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest < 4) return false;
  return editDistance(a, b) <= (longest >= 7 ? 2 : 1);
}

export type Token = {
  /** The word as it was heard or typed. */
  raw: string;
  /** Normalised form used for all dictionary lookups. */
  norm: string;
};

/** Split an utterance into tokens, tidying digits, currency signs and punctuation. */
export function tokenize(text: string): Token[] {
  const cleaned = asciiDigits(text)
    .replace(/₹\s*/g, " rupaye ")
    .replace(/\brs\.?\s*(?=\d)/gi, " rupaye ")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/(\d+)\s*k\b/gi, (_, n) => String(Number(n) * 1000))
    .replace(/(\d)\/-/g, "$1")
    .replace(/[.,;:!?|।"“”‘’()\[\]{}—–]/g, " ")
    .replace(/(\d)(?=[^\d\s])/g, "$1 ")
    .replace(/([^\d\s])(?=\d)/g, "$1 ");
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, norm: normToken(raw) }))
    .filter((t) => t.norm.length > 0);
}

/** Title-case a Latin word; leave Devanagari untouched. */
export function titleCase(word: string): string {
  if (hasDevanagari(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}
