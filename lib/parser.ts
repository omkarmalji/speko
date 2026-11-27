import { type Cell, type Choice, type Eye, type EyeField, type Field, type Patch, display, eyes, fieldLabel, fields, filled, kind, missing, valueOf } from "./prescription";
import { isCorrection, isNumberWord, isSign, readNumber, tokenize } from "./speech-numbers";

const eyeWords: Record<string, Eye> = {
  right: "right", r: "right", dahina: "right", daahina: "right", dayaan: "right", daayan: "right", dayen: "right",
  left: "left", l: "left", baayan: "left", bayan: "left", bayen: "left",
};
const fieldWords: Record<string, EyeField | "pd"> = {
  sphere: "sphere", sph: "sphere", cylinder: "cylinder", cyl: "cylinder", axis: "axis",
  add: "add", addition: "add", near: "add", pd: "pd",
};
type Group = { label?: EyeField | "pd"; tokens: string[] };
type Segment = { eye?: Eye; groups: Group[] };
export type Parsed = { patch: Patch; assumedEyes: boolean };

function split(text: string): Segment[] {
  const segments: Segment[] = [];
  let eye: Eye | undefined;
  let groups: Group[] = [];
  let group: Group = { tokens: [] };
  const flushGroup = () => {
    if (group.label || group.tokens.length) groups.push(group);
    group = { tokens: [] };
  };
  const flushSegment = () => {
    flushGroup();
    if (groups.length) segments.push({ eye, groups });
    groups = [];
  };

  for (const word of tokenize(text)) {
    if (Object.hasOwn(eyeWords, word)) {
      flushSegment();
      eye = eyeWords[word];
    } else if (word === "." || word === ";") {
      flushSegment();
      eye = undefined;
    } else if (Object.hasOwn(fieldWords, word)) {
      flushGroup();
      group.label = fieldWords[word];
    } else if (word === ",") {
      if (group.tokens.some(isNumberWord) && !isCorrection(group.tokens.at(-1)!)) flushGroup();
    } else if (isSign(word) || isNumberWord(word) || isCorrection(word)) {
      if (isCorrection(word) && !group.tokens.some(isNumberWord) && groups.length) {
        group = groups.pop()!;
      }
      const correcting = group.tokens.some(isCorrection) &&
        !group.tokens.slice(group.tokens.findLastIndex(isCorrection) + 1).some(isNumberWord);
      if (isSign(word) && group.tokens.some(isNumberWord) && !correcting) {
        if (group.label === "axis" && !eye) flushSegment();
        else flushGroup();
      }
      group.tokens.push(word);
    }
  }
  flushSegment();
  return segments;
}

function numeric(field: Field, tokens: string[]) {
  const type = kind(field);
  return readNumber(tokens, type === "axis" || type === "pd" ? type : "power");
}

function choices(reason: string, options: Choice[]): Cell {
  return { status: "needs choice", reason, options };
}

export function parseCell(field: Field, raw: string | string[]): Cell {
  const tokens = typeof raw === "string" ? tokenize(raw) : raw;
  const reading = numeric(field, tokens);
  if (!reading) {
    if (!tokens.length) return missing();
    return choices(`Repeat ${fieldLabel(field).toLowerCase()} or enter it in the grid.`, []);
  }
  const { value, signed } = reading;
  const type = kind(field);
  if ((type === "sphere" || type === "cylinder") && !signed && value !== 0) {
    return choices(`${fieldLabel(field)}, plus or minus?`, [value, -value].map(option => ({
      label: display(field, option), patch: { [field]: option },
    })));
  }
  if (type === "add" && value < 0) {
    return choices(`${fieldLabel(field)} must be plus. Confirm the sign.`, [
      { label: display(field, -value), patch: { [field]: -value } },
    ]);
  }
  if (type !== "axis" && type !== "pd" && Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) {
    return choices(`${fieldLabel(field)} has more than two decimal places. Check the value.`, []);
  }
  return filled(value, "Heard a value");
}

function bucket(segment: Segment): Segment[] {
  if (segment.eye) return [segment];
  const result: Segment[] = [];
  let current: Group[] = [];
  let eyeFields = new Set<string>();
  for (const group of segment.groups) {
    if (group.label && ["sphere", "cylinder", "axis"].includes(group.label)) {
      if (eyeFields.has(group.label) || (group.label === "sphere" && eyeFields.has("axis"))) {
        result.push({ groups: current });
        current = [];
        eyeFields = new Set();
      }
      eyeFields.add(group.label);
    }
    current.push(group);
  }
  result.push({ groups: current });
  return result;
}

function resolveSegment(eye: Eye, groups: Group[], patch: Patch) {
  const known = new Set<EyeField>();
  const positional: Group[] = [];
  for (const group of groups) {
    if (!group.label) {
      positional.push(group);
    } else if (group.label !== "pd") {
      known.add(group.label);
      const key = `${eye}.${group.label}` as const;
      patch[key] = parseCell(key, group.tokens);
    }
  }

  // A signed decimal followed by an integer is often the last power and an unnamed axis.
  if (!known.has("axis") && positional.length >= 2) {
    const last = positional.at(-1)!;
    const axis = last.tokens.at(-1)!;
    const beforeAxis = last.tokens.slice(0, -1);
    if (beforeAxis.some(isNumberWord) && /^\d{1,3}$/.test(axis) &&
      (beforeAxis.some(token => /^\d*\.\d+$/.test(token)) || beforeAxis.at(-1) === "plano")) {
      positional[positional.length - 1] = { tokens: beforeAxis };
      positional.push({ tokens: [axis] });
    }
  }

  // A trailing unsigned whole number after one clearly separated power might be an axis.
  if (!known.has("axis") && positional.length === 2 &&
    !isSign(positional[1].tokens[0]) && positional[1].tokens[0] !== "plano" &&
    numeric(`${eye}.axis`, positional[1].tokens)?.value) {
    const axis = positional.pop()!;
    known.add("axis");
    patch[`${eye}.axis`] = parseCell(`${eye}.axis`, axis.tokens);
  }
  if (known.has("axis") && !known.has("sphere") && !known.has("cylinder") && positional.length === 1) {
    const sphere = `${eye}.sphere` as const;
    const cylinder = `${eye}.cylinder` as const;
    const reading = numeric(sphere, positional[0].tokens);
    if (!reading) {
      patch[sphere] = choices(`Repeat ${eye} sphere or cylinder with the field name.`, []);
      return;
    }
    const values = reading.signed || reading.value === 0 ? [reading.value] : [reading.value, -reading.value];
    const options = [sphere, cylinder].flatMap(field => values.map(value => ({
      label: `${kind(field) === "sphere" ? "Sphere" : "Cylinder"} ${display(field, value)}`,
      patch: { [sphere]: null, [field]: value },
    })));
    patch[sphere] = choices(`${fieldLabel(sphere).split(" ")[0]} eye, is this power sphere or cylinder?`, options);
    return;
  }
  const remaining = (["sphere", "cylinder", "axis"] as const).filter(field => !known.has(field));
  positional.forEach((group, index) => {
    const field = remaining[index];
    if (field) {
      const key = `${eye}.${field}` as const;
      patch[key] = parseCell(key, group.tokens);
    }
  });
  if (positional.length > remaining.length) {
    const field = `${eye}.${remaining.at(-1) ?? "axis"}` as const;
    patch[field] = choices(`Too many values for the ${eye} eye. Repeat with field names.`, []);
  }
}

function parsePrimary(text: string, asked?: Field): Parsed {
  const segments = split(text).flatMap(bucket);
  const patch: Patch = {};
  const hasEye = segments.some(segment => segment.eye);
  const hasLabel = segments.some(segment => segment.groups.some(group => group.label));
  if (asked && !hasEye && !hasLabel && segments.length <= 1) {
    return { patch: { [asked]: parseCell(asked, tokenize(text)) }, assumedEyes: false };
  }

  let implicit = 0;
  for (const segment of segments) {
    const local: Group[] = [];
    for (const group of segment.groups) {
      if (group.label === "pd") {
        patch.pd = parseCell("pd", group.tokens);
      } else if (group.label === "add" && !segment.eye) {
        const parsed = parseCell("right.add", group.tokens);
        if (parsed.status === "needs choice") {
          patch["right.add"] = {
            ...parsed,
            options: parsed.options.map(option => ({
              ...option, patch: { "right.add": option.patch["right.add"], "left.add": option.patch["right.add"] },
            })),
          };
        } else {
          patch["right.add"] = parsed;
          patch["left.add"] = parsed;
        }
      } else {
        local.push(group);
      }
    }
    if (!local.length) continue;
    const eye = segment.eye ?? (!hasEye ? eyes[implicit++] : undefined);
    if (eye) resolveSegment(eye, local, patch);
  }
  return { patch, assumedEyes: implicit > 0 };
}

export function parseTranscript(text: string, alternatives: string[] = [], asked?: Field): Parsed {
  const result = parsePrimary(text, asked);
  const otherPatches = alternatives.map(alternative => parsePrimary(alternative, asked).patch);
  for (const field of fields) {
    const cell = result.patch[field];
    if (!cell || cell.status === "missing") continue;
    const candidacies = [cell, ...otherPatches.map(patch => patch[field])];
    const values = new Set<number>();
    for (const candidate of candidacies) {
      if (!candidate) continue;
      const value = valueOf(candidate);
      if (value !== undefined) values.add(value);
      if (candidate.status === "needs choice") {
        for (const option of candidate.options) {
          const value = option.patch[field];
          if (typeof value === "number" && Object.keys(option.patch).length === 1) values.add(value);
        }
      }
    }
    const primaryValues = cell.status === "filled" ? [cell.value] : cell.options.map(option => option.patch[field]);
    if (values.size > 1 && [...values].some(value => !primaryValues.includes(value)) &&
      !(cell.status === "needs choice" && cell.options.some(option => Object.keys(option.patch).length > 1))) {
      result.patch[field] = choices(`${fieldLabel(field)}, ${[...values].map(value => display(field, value)).join(" or ")}?`,
        [...values].map(value => ({ label: display(field, value), patch: { [field]: value } })));
    }
  }
  return result;
}

export function command(text: string) {
  const words = tokenize(text).filter(word => ![",", ".", ";"].includes(word)).join(" ");
  if (/^(?:(?:theek hai|thik hai|tik hai|okay|ok|confirm|haan|han)(?: |$))+$/.test(words)) return "confirm";
  if (/^(repeat|undo|clear right|clear left)$/.test(words)) return words as "repeat" | "undo" | "clear right" | "clear left";
}
