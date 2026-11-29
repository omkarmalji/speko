import { describe, expect, it } from "vitest";
import { check } from "./checks";
import { command, parseCell, parseTranscript } from "./parser";
import { applyChoice, emptyGrid, type Field, valueOf } from "./prescription";

const clean = "Right: minus two twenty-five, minus point seven five, axis one seventy-five. Left: minus two, minus one, axis five. Add plus one seventy-five.";
const grid = (text: string, alternatives?: string[]) => ({ ...emptyGrid(), ...parseTranscript(text, alternatives).patch });

describe("prescription dictation", () => {
  it("fills signed values, both adds and 175/5 axes from the brief", () => {
    const result = grid(clean);
    expect(Object.values(result).map(valueOf)).toEqual([-2.25, -0.75, 175, 1.75, -2, -1, 5, 1.75, undefined]);
    expect(check(result)).toEqual([]);
  });

  it.each([
    ["minus 2.25", -2.25], ["-2.25", -2.25], ["minus 225", -2.25], ["-225", -2.25],
    ["minus 2 25", -2.25], ["minus .75", -0.75], ["minus zero seventy-five", -0.75],
    ["minus point five", -0.5], ["minus two point two five", -2.25], ["plus twelve", 12],
    ["plus twenty five", 25], ["plano", 0], ["zero", 0], ["minus dedh", -1.5],
    ["minus dhai", -2.5], ["minus sava do", -2.25], ["plus paune do", 1.75], ["plus saade teen", 3.5],
  ])("parses %s as %s", (text, expected) => {
    expect(valueOf(parseCell("right.sphere", text))).toBe(expected);
  });

  it("maps Devanagari and preserves the corrected value", () => {
    const result = grid("राइट माइनस २.२५, माइनस पॉइंट सेवन नहीं माइनस ०.७५, एक्सिस पे १७५। लेफ़्ट माइनस दो माइनस एक एक्सिस पाँच। ऐड प्लस पौने दो। पी डी ६२");
    expect(Object.values(result).map(valueOf)).toEqual([-2.25, -0.75, 175, 1.75, -2, -1, 5, 1.75, 62]);
    expect(command("ठीक है, कंफर्म।")).toBe("acknowledge");
    expect(command("review prescription")).toBe("review");
    expect(command("save the prescription")).toBe("save");
    expect(command("Say theek hai to confirm")).toBeUndefined();
  });

  it("keeps labelled clauses on the same eye when dictation inserts punctuation", () => {
    const result = parseTranscript("Right sphere -2.25. Cylinder -0.75. Axis 90. Left sphere -1.50. Cylinder -0.5. Axis 110.");
    expect(result.patch["right.axis"]).toMatchObject({ value: 90 });
    expect(result.patch["left.cylinder"]).toMatchObject({ value: -0.5 });
    expect(result.patch["left.axis"]).toMatchObject({ value: 110 });
  });

  it("supports romanised eye names, named overrides and mixed signs", () => {
    const result = grid("Daahina axis pe ninety sph minus dhai cyl minus point five; baayan sph plano cyl -0.75 axis das; near paune do; PD six two");
    expect(Object.values(result).map(valueOf)).toEqual([-2.5, -0.5, 90, 1.75, 0, -0.75, 10, 1.75, 62]);
    expect(valueOf(grid("right-axis 175")["right.axis"])).toBe(175);
  });

  it("announces right-first assignment for two unnamed sets", () => {
    const result = parseTranscript("minus two minus one axis ten minus three minus one axis fifteen");
    expect(result.assumedEyes).toBe(true);
    expect(valueOf(result.patch["left.sphere"]!)).toBe(-3);
    expect(valueOf(result.patch["left.axis"]!)).toBe(15);
  });

  it("supports an unlabelled axis when decimal and axis tokens have one split", () => {
    const result = grid("right -2.25 -0.75 175");
    expect(valueOf(result["right.cylinder"])).toBe(-0.75);
    expect(valueOf(result["right.axis"])).toBe(175);
    const unsigned = grid("right minus two, one");
    expect(unsigned["right.cylinder"].status).toBe("needs choice");
    expect(unsigned["right.axis"].status).toBe("missing");
  });

  it("shares a trailing add after both eyes when speech drops the punctuation", () => {
    const result = grid("right sphere -2 left sphere -1 add +1.75. PD 62");
    expect(valueOf(result["right.add"])).toBe(1.75);
    expect(valueOf(result["left.add"])).toBe(1.75);
    expect(valueOf(grid("right add plus one left add plus two")["right.add"])).toBe(1);
  });

  it("applies a field-only answer to the eye in the active question", () => {
    expect(valueOf(parseTranscript("axis fifty", [], "left.axis").patch["left.axis"]!)).toBe(50);
    expect(parseCell("right.sphere", "-225", false)).toMatchObject({ value: -225 });
  });

  it("requires a sign and blocks a cylinder with no axis", () => {
    const result = grid("right sphere 2 25 cylinder minus one");
    const cell = result["right.sphere"];
    expect(cell.status).toBe("needs choice");
    expect(check(result).map(issue => issue.field)).toEqual(["right.sphere", "right.axis"]);
    expect(valueOf(parseTranscript("ten", [], "right.axis").patch["right.axis"]!)).toBe(10);
    if (cell.status === "needs choice") expect(valueOf(applyChoice(result, cell.options[1])["right.sphere"])).toBe(-2.25);
  });

  it("lets the operator place a lone power next to an axis", () => {
    const result = grid("right minus one axis 175");
    const cell = result["right.sphere"];
    expect(cell.status).toBe("needs choice");
    if (cell.status !== "needs choice") return;
    const updated = applyChoice(result, cell.options[1]);
    expect(valueOf(updated["right.cylinder"])).toBe(-1);
    expect(updated["right.sphere"].status).toBe("missing");
    expect(check(updated)).toMatchObject([{ level: "blocked", field: "right.sphere" }]);
  });

  it.each([["15", "50"], ["13", "30"], ["17", "70"], ["90", "100"]])("isolates axis disagreement %s/%s", (one, two) => {
    const input = clean.replace("axis five", "axis " + one);
    const result = grid(input, [input.replace("axis " + one, "axis " + two)]);
    expect(result["left.axis"]).toMatchObject({ status: "needs choice", options: [
      { label: one }, { label: two },
    ] });
    expect(valueOf(result["right.axis"])).toBe(175);
  });

  it("isolates a power disagreement", () => {
    const result = grid("right sphere minus 1.75", ["right sphere minus 7.5"]);
    expect(result["right.sphere"]).toMatchObject({ status: "needs choice", options: [
      { label: "-1.75" }, { label: "-7.50" },
    ] });
  });

  it("treats corrections as sparse patches and keeps signed axes for validation", () => {
    expect(Object.keys(parseTranscript("left axis ten").patch)).toEqual(["left.axis"]);
    expect(Object.keys(parseTranscript("right sphere minus two fifty").patch)).toEqual(["right.sphere"]);
    expect(Object.keys(parseTranscript("add plus two").patch)).toEqual(["right.add", "left.add"]);
    for (const invalid of ["0", "181", "-175", "15.5"]) {
      expect(check(grid("right sphere plano axis " + invalid))).toContainEqual(expect.objectContaining({ level: "blocked", field: "right.axis" }));
    }
  });

  it("warns about quarter steps and treats axes modulo 180", () => {
    const prev = grid(clean);
    const draft = grid(clean.replace("minus two twenty-five", "-2.30").replace("axis one seventy-five", "axis five"));
    const issues = check(draft, prev);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: "warning", field: "right.sphere", options: [{ label: "-2.25" }, { label: "-2.50" }] });
  });

  it.each([
    ["right sphere -21 cylinder -7 axis 90", "right.sphere"],
    ["right sphere -21 cylinder -7 axis 90", "right.cylinder"],
    ["left sphere plano add +4", "left.add"],
    ["right sphere plano axis 90", "right.axis"],
    ["right sphere plano left sphere -3", "left.sphere"],
    ["right sphere plano add +2 left sphere plano add +3", "left.add"],
  ])("warns about %s on %s", (text, field) => {
    expect(check(grid(text))).toContainEqual(expect.objectContaining({ level: "warning", field: field as Field }));
  });
});
