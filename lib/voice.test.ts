import { describe, expect, it, vi } from "vitest";
import { command } from "./parser";
import { VoiceFlow, type VoiceProvider, speechChunks, voiceScore } from "./voice";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function harness() {
  const sessions: { finish(text: string, error?: string): void; abort(): void; interim(text: string): void; turn(text: string): void }[] = [];
  const playback = deferred<boolean>();
  const cancel = vi.fn(() => playback.resolve(false));
  const speak = vi.fn(() => ({ ended: playback.promise, cancel }));
  const result = vi.fn();
  const error = vi.fn();
  const interim = vi.fn();
  const provider: VoiceProvider = {
    available: true,
    canSpeak: true,
    listen(_language, reportInterim, reportTurn) {
      const closed = deferred<{ text: string; alternatives: string[]; error?: string }>();
      const abort = vi.fn();
      sessions.push({
        finish: (text, error) => closed.resolve({ text, alternatives: [], error }),
        abort,
        interim: reportInterim,
        turn: text => reportTurn?.({ text, alternatives: [] }),
      });
      return { closed: closed.promise, abort };
    },
    speak,
  };
  const states: string[] = [];
  const flow = new VoiceFlow(provider, { state: state => states.push(state), result, error, interim }, 0);
  return { flow, sessions, playback, speak, result, error, interim, states };
}

describe("voice turn-taking", () => {
  it("waits for the mic to close, rejects its stale callbacks, and rearms after playback", async () => {
    const { flow, sessions, playback, speak, result, interim, states } = harness();
    const listening = flow.listen("en-IN");
    await vi.waitFor(() => expect(sessions).toHaveLength(1));
    const reading = flow.read("Check these values, then save the prescription.", "en-IN", true);
    expect(sessions[0].abort).toHaveBeenCalledOnce();
    expect(speak).not.toHaveBeenCalled();

    sessions[0].interim("theek hai");
    expect(interim).not.toHaveBeenCalledWith("theek hai");
    sessions[0].finish("theek hai");
    await listening;
    await vi.waitFor(() => expect(speak).toHaveBeenCalledOnce());
    expect(result).not.toHaveBeenCalled();
    expect(sessions).toHaveLength(1);
    expect(command("Say theek hai to confirm, or say a correction.")).toBeUndefined();

    playback.resolve(true);
    await reading;
    await vi.waitFor(() => expect(sessions).toHaveLength(2));
    sessions[1].turn("theek hai");
    await vi.waitFor(() => expect(result).toHaveBeenCalledWith("theek hai", []));
    expect(states).toEqual(["listening", "reading back", "awaiting answer", "listening"]);
  });

  it("delivers multiple utterances without closing the open microphone", async () => {
    const { flow, result, sessions } = harness();
    const listening = flow.listen("en-IN", true);
    await vi.waitFor(() => expect(sessions).toHaveLength(1));
    sessions[0].turn("Right sphere minus two");
    sessions[0].turn("Theek hai");
    sessions[0].turn("Left sphere minus three");
    expect(result.mock.calls.map(call => call[0])).toEqual(["Right sphere minus two", "Theek hai", "Left sphere minus three"]);
    expect(flow.state).toBe("listening");
    sessions[0].finish("");
    await listening;
    await vi.waitFor(() => expect(sessions).toHaveLength(2));
    flow.reset();
    sessions[1].turn("save prescription");
    expect(result).toHaveBeenCalledTimes(3);
  });

  it("recovers from silence and denied permission without opening another mic", async () => {
    const { flow, sessions, error } = harness();
    const first = flow.listen("hi-IN");
    await vi.waitFor(() => expect(sessions).toHaveLength(1));
    sessions[0].finish("");
    await first;
    expect(error).toHaveBeenLastCalledWith("no-speech");
    expect(flow.state).toBe("awaiting answer");

    const second = flow.listen("hi-IN");
    void flow.listen("hi-IN");
    await vi.waitFor(() => expect(sessions).toHaveLength(2));
    sessions[1].finish("", "not-allowed");
    await second;
    expect(error).toHaveBeenLastCalledWith("not-allowed");
    expect(sessions).toHaveLength(2);
  });

  it("rearms after a playback error but stays off when the user cancels it", async () => {
    const first = harness();
    const failed = first.flow.read("Test", "en-IN", true);
    first.playback.resolve(false);
    await failed;
    expect(first.error).toHaveBeenCalledWith("playback");
    await vi.waitFor(() => expect(first.sessions).toHaveLength(1));

    const second = harness();
    const cancelled = second.flow.read("Test", "en-IN", true);
    second.flow.reset();
    await cancelled;
    expect(second.flow.state).toBe("idle");
    expect(second.sessions).toHaveLength(0);
  });
});

describe("read-back voice choice", () => {
  const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false });

  it("prefers cloud and neural voices over old desktop voices", () => {
    const ranked = [
      voice("Microsoft Heera - English (India)", "en-IN"),
      voice("Google UK English Female", "en-GB", false),
      voice("Microsoft Neerja Online (Natural) - English (India)", "en-IN", false),
      voice("Zarvox", "en-US"),
    ].sort((a, b) => voiceScore(b) - voiceScore(a)).map(item => item.name);
    expect(ranked).toEqual([
      "Microsoft Neerja Online (Natural) - English (India)",
      "Google UK English Female",
      "Microsoft Heera - English (India)",
      "Zarvox",
    ]);
  });

  it("splits long read-backs into sentence-sized utterances", () => {
    const text = "Right eye. Sphere minus two point two five, cylinder minus point seven five, axis ninety. Left eye. Sphere minus one point five, cylinder minus point five, axis one hundred five. Pupillary distance sixty two. Check these values, then save the prescription.";
    const chunks = speechChunks(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(chunk => chunk.length <= 160)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });
});
