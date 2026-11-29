import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTranscript } from "./parser";
import { emptyGrid } from "./prescription";
import { allClips, numberWords, readbackClips } from "./voice-clips";

const grid = (text: string) => ({ ...emptyGrid(), ...parseTranscript(text).patch });

describe("natural voice clips", () => {
  it("spells numbers the way the read-back says them", () => {
    expect(numberWords(5)).toBe("five");
    expect(numberWords(62)).toBe("sixty-two");
    expect(numberWords(105)).toBe("one hundred five");
    expect(numberWords(180)).toBe("one hundred eighty");
  });

  it("builds the demo read-back from recorded clips", () => {
    const demo = grid("Right sphere -2.25 cylinder -0.75 axis 90. Left sphere -1.5 cylinder -0.5 axis 105.");
    expect(readbackClips(demo)).toEqual([
      "right_eye", "sphere_m2.25", "cylinder_m0.75", "axis_90",
      "left_eye", "sphere_m1.50", "cylinder_m0.50", "axis_105",
      "check_save",
    ]);
  });

  it("covers every clip a read-back can ask for", () => {
    const clips = allClips();
    const full = grid("Right sphere +4.75 cylinder -6 axis 180 add +3.5. Left sphere 0 cylinder +0.25 axis 1 add +0.75. PD 64.");
    const sequence = readbackClips(full, { assumedEyes: true, warnings: true })!;
    expect(sequence.filter(id => !(id in clips))).toEqual([]);
    expect(readbackClips(emptyGrid(), { blocked: true })).toEqual(["right_none", "left_none", "correct"]);
  });

  it("falls back to the device voice for values outside the clip set", () => {
    expect(readbackClips(grid("Right sphere -2.30 cylinder -0.75 axis 90."))).toBeUndefined();
  });

  it("ships an MP3 for every clip in each pack", () => {
    const missing = ["heart", "alpha"].flatMap(pack =>
      Object.keys(allClips()).filter(id => !existsSync(`public/voice/${pack}/${id}.mp3`)).map(id => pack + "/" + id));
    expect(missing).toEqual([]);
  });
});
