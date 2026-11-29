// The small vocabulary a wedding gift desk actually uses, in both scripts.
//
// Every word maps to one "concept". The parser works on concepts, so
// "वाले", "wale" and "waale" are the same thing to it.

import { devNorm, hasDevanagari, latKey, type Token } from "./text";

const CONCEPTS = new Map<string, string>();

function L(concept: string, ...forms: string[]) {
  for (const f of forms) {
    const key = hasDevanagari(f) ? devNorm(f) : latKey(f);
    if (key && !CONCEPTS.has(key)) CONCEPTS.set(key, concept);
  }
}

// --- Grammar glue ----------------------------------------------------------
L("wale", "wale", "wala", "wali", "walon", "vaale", "वाले", "वाला", "वाली", "वालों", "वालो");
L("ji", "ji", "jee", "जी");
L("hon", "shri", "shree", "shriman", "shrimati", "sri", "smt", "mr", "mrs", "miss", "ms", "dr", "doctor",
  "sahab", "saheb", "sahib", "saab", "श्री", "श्रीमान", "श्रीमती", "साहब", "साहेब", "साब", "डॉक्टर", "डॉ");
L("taraf", "taraf", "tarf", "तरफ", "ओर");
L("ki", "ki", "की");
L("ka", "ka", "का");
L("ke", "ke", "के");
L("se", "se", "से");
L("ne", "ne", "ने");
L("ko", "ko", "को");
L("mein", "mein", "me", "mai", "main", "में", "मे");
L("aur", "aur", "and", "और", "एंड");
L("saath", "साथ");
L("glue", "hai", "hain", "tha", "the", "thi", "par", "pe", "bhi", "hi", "to", "toh", "yahan", "yaha", "wahan",
  "ghar", "है", "हैं", "था", "थे", "थी", "पर", "पे", "भी", "ही", "तो", "यहाँ", "यहां", "वहाँ", "वहां", "घर",
  "unka", "unki", "unke", "inka", "inki", "inke", "उनका", "उनकी", "उनके", "इनका", "इनकी", "इनके",
  "hamare", "humne", "maine", "हमारे", "हमने", "मैंने", "is", "this", "that", "for", "from", "of", "by",
  "at", "in", "a", "an", "it", "what", "how", "much", "many", "did", "does", "was", "were", "are", "to",
  "us", "we", "they", "should", "please", "baar", "bar", "बार", "time", "kal", "कल", "abhi",
  "अभी", "saal", "साल", "pichhle", "pichle", "पिछले", "yahaan", "baad", "बाद", "all", "every", "everyone",
  "sare", "saare", "सारे", "sabhi", "सभी", "than");
L("today", "aaj", "today", "आज");

// --- Entry words -----------------------------------------------------------
L("gave", "diya", "diye", "dia", "die", "di", "gave", "given", "give", "gifted", "दिया", "दिये", "दिए", "दी");
L("rupee", "rupaye", "rupay", "rupaya", "rupaiye", "rupiya", "rupee", "rupees", "rs", "inr", "paise", "paisa",
  "रुपये", "रुपए", "रुपया", "रुपय", "रुपैया", "रूपये", "रूपए", "पैसे", "पैसा");
L("write", "likho", "likh", "likhiye", "likhna", "likhlo", "likhdo", "darj", "note", "karo", "kar", "kariye",
  "kijiye", "add", "jodo", "record", "लिखो", "लिख", "लिखिए", "लिखना", "दर्ज", "नोट", "करो", "कर",
  "करिए", "कीजिए", "जोड़ो", "ऐड", "रिकॉर्ड");
L("aux", "lo", "lijiye", "dijiye", "लो", "लीजिए", "दीजिए");
L("filler", "arey", "are", "accha", "acha", "bhai", "zara", "ab", "ye", "yeh", "wo", "woh", "um", "uh", "hmm",
  "okay", "ok", "aaya", "aaye", "aayi", "aya", "aye", "mila", "mile", "mili", "laye", "laya", "bheja", "bheje",
  "rakha", "rakho", "sirf", "bas", "shagun", "sagun", "neg", "nyota", "vyavahar", "gift", "tohfa",
  "अरे", "अच्छा", "भाई", "ज़रा", "अब", "ये", "यह", "वो", "वह", "आया", "आए", "आये", "आई", "मिला", "मिले",
  "मिली", "लाए", "लाये", "लाया", "भेजा", "भेजे", "रखा", "रखो", "सिर्फ", "बस", "शगुन", "नेग", "न्योता",
  "व्यवहार", "गिफ्ट", "तोहफा", "parivar", "family", "परिवार", "फैमिली");

// --- Conversation ----------------------------------------------------------
L("no", "nahi", "nahin", "nai", "na", "no", "galat", "sorry", "matlab", "wrong", "नहीं", "नही", "ना", "गलत",
  "सॉरी", "मतलब");
L("yes", "haan", "han", "ha", "yes", "sahi", "theek", "thik", "bilkul", "correct", "right", "हाँ", "हां", "हा",
  "सही", "ठीक", "बिल्कुल", "यस");
L("undo", "hatao", "hata", "hatado", "hataiye", "delete", "cancel", "mitao", "mita", "undo", "radd", "remove",
  "हटाओ", "हटा", "हटाइए", "डिलीट", "कैंसल", "कैंसिल", "मिटाओ", "मिटा", "रद्द");
L("last", "aakhri", "akhri", "akhiri", "pichla", "pichhla", "pichli", "pichhli", "last", "latest",
  "आखिरी", "आख़िरी", "पिछला", "पिछली", "लास्ट");
L("entry", "entry", "entri", "एंट्री", "एन्ट्री");
L("kya", "kya", "क्या", "hisaab", "hisab", "हिसाब", "lena", "लेना");
L("kitna", "kitna", "kitne", "kitni", "कितना", "कितने", "कितनी");
L("kaun", "kaun", "kon", "kis", "kiska", "kiske", "kisne", "kisney", "kinhone", "kinhonne", "कौन", "किस",
  "किसका", "किसके", "किसने", "किन्होंने", "which", "who", "whom");

// --- Searching the register ------------------------------------------------
L("show", "dikhao", "dikha", "dikhaiye", "dikhana", "dikhado", "dhundo", "dhundho", "dhoondo", "dhundiye", "khojo",
  "khoj", "khojiye", "search", "find", "show", "list", "filter", "दिखाओ", "दिखा", "दिखाइए", "दिखाना", "ढूंढो",
  "ढूँढो", "ढूंढिए", "खोजो", "खोज", "खोजिए", "सर्च", "लिस्ट");
L("more", "zyada", "jyada", "adhik", "upar", "uper", "oopar", "more", "above", "over", "zyaada", "ज़्यादा",
  "ज्यादा", "अधिक", "ऊपर");
L("less", "kam", "kum", "neeche", "niche", "less", "below", "under", "कम", "नीचे");
L("goods", "saamaan", "samaan", "saman", "items", "सामान", "सामाना");
L("batao", "batao", "bataiye", "bata", "batana", "tell", "बताओ", "बताइए", "बता", "बताना");
L("dena", "dena", "dene", "dein", "denge", "dun", "doon", "chahiye", "owe", "देना", "देने", "दें", "देंगे",
  "दूं", "दूँ", "चाहिए");
L("total", "kul", "total", "sab", "sabka", "pura", "poora", "milakar", "कुल", "टोटल", "सब", "सबका", "पूरा",
  "मिलाकर");
L("hua", "hua", "hue", "hui", "huye", "hogaya", "हुआ", "हुए", "हुई", "हुये");
L("people", "log", "logon", "mehmaan", "guests", "लोग", "लोगों", "मेहमान");
L("count", "gina", "gine", "gino", "ginti", "gin", "counted", "count", "गिना", "गिने", "गिनो", "गिनती", "गिन");
L("cash", "cash", "nagad", "nakad", "naqad", "कैश", "नकद", "नगद");
L("upi", "upi", "online", "phonepe", "gpay", "googlepay", "paytm", "qr", "scan", "transfer", "bhim",
  "यूपीआई", "ऑनलाइन", "फोनपे", "फ़ोनपे", "जीपे", "पेटीएम", "क्यूआर", "गूगलपे");
L("envelope", "lifafa", "lifaafa", "lifafe", "envelope", "लिफाफा", "लिफ़ाफ़ा", "लिफाफे", "लिफ़ाफ़े");
L("name", "naam", "name", "नाम");
L("amount", "rakam", "amount", "रकम", "अमाउंट");
L("change", "badlo", "badal", "badaliye", "change", "बदलो", "बदल", "बदलिए", "चेंज");
L("help", "madad", "help", "मदद", "हेल्प");
L("new", "naye", "naya", "nayi", "new", "नए", "नये", "नया", "नई");
L("wedding", "shaadi", "shadi", "vivah", "byah", "wedding", "marriage", "शादी", "विवाह", "ब्याह");

// --- Ordinals, for answering "which one?" ----------------------------------
L("ord:1", "pehle", "pehla", "pahle", "pahla", "pehli", "first", "पहले", "पहला", "पहली");
L("ord:2", "doosre", "doosra", "dusre", "dusra", "doosri", "second", "दूसरे", "दूसरा", "दूसरी");
L("ord:3", "teesre", "teesra", "tisre", "tisra", "third", "तीसरे", "तीसरा", "तीसरी");
L("ord:4", "chauthe", "chautha", "chauthi", "fourth", "चौथे", "चौथा", "चौथी");

// --- Which side of the wedding ---------------------------------------------
L("side:groom", "ladke", "ladka", "var", "dulha", "dulhe", "groom", "लड़के", "लड़का", "वर", "दूल्हा", "दूल्हे");
L("side:bride", "ladki", "vadhu", "dulhan", "bride", "लड़की", "वधू", "वधु", "दुल्हन");
L("paksh", "paksh", "side", "पक्ष", "साइड");

// --- Relations: at a family wedding people are named by relation -----------
const RELATIONS: [string, string, string[]][] = [
  ["mama", "मामा", ["mama", "mamaji", "मामा"]],
  ["mami", "मामी", ["mami", "मामी"]],
  ["chacha", "चाचा", ["chacha", "kaka", "चाचा", "काका"]],
  ["chachi", "चाची", ["chachi", "kaki", "चाची", "काकी"]],
  ["tau", "ताऊ", ["tau", "taau", "ताऊ"]],
  ["tai", "ताई", ["tai", "taai", "ताई"]],
  ["bua", "बुआ", ["bua", "buaa", "bhua", "बुआ", "भुआ"]],
  ["fufa", "फूफा", ["fufa", "phupha", "fupha", "फूफा"]],
  ["mausi", "मौसी", ["mausi", "masi", "मौसी", "मासी"]],
  ["mausa", "मौसा", ["mausa", "मौसा"]],
  ["nana", "नाना", ["nana", "नाना"]],
  ["nani", "नानी", ["nani", "नानी"]],
  ["dada", "दादा", ["dada", "दादा"]],
  ["dadi", "दादी", ["dadi", "दादी"]],
  ["bhabhi", "भाभी", ["bhabhi", "भाभी"]],
  ["didi", "दीदी", ["didi", "दीदी"]],
  ["jija", "जीजा", ["jija", "jiju", "जीजा", "जीजू"]],
  ["samdhi", "समधी", ["samdhi", "समधी"]],
  ["dost", "दोस्त", ["dost", "mitra", "friend", "दोस्त", "मित्र"]],
  ["padosi", "पड़ोसी", ["padosi", "pados", "neighbour", "neighbor", "पड़ोसी", "पड़ोस"]],
];
for (const [id, , forms] of RELATIONS) L(`rel:${id}`, ...forms);

const QUALIFIERS: [string, string, string[]][] = [
  ["bade", "बड़े", ["bade", "bada", "badi", "बड़े", "बड़ा", "बड़ी"]],
  ["chhote", "छोटे", ["chhote", "chhota", "chhoti", "chote", "chota", "छोटे", "छोटा", "छोटी"]],
  ["manjhle", "मंझले", ["manjhle", "manjhla", "मंझले", "मंझला"]],
];
for (const [id, , forms] of QUALIFIERS) L(`qual:${id}`, ...forms);

/** Hindi spelling of a relation such as "bade mama". */
export function relationHindi(relation: string): string {
  return relation
    .split(" ")
    .map((w) => QUALIFIERS.find((q) => q[0] === w)?.[1] ?? RELATIONS.find((r) => r[0] === w)?.[1] ?? w)
    .join(" ");
}

// --- Groups that take "wale": "office wale", "gaon wale" --------------------
L("group", "office", "daftar", "gaon", "gaanv", "village", "mohalle", "mohalla", "colony", "society", "school",
  "college", "dukaan", "factory", "club", "ऑफिस", "ऑफ़िस", "दफ्तर", "गांव", "गाँव", "मोहल्ले", "मोहल्ला",
  "कॉलोनी", "सोसाइटी", "स्कूल", "कॉलेज", "दुकान", "फैक्ट्री", "क्लब");

// Second words of two-word localities: "Gomti Nagar wale", "Civil Lines wale".
L("locality", "nagar", "lines", "line", "ganj", "road", "vihar", "bagh", "puram", "chowk", "bazar", "bazaar",
  "enclave", "extension", "city", "town", "puri", "kunj", "park", "नगर", "लाइंस", "लाइन", "गंज", "रोड",
  "विहार", "बाग", "पुरम", "चौक", "बाज़ार", "बाजार", "एनक्लेव", "सिटी", "पुरी", "कुंज", "पार्क");
L("sector", "sector", "phase", "block", "ward", "gali", "सेक्टर", "फेज", "ब्लॉक", "वार्ड", "गली");
L("numword", "number", "nambar", "नंबर", "नम्बर");

// --- Gifts that are not money ----------------------------------------------
L("item", "saree", "sari", "saadi", "suit", "kapde", "kapda", "anguthi", "angoothi", "ring", "chain", "haar",
  "necklace", "sikka", "sikke", "coin", "payal", "kangan", "bangles", "chudi", "chudiyan", "ghadi", "watch",
  "bartan", "cooker", "mixer", "bedsheet", "chadar", "kambal", "blanket", "mithai", "nariyal", "shawl", "shal",
  "tv", "fridge", "lamp", "frame", "murti", "dinner", "tea",
  "साड़ी", "सूट", "कपड़े", "कपड़ा", "अंगूठी", "चेन", "हार", "नेकलेस", "सिक्का", "सिक्के", "पायल", "कंगन",
  "चूड़ी", "चूड़ियां", "घड़ी", "बर्तन", "कुकर", "मिक्सर", "बेडशीट", "चादर", "कंबल", "मिठाई", "नारियल",
  "शॉल", "शाल", "टीवी", "फ्रिज", "लैंप", "फ्रेम", "मूर्ति", "डिनर");
L("itemtail", "set", "सेट");
L("material", "sona", "sone", "gold", "chandi", "silver", "silk", "resham", "सोना", "सोने", "चांदी", "चाँदी",
  "सिल्क", "रेशम", "गोल्ड", "सिल्वर");

/** The concept a token stands for, or undefined for open vocabulary (names and places). */
export function conceptOf(tok: Token): string | undefined {
  return CONCEPTS.get(tok.norm);
}

// Verb stems after which "do" means "do it", not the number two:
// "likh do", "kar do", "hata do", "bata do", "de do".
const VERB_STEMS = new Set(
  ["likh", "kar", "hata", "bata", "de", "jod", "mita", "badal", "gin", "rakh", "note", "darj",
    "लिख", "कर", "हटा", "बता", "दे", "जोड़", "मिटा", "बदल", "गिन", "रख", "नोट", "दर्ज"].map((w) =>
    hasDevanagari(w) ? devNorm(w) : latKey(w),
  ),
);

export function isVerbStem(tok: Token): boolean {
  return VERB_STEMS.has(tok.norm);
}

const TWO = new Set([latKey("do"), devNorm("दो")]);

export function isWordDo(tok: Token): boolean {
  return TWO.has(tok.norm);
}
