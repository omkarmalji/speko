export type VoiceState = "idle" | "listening" | "checking" | "reading back" | "awaiting answer" | "confirmed";
export type VoiceLanguage = "en-IN" | "hi-IN";
type Capture = { text: string; alternatives: string[]; error?: string };
type Session = { closed: Promise<Capture>; abort(): void };
type Playback = { ended: Promise<boolean>; cancel(): void };

export interface VoiceProvider {
  available: boolean;
  canSpeak: boolean;
  listen(language: VoiceLanguage, interim: (text: string) => void): Session;
  speak(text: string, language: VoiceLanguage): Playback;
}

export class VoiceFlow {
  private session?: Session;
  private playback?: Playback;
  private cycle = 0;
  private quietUntil = 0;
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
    this.session?.abort();
    this.interruptPlayback();
    this.events.interim("");
    this.set(state);
  }

  async listen(language: VoiceLanguage) {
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
    try {
      session = this.provider.listen(language, text => {
        if (cycle === this.cycle && this.state === "listening") this.events.interim(text);
      });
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
    if (result.error || !result.text) {
      this.set("awaiting answer");
      this.events.error(result.error ?? "no-speech");
      return;
    }
    this.set("checking");
    this.events.result(result.text, result.alternatives);
  }

  async read(text: string, language: VoiceLanguage, rearm: boolean) {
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
        const playback = this.provider.speak(text, language);
        this.playback = playback;
        const ended = await playback.ended;
        if (cycle !== this.cycle) return;
        if (!ended) playback.cancel();
        this.playback = undefined;
        this.quietUntil = Date.now() + this.quietMs;
        if (!ended) {
          this.set("awaiting answer");
          this.events.error("playback");
          return;
        }
      } catch {
        this.set("awaiting answer");
        this.events.error("playback");
        return;
      }
    }
    this.set("awaiting answer");
    if (rearm) void this.listen(language);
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
    listen(language, interim) {
      if (!Recognizer) throw Error("Recognition unavailable");
      const recognition = new Recognizer();
      recognition.lang = language;
      recognition.maxAlternatives = 4;
      recognition.interimResults = true;
      recognition.continuous = false;
      let result: Capture = { text: "", alternatives: [] };
      let aborting = false;
      const closed = new Promise<Capture>(resolve => {
        recognition.onresult = event => {
          if (aborting) return;
          const rows = Array.from(event.results);
          const final = rows.filter(row => row.isFinal);
          const best = final.map(row => row[0].transcript);
          result = {
            text: best.join(" ").trim(),
            alternatives: final.flatMap((row, index) => Array.from(row).slice(1).map(candidate =>
              best.map((text, at) => at === index ? candidate.transcript : text).join(" ").trim())),
          };
          interim(rows.map(row => row[0].transcript).join(" ").trim());
        };
        recognition.onerror = event => { result.error = event.error; };
        recognition.onend = () => {
          recognition.onend = recognition.onerror = recognition.onresult = null;
          resolve(result);
        };
      });
      recognition.start();
      return {
        closed,
        abort() {
          if (!recognition.onend || aborting) return;
          aborting = true;
          recognition.abort();
        },
      };
    },
    speak(text, language) {
      const utterance = new SpeechSynthesisUtterance(text);
      // Prescription wording stays in English so signs and numbers retain their pronunciation.
      const available = synthesis.getVoices();
      const accent = available.find(voice => voice.lang.toLowerCase() === "en-in") ??
        available.find(voice => voice.lang.toLowerCase() === language.toLowerCase());
      utterance.lang = accent?.lang ?? "en-IN";
      if (accent) utterance.voice = accent;
      utterance.rate = 0.92;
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
