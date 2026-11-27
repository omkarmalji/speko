import { describe, expect, it, vi } from "vitest";
import { command } from "./parser";
import { VoiceFlow, type VoiceProvider } from "./voice";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function harness() {
  const sessions: { finish(text: string, error?: string): void; abort(): void; interim(text: string): void }[] = [];
  const playback = deferred<boolean>();
  const cancel = vi.fn(() => playback.resolve(false));
  const speak = vi.fn(() => ({ ended: playback.promise, cancel }));
  const result = vi.fn();
  const error = vi.fn();
  const interim = vi.fn();
  const provider: VoiceProvider = {
    available: true,
    canSpeak: true,
    listen(_language, reportInterim) {
      const closed = deferred<{ text: string; alternatives: string[]; error?: string }>();
      const abort = vi.fn();
      sessions.push({
        finish: (text, error) => closed.resolve({ text, alternatives: [], error }),
        abort,
        interim: reportInterim,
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
    const reading = flow.read("Say theek hai to confirm, or say a correction.", "en-IN", true);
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
    sessions[1].finish("theek hai");
    await vi.waitFor(() => expect(result).toHaveBeenCalledWith("theek hai", []));
    expect(states).toEqual(["listening", "reading back", "awaiting answer", "listening", "checking"]);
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

  it("does not rearm when playback fails or the user cancels it", async () => {
    const first = harness();
    const failed = first.flow.read("Test", "en-IN", true);
    first.playback.resolve(false);
    await failed;
    expect(first.error).toHaveBeenCalledWith("playback");
    expect(first.sessions).toHaveLength(0);

    const second = harness();
    const cancelled = second.flow.read("Test", "en-IN", true);
    second.flow.reset();
    await cancelled;
    expect(second.flow.state).toBe("idle");
    expect(second.sessions).toHaveLength(0);
  });
});
