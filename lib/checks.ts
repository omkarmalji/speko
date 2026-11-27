import { type Eye, type Field, type Grid, type Choice, display, eyeFields, eyes, fieldLabel, fields, valueOf } from "./prescription";

export type Issue = { level: "blocked" | "warning"; field: Field; text: string; options?: Choice[] };

export function check(grid: Grid, previous?: Grid): Issue[] {
  const issues: Issue[] = [];
  const addIssue = (level: Issue["level"], field: Field, text: string, options?: Choice[]) =>
    issues.push({ level, field, text, options });
  const value = (field: Field) => valueOf(grid[field]);

  for (const field of fields) {
    const cell = grid[field];
    if (cell.status === "needs choice") addIssue("blocked", field, cell.reason, cell.options);
  }

  for (const eye of eyes) {
    const field = (name: typeof eyeFields[number]) => `${eye}.${name}` as const;
    const sphere = value(field("sphere"));
    const cylinder = value(field("cylinder"));
    const axis = value(field("axis"));
    if (grid[field("sphere")].status === "missing" && eyeFields.some(key => grid[field(key)].status !== "missing")) {
      addIssue("blocked", field("sphere"), `${fieldLabel(field("sphere"))}?`);
    }
    if (cylinder && grid[field("axis")].status === "missing") {
      addIssue("blocked", field("axis"), `${fieldLabel(field("axis"))}?`);
    }
    if (axis !== undefined && (!Number.isInteger(axis) || axis < 1 || axis > 180)) {
      addIssue("blocked", field("axis"), `${fieldLabel(field("axis"))} must be a whole number from 1 to 180.`);
    }
    if (axis !== undefined && !cylinder && grid[field("cylinder")].status !== "needs choice") {
      addIssue("warning", field("axis"), `${fieldLabel(field("axis"))} is set without a cylinder power.`);
    }
    if (sphere !== undefined && Math.abs(sphere) > 20) addIssue("warning", field("sphere"), `${fieldLabel(field("sphere"))} is outside ±20.00.`);
    if (cylinder !== undefined && Math.abs(cylinder) > 6) addIssue("warning", field("cylinder"), `${fieldLabel(field("cylinder"))} is outside ±6.00.`);
    const addition = value(field("add"));
    if (addition !== undefined && (addition < 0.75 || addition > 3.5)) {
      addIssue("warning", field("add"), `${fieldLabel(field("add"))} is outside +0.75 to +3.50.`);
    }
    for (const key of ["sphere", "cylinder", "add"] as const) {
      const id = field(key);
      const power = value(id);
      if (power !== undefined && Math.abs(power * 4 - Math.round(power * 4)) > 1e-8) {
        const options = [Math.floor(Math.abs(power) * 4) / 4, Math.ceil(Math.abs(power) * 4) / 4]
          .map(option => option * Math.sign(power))
          .map(option => ({ label: display(id, option), patch: { [id]: option } }));
        addIssue("warning", id, `${fieldLabel(id)} is off the quarter step. Did you mean ${options[0].label} or ${options[1].label}?`, options);
      }
      const before = previous && valueOf(previous[id]);
      if (before !== undefined && power !== undefined && Math.abs(before - power) > 1) {
        addIssue("warning", id, `${fieldLabel(id)} changed by more than 1.00 from the previous test.`);
      }
    }
    const before = previous && valueOf(previous[field("axis")]);
    if (axis !== undefined && before !== undefined && axis >= 1 && axis <= 180 && before >= 1 && before <= 180) {
      const distance = Math.abs(axis - before);
      if (Math.min(distance, 180 - distance) > 20) {
        addIssue("warning", field("axis"), `${fieldLabel(field("axis"))} changed by more than 20 degrees.`);
      }
    }
  }

  const byEye = (eye: Eye, id: "add" | "sphere") => value(`${eye}.${id}`);
  const rightAdd = byEye("right", "add");
  const leftAdd = byEye("left", "add");
  if (rightAdd !== undefined && leftAdd !== undefined && rightAdd !== leftAdd) {
    for (const eye of eyes) addIssue("warning", `${eye}.add`, "Add differs between eyes.");
  }
  const rightSphere = byEye("right", "sphere");
  const leftSphere = byEye("left", "sphere");
  if (rightSphere !== undefined && leftSphere !== undefined && Math.abs(rightSphere - leftSphere) > 2) {
    for (const eye of eyes) addIssue("warning", `${eye}.sphere`, "Sphere differs by more than 2.00 between eyes.");
  }
  return issues.sort((a, b) => Number(a.level === "warning") - Number(b.level === "warning"));
}
