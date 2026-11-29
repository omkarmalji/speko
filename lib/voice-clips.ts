import { type Field, type Grid, eyes, fields, kind, power, valueOf } from "./prescription";

/**
 * Pre-recorded neural read-back voice. Clips are generated once by scripts/generate-voice.py
 * with the open Kokoro TTS model and served from /voice. The browser voice remains the fallback
 * for anything the clip set does not cover.
 */
export const clipVersion = "1";
export const clipBase = "/voice/";

export const phrases = {
  right_eye: "Right eye.",
  left_eye: "Left eye.",
  right_none: "Right eye, not entered.",
  left_none: "Left eye, not entered.",
  assumed: "No eye names were heard, so the first set went to the right eye.",
  check_save: "Please check these values, then save the prescription.",
  correct: "One field needs a correction. Please check the screen.",
  see_screen: "A few values need a second look. They are marked on the screen.",
  preview: "Hi, I'm the Speko read-back voice. Right eye, sphere minus two point two five.",
} as const;
export type Phrase = keyof typeof phrases;

const ones = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

export function numberWords(value: number): string {
  if (value < 20) return ones[value];
  if (value < 100) return tens[Math.floor(value / 10)] + (value % 10 ? "-" + ones[value % 10] : "");
  return ones[Math.floor(value / 100)] + " hundred" + (value % 100 ? " " + numberWords(value % 100) : "");
}

const labels = { sphere: "Sphere", cylinder: "Cylinder", axis: "Axis", add: "Add", pd: "Pupillary distance" } as const;
const ranges = { sphere: [-20, 20], cylinder: [-6, 6], add: [0.25, 4], axis: [1, 180], pd: [40, 80] } as const;
type Kind = keyof typeof ranges;

function covered(type: Kind, value: number) {
  const [low, high] = ranges[type];
  if (value < low || value > high) return false;
  return type === "axis" || type === "pd" ? Number.isInteger(value) : Number.isInteger(value * 4);
}

export function clipId(field: Field, value: number) {
  const type = kind(field) as Kind;
  if (!covered(type, value)) return undefined;
  const sign = value < 0 ? "m" : value > 0 && power(field) ? "p" : "";
  return `${type}_${sign}${power(field) ? Math.abs(value).toFixed(2) : value}`;
}

function spokenPower(value: number) {
  const sign = value < 0 ? "minus " : value > 0 ? "plus " : "";
  const [whole, fraction] = Math.abs(value).toFixed(2).split(".");
  const decimals = fraction.replace(/0+$/, "").split("").map(digit => ones[Number(digit)]).join(" ");
  return sign + numberWords(Number(whole)) + (decimals ? " point " + decimals : "");
}

/** Every clip the generator records, as id → text. */
export function allClips() {
  const clips: Record<string, string> = { ...phrases };
  for (const type of Object.keys(ranges) as Kind[]) {
    const [low, high] = ranges[type];
    const step = type === "axis" || type === "pd" ? 1 : 0.25;
    for (let at = low; at <= high + 1e-9; at += step) {
      const value = Math.round(at * 100) / 100;
      const field: Field = type === "pd" ? "pd" : `right.${type}`;
      const id = clipId(field, value);
      if (!id) continue;
      clips[id] = `${labels[type]}, ${type === "axis" || type === "pd" ? numberWords(value) : spokenPower(value)}.`;
    }
  }
  return clips;
}

/** Clip sequence for a full read-back, or undefined when any value falls outside the clip set. */
export function readbackClips(grid: Grid, options: { assumedEyes?: boolean; blocked?: boolean; warnings?: boolean } = {}) {
  const sequence: string[] = options.assumedEyes ? ["assumed"] : [];
  for (const eye of eyes) {
    const ids: string[] = [];
    for (const field of fields.filter(item => item.startsWith(eye + "."))) {
      const value = valueOf(grid[field]);
      if (value === undefined) continue;
      const id = clipId(field, value);
      if (!id) return undefined;
      ids.push(id);
    }
    sequence.push(...(ids.length ? [`${eye}_eye`, ...ids] : [`${eye}_none`]));
  }
  const pd = valueOf(grid.pd);
  if (pd !== undefined) {
    const id = clipId("pd", pd);
    if (!id) return undefined;
    sequence.push(id);
  }
  if (options.blocked) sequence.push("correct");
  else sequence.push(...(options.warnings ? ["see_screen"] : []), "check_save");
  return sequence;
}
