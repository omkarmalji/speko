export type VoiceState = "idle" | "listening" | "checking" | "reading back" | "awaiting answer" | "confirmed";
export type VoiceLanguage = "en-IN" | "hi-IN";
type Capture = { text: string; alternatives: string[]; error?: string };
type Session = { closed: Promise<Capture>; abort(): void };
type Playback = { ended: Promise<boolean>; cancel(): void };

export interface VoiceProvider {
  available: boolean;
  canSpeak: boolean;
  listen(language: VoiceLanguage, interim: (text: string) => void, turn?: (result: Capture) => void): Session;
  speak(text: string, voiceURI?: string): Playback;
}

export class VoiceFlow {
  private session?: Session;
  private playback?: Playback;
  private cycle = 0;
  private quietUntil = 0;
  private silentTurns = 0;
  state: VoiceState = "idle";

  constructor(
    private provider: VoiceProvider,
    private events: {
      state(state: VoiceState): void;
      interim(text: string): void;
      result(text: string, alternatives: string[]): void;
      error(error: string): void;
    },
    private quietMs = 300,
  ) {}

  private set(state: VoiceState) {
    this.state = state;
    this.events.state(state);
  }

  private interruptPlayback() {
    if (!this.playback) return;
    this.playback.cancel();
    this.playback = undefined;
    this.quietUntil = Date.now() + this.quietMs;
  }

  private async quiet() {
    const delay = this.quietUntil - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
  }

  reset(state: VoiceState = "idle") {
    this.cycle++;
    this.silentTurns = 0;
    this.session?.abort();
    this.interruptPlayback();
    this.events.interim("");
    this.set(state);
  }

  async listen(language: VoiceLanguage, continuous = false) {
    if (!this.provider.available) {
      this.events.error("unsupported");
      return;
    }
    if (this.state === "confirmed" || this.state === "reading back" || this.state === "listening") return;
    const cycle = ++this.cycle;
    this.set("listening");
    if (this.session) await this.session.closed;
    await this.quiet();
    if (cycle !== this.cycle) return;
    this.events.interim("");
    let session: Session;
    let heard = false;
    try {
      session = this.provider.listen(language, text => {
        if (cycle === this.cycle && this.state === "listening") this.events.interim(text);
      }, continuous ? result => {
        if (cycle !== this.cycle || this.state !== "listening" || !result.text) return;
        heard = true;
        this.silentTurns = 0;
        this.events.result(result.text, result.alternatives);
      } : undefined);
    } catch {
      this.set("awaiting answer");
      this.events.error("unavailable");
      return;
    }
    this.session = session;
    const result = await session.closed;
    if (this.session === session) this.session = undefined;
    if (cycle !== this.cycle) return;
    this.events.interim("");
    if (continuous && (!result.error || result.error === "no-speech")) {
      this.silentTurns = heard ? 0 : this.silentTurns + 1;
      if (this.silentTurns < 3) {
        this.quietUntil = Date.now() + this.quietMs;
        this.set("awaiting answer");
        void this.listen(language, true);
        return;
      }
    }
    if (result.error || !result.text) {
      this.set("awaiting answer");
      this.events.error(result.error ?? "no-speech");
      return;
    }
    this.set("checking");
    this.events.result(result.text, result.alternatives);
  }

  async read(text: string, language: VoiceLanguage, rearm: boolean, voiceURI?: string) {
    const cycle = ++this.cycle;
    this.interruptPlayback();
    this.set(this.provider.canSpeak ? "reading back" : "awaiting answer");
    const session = this.session;
    if (session) {
      session.abort();
      await session.closed;
    }
    if (cycle !== this.cycle) return;
    if (this.provider.canSpeak) {
      try {
        const playback = this.provider.speak(text, voiceURI);
        this.playback = playback;
        const ended = await playback.ended;
        if (cycle !== this.cycle) return;
        if (!ended) playback.cancel();
        this.playback = undefined;
        this.quietUntil = Date.now() + this.quietMs;
        if (!ended) {
          this.set("awaiting answer");
          this.events.error("playback");
          if (rearm) void this.listen(language, true);
          return;
        }
      } catch {
        this.set("awaiting answer");
        this.events.error("playback");
        if (rearm) void this.listen(language, true);
        return;
      }
    }
    this.set("awaiting answer");
    if (rearm) void this.listen(language, true);
  }
}

type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Recognition = {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};

export function browserVoice(): VoiceProvider {
  const browser = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const synthesis = window.speechSynthesis;
  return {
    available: Boolean(Recognizer) && window.isSecureContext,
    canSpeak: Boolean(synthesis) && "SpeechSynthesisUtterance" in window,
    listen(language, interim, turn) {
      if (!Recognizer) throw Error("Recognition unavailable");
      const recognition = new Recognizer();
      recognition.lang = language;
      recognition.maxAlternatives = 4;
      recognition.interimResults = true;
      recognition.continuous = Boolean(turn);
      let delivered = 0;
      let result: Capture = { text: "", alternatives: [] };
      let aborting = false;
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const watchForSpeech = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          result.error = "listening-timeout";
          recognition.abort();
        }, 30_000);
      };
      const closed = new Promise<Capture>(resolve => {
        recognition.onresult = event => {
          if (aborting) return;
          watchForSpeech();
          const rows = Array.from(event.results);
          const final = rows.filter(row => row.isFinal).slice(delivered);
          const best = final.map(row => row[0].transcript);
          result = {
            text: best.join(" ").trim(),
            alternatives: final.flatMap((row, index) => Array.from(row).slice(1).map(candidate =>
              best.map((text, at) => at === index ? candidate.transcript : text).join(" ").trim())),
          };
          const inProgress = turn ? rows.filter(row => !row.isFinal) : rows;
          interim(inProgress.map(row => row[0].transcript).join(" ").trim());
          if (turn && final.length) {
            delivered += final.length;
            const heard = result;
            result = { text: "", alternatives: [] };
            turn(heard);
          }
        };
        recognition.onerror = event => { result.error ??= event.error; };
        recognition.onend = () => {
          recognition.onend = recognition.onerror = recognition.onresult = null;
          clearTimeout(idleTimer);
          resolve(result);
        };
      });
      recognition.start();
      if (recognition.onend) watchForSpeech();
      return {
        closed,
        abort() {
          if (!recognition.onend || aborting) return;
          aborting = true;
          clearTimeout(idleTimer);
          recognition.abort();
        },
      };
    },
    speak(text, voiceURI) {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = readbackVoices(synthesis);
      const voice = voices.find(option => option.voiceURI === voiceURI) ?? voices[0];
      utterance.lang = voice?.lang ?? "en";
      if (voice) utterance.voice = voice;
      utterance.rate = 1;
      let settle: (value: boolean) => void = () => {};
      const ended = new Promise<boolean>(resolve => {
        settle = resolve;
        utterance.onend = () => resolve(true);
        utterance.onerror = () => resolve(false);
      });
      synthesis.speak(utterance);
      return { ended, cancel: () => { synthesis.cancel(); settle(false); } };
    },
  };
}

export function readbackVoices(synthesis = window.speechSynthesis) {
  const rank = (voice: SpeechSynthesisVoice) => {
    const indian = voice.lang.toLowerCase().replace("_", "-") === "en-in";
    const natural = /natural|neural|premium|enhanced|google english/i.test(voice.name);
    return (indian ? 4 : 0) + (natural ? 6 : 0) + (voice.default ? 1 : 0);
  };
  return (synthesis?.getVoices() ?? []).filter(voice => /^en\b/i.test(voice.lang))
    .sort((a, b) => rank(b) - rank(a));
}
