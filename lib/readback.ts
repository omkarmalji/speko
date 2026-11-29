import { type Field, type Grid, display, eyes, fieldLabel, fields, kind, power, valueOf } from "./prescription";
import { numberWords } from "./voice-clips";

const digits = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const confusable: Record<number, string> = {
  13: "thirteen", 15: "fifteen", 17: "seventeen", 30: "thirty", 50: "fifty", 70: "seventy",
};
const spell = (value: string) => value.split("").map(digit => digits[Number(digit)] ?? digit).join(" ");

export function spokenValue(field: Field, value: number) {
  const sign = value < 0 ? "minus " : value > 0 && power(field) ? "plus " : "";
  const [whole, fractional] = (power(field) ? Math.abs(value).toFixed(2) : String(Math.abs(value))).split(".");
  const fraction = fractional?.replace(/0+$/, "");
  return sign + (confusable[value] && kind(field) === "axis" ? confusable[value] : Number(whole) <= 999 ? numberWords(Number(whole)) : whole) +
    (fraction ? " point " + spell(fraction) : "");
}

export function readFields(grid: Grid, changed?: Field[], assumedEyes = false) {
  const read = (field: Field, label: string) => {
    const value = valueOf(grid[field]);
    return value !== undefined ? [label + " " + spokenValue(field, value)] : [];
  };
  const sections = changed ? changed.flatMap(field => read(field, fieldLabel(field))) : [];
  if (!changed) {
    for (const eye of eyes) {
      const row = fields.filter(field => field.startsWith(eye + ".")).flatMap(field => read(field, kind(field).replace(/^./, letter => letter.toUpperCase())));
      const label = eye === "right" ? "Right eye" : "Left eye";
      sections.push(row.length ? label + ". " + row.join(". ") : label + " not entered");
    }
    sections.push(...read("pd", "Pupillary distance"));
  }
  if (assumedEyes) sections.unshift("No eye names heard. First set assigned to right, second to left if given");
  return sections.join(". ");
}

export function formatPrompt(text: string, field: Field) {
  return text.replace(/[-+]?\d+(?:\.\d+)?(?=\?|\s+or\b|\.$)/g, match => {
    const value = Number(match);
    return Number.isFinite(value) ? spokenValue(field, value) : match;
  });
}

export function prescriptionText(grid: Grid) {
  return eyes.map(eye => {
    const row = (["sphere", "cylinder", "axis", "add"] as const).flatMap(name => {
      const field = `${eye}.${name}` as const;
      const value = valueOf(grid[field]);
      return value === undefined ? [] : [`${name.toUpperCase()} ${display(field, value)}${name === "axis" ? "°" : ""}`];
    });
    return `${eye === "right" ? "Right" : "Left"}: ${row.join(", ") || "Not recorded"}`;
  }).concat(valueOf(grid.pd) === undefined ? [] : [`PD: ${valueOf(grid.pd)} mm`]).join("\n");
}
