const numbers: Record<string, number> = {
  zero: 0, plano: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6,
  che: 6, saat: 7, aath: 8, nau: 9, das: 10, dedh: 1.5, derh: 1.5, dhai: 2.5,
};

const hindi: Record<string, string> = {
  "माइनस": "minus", "माइनस़": "minus", "मायनस": "minus", "ऋण": "minus",
  "प्लस": "plus", "राइट": "right", "दाहिना": "right", "दायां": "right", "दायाँ": "right", "दाएं": "right", "दाएँ": "right",
  "लेफ्ट": "left", "लेफ़्ट": "left", "बायां": "left", "बायाँ": "left", "बाएं": "left", "बाएँ": "left",
  "एक्सिस": "axis", "ऐक्सिस": "axis", "एक्सीस": "axis", "अक्ष": "axis",
  "स्फीयर": "sphere", "स्फियर": "sphere", "स्फेर": "sphere", "सिलेंडर": "cylinder", "सिलिंडर": "cylinder",
  "ऐड": "add", "एड": "add", "एडिशन": "add", "नियर": "add", "पीडी": "pd", "पी": "p", "डी": "d",
  "नहीं": "nahi", "नही": "nahi", "सॉरी": "sorry", "ठीक": "theek", "है": "hai",
  "ओके": "okay", "कन्फर्म": "confirm", "कंफर्म": "confirm", "हाँ": "haan", "हां": "haan",
  "पॉइंट": "point", "पॉइन्ट": "point", "पॉइण्ट": "point", "दशमलव": "point", "प्लेनो": "plano",
  "ज़ीरो": "zero", "जीरो": "zero", "शून्य": "zero", "एक": "ek", "दो": "do", "तीन": "teen",
  "चार": "chaar", "पाँच": "paanch", "पांच": "paanch", "छह": "chhe", "छः": "chhe", "छे": "chhe",
  "सात": "saat", "आठ": "aath", "नौ": "nau", "दस": "das", "डेढ़": "dedh", "डेढ़": "dedh",
  "ढाई": "dhai", "सवा": "sava", "पौने": "paune", "पौना": "paune", "साढ़े": "saade", "साढ़े": "saade",
  "पंद्रह": "fifteen", "पन्द्रह": "fifteen", "पचास": "fifty", "तेरह": "thirteen", "तीस": "thirty",
  "सत्रह": "seventeen", "सत्तर": "seventy", "नब्बे": "ninety", "सौ": "hundred",
  "पच्चीस": "twenty five", "पचहत्तर": "seventy five", "पचहतर": "seventy five",
  "पर": "pe", "पे": "pe", "और": "and", "डिग्री": "degrees", "दोहराओ": "repeat",
  "सेवन": "seven", "फाइव": "five", "टू": "two", "वन": "one", "नाइन": "nine", "सिक्स": "six",
  "थ्री": "three", "फोर": "four", "एट": "eight", "टेन": "ten", "ट्वेंटी": "twenty",
  "सेवेंटी": "seventy", "फिफ्टी": "fifty", "नाइंटी": "ninety",
};

export function tokenize(text: string): string[] {
  const normalized = text.toLowerCase().normalize("NFC")
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    .replace(/पी\s*\.?\s*डी/g, "pd")
    .replace(/[−–]/g, "-").replace(/।/g, ";")
    .replace(/(?<=[\p{L}\p{M}])-(?=[\p{L}\p{M}])/gu, " ")
    .replace(/p\s*\.?\s*d\b/g, "pd");
  return (normalized.match(/\d+(?:\.\d+)?|\.\d+|[+-]|[,;.]|[\p{L}\p{M}]+/gu) ?? [])
    .flatMap(token => (hindi[token] ?? token).split(" "));
}

export const isSign = (word: string) => ["-", "+", "minus", "plus"].includes(word);
export const isCorrection = (word: string) => ["no", "nahi", "nahin", "sorry"].includes(word);
const fraction: Record<string, number> = { sava: 0.25, sawa: 0.25, paune: -0.25, pauna: -0.25, saade: 0.5, saadhe: 0.5 };
export const isNumberWord = (word: string) => word in numbers || word in fraction ||
  ["point", "hundred", "thousand"].includes(word) || /^\d+(?:\.\d+)?$|^\.\d+$/.test(word);

function atom(word: string) {
  return word in numbers ? numbers[word] : /^\d+(?:\.\d+)?$|^\.\d+$/.test(word) ? Number(word) : NaN;
}

function whole(tokens: string[]): number {
  if (!tokens.length) return NaN;
  if (tokens[0] in fraction && tokens.length === 2) return atom(tokens[1]) + fraction[tokens[0]];
  if (tokens.length === 1) return atom(tokens[0]);
  const hundred = tokens.indexOf("hundred");
  if (hundred === 1) return atom(tokens[0]) * 100 + (tokens.length === 2 ? 0 : whole(tokens.slice(2)));
  const a = atom(tokens[0]);
  const b = atom(tokens[1]);
  if (tokens.length === 2 && a >= 20 && a <= 90 && a % 10 === 0 && b > 0 && b < 10) return a + b;
  return NaN;
}

export function readNumber(raw: string[], mode: "power" | "axis" | "pd", compactSpeech = true): { value: number; signed: boolean } | undefined {
  const correction = raw.findLastIndex(isCorrection);
  const tokens = correction < 0 ? [...raw] : raw.slice(correction + 1);
  const signed = isSign(tokens[0]);
  const sign = signed && ["-", "minus"].includes(tokens.shift()!) ? -1 : 1;
  if (!tokens.length) return;
  let value = whole(tokens);
  const point = tokens.indexOf("point");
  if (point >= 0) {
    const head = point === 0 ? 0 : whole(tokens.slice(0, point));
    const decimals = tokens.slice(point + 1);
    const digits = decimals.map(atom);
    const tail = digits.every(digit => Number.isInteger(digit) && digit >= 0 && digit < 10)
      ? digits.join("") : decimals.length ? String(whole(decimals)) : "";
    value = /^\d+$/.test(tail) ? head + Number("0." + tail) : NaN;
  } else if (!Number.isFinite(value) && tokens.length >= 2) {
    const first = atom(tokens[0]);
    const rest = whole(tokens.slice(1));
    if (Number.isInteger(first) && Number.isInteger(rest)) {
      if (mode === "power" && rest < 100) value = first + rest / (rest < 10 && !/^0\d/.test(tokens[1]) ? 10 : 100);
      if (mode !== "power" && rest >= 10 && rest < 100) value = first * 100 + rest;
      if (mode !== "power" && tokens.every(token => Number.isInteger(atom(token)) && atom(token) < 10)) {
        value = Number(tokens.map(atom).join(""));
      }
    }
  }
  if (compactSpeech && mode === "power" && tokens.length === 1 && /^\d{3,4}$/.test(tokens[0])) value /= 100;
  return Number.isFinite(value) ? { value: value * sign, signed } : undefined;
}
