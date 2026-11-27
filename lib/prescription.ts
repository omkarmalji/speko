export const eyes = ["right", "left"] as const;
export const eyeFields = ["sphere", "cylinder", "axis", "add"] as const;
export type Eye = (typeof eyes)[number];
export type EyeField = (typeof eyeFields)[number];
export type Field = `${Eye}.${EyeField}` | "pd";
export const fields: Field[] = [...eyes.flatMap(eye => eyeFields.map(field => `${eye}.${field}` as const)), "pd"];

export type Choice = { label: string; patch: Partial<Record<Field, number | null>> };
export type Cell =
  | { status: "missing"; reason: string }
  | { status: "filled"; value: number; reason: string }
  | { status: "needs choice"; reason: string; options: Choice[] };
export type Grid = Record<Field, Cell>;
export type Patch = Partial<Grid>;

export const missing = (reason = "No value entered"): Cell => ({ status: "missing", reason });
export const filled = (value: number, reason = "Value entered"): Cell => ({ status: "filled", value: value || 0, reason });
export const emptyGrid = () => Object.fromEntries(fields.map(field => [field, missing()])) as Grid;
export const fieldLabel = (field: Field) => field === "pd" ? "PD" : field.replace(".", " ").replace(/^./, letter => letter.toUpperCase());
export const kind = (field: Field) => field === "pd" ? field : field.split(".")[1] as EyeField;
export const power = (field: Field) => !["axis", "pd"].includes(kind(field));
export const valueOf = (cell: Cell) => cell.status === "filled" ? cell.value : undefined;

export function display(field: Field, value: number) {
  if (!power(field)) return String(value);
  return (value > 0 ? "+" : "") + value.toFixed(2);
}

export function applyChoice(grid: Grid, choice: Choice): Grid {
  const next = { ...grid };
  for (const field of fields) {
    const value = choice.patch[field];
    if (value !== undefined) next[field] = value === null ? missing() : filled(value, "Choice verified");
  }
  return next;
}
