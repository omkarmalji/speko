import { clipBase, clipVersion } from "./voice-clips";
export type VoiceState = "idle" | "listening" | "checking" | "reading back" | "awaiting answer" | "confirmed";
export type VoiceLanguage = "en-IN" | "hi-IN";
type Capture = { text: string; alternatives: string[]; error?: string };
type Session = { closed: Promise<Capture>; abort(): void };
type Playback = { ended: Promise<boolean>; cancel(): void };

export interface VoiceProvider {
  available: boolean;
  canSpeak: boolean;
  listen(language: VoiceLanguage, interim: (text: string) => void, turn?: (result: Capture) => void): Session;
  speak(text: string, voiceURI?: string, clips?: string[]): Playback;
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

  async read(text: string, language: VoiceLanguage, rearm: boolean, voiceURI?: string, clips?: string[]) {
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
        const playback = this.provider.speak(text, voiceURI, clips);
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
    speak(text, voiceURI, clips) {
      const pack = naturalPack(voiceURI);
      if (pack && clips?.length) return withFallback(playClips(pack, clips), () => this.speak(text, systemVoiceOnly(voiceURI)));
      const voices = readbackVoices(synthesis);
      const voice = voices.find(option => option.voiceURI === voiceURI) ?? voices[0];
      // Chrome stops network voices after roughly 15 seconds, so queue one utterance per sentence.
      const parts = speechChunks(text);
      let settle: (value: boolean) => void = () => {};
      const timer: { watchdog?: ReturnType<typeof setTimeout> } = {};
      const ended = new Promise<boolean>(resolve => {
        settle = value => { clearTimeout(timer.watchdog); resolve(value); };
      });
      synthesis.cancel();
      if (synthesis.paused) synthesis.resume();
      parts.forEach((part, index) => {
        const utterance = new SpeechSynthesisUtterance(part);
        utterance.lang = voice?.lang ?? "en-IN";
        if (voice) utterance.voice = voice;
        utterance.rate = 0.95;
        utterance.pitch = 1;
        if (index === parts.length - 1) utterance.onend = () => settle(true);
        utterance.onerror = event => { if (event.error !== "interrupted" && event.error !== "canceled") settle(false); };
        synthesis.speak(utterance);
      });
      // Some browsers drop the end event. Do not leave the mic paused forever.
      timer.watchdog = setTimeout(() => settle(true), text.length * 90 + 6000);
      return { ended, cancel: () => { synthesis.cancel(); settle(false); } };
    },
  };
}

/** Natural packs are recorded clips under /voice/<pack>/. "" means the default pack. */
export const naturalVoices = [
  { id: "natural:heart", pack: "heart", name: "Speko natural voice (recommended)", short: "Natural" },
  { id: "natural:alpha", pack: "alpha", name: "Speko natural voice, Indian accent", short: "Natural, Indian accent" },
] as const;

function naturalPack(voiceURI = "") {
  if (!voiceURI) return naturalVoices[0].pack;
  return naturalVoices.find(voice => voice.id === voiceURI)?.pack;
}
const systemVoiceOnly = (voiceURI = "") => naturalPack(voiceURI) ? "system:auto" : voiceURI;

let audio: AudioContext | undefined;
const buffers = new Map<string, Promise<AudioBuffer>>();
function context() {
  audio ??= new AudioContext();
  return audio;
}

/** Call from a tap or key press so mobile browsers allow later playback started by voice commands. */
export function unlockAudio() {
  try {
    const ctx = context();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    // Web Audio unavailable: read-back falls back to speech synthesis.
  }
}

function loadClip(pack: string, id: string) {
  const key = pack + "/" + id;
  let buffer = buffers.get(key);
  if (!buffer) {
    buffer = fetch(`${clipBase}${key}.mp3?v=${clipVersion}`)
      .then(response => { if (!response.ok) throw Error(response.statusText); return response.arrayBuffer(); })
      .then(data => context().decodeAudioData(data));
    buffer.catch(() => buffers.delete(key));
    buffers.set(key, buffer);
  }
  return buffer;
}

export function preloadClips(ids: string[], voiceURI?: string) {
  const pack = naturalPack(voiceURI);
  if (pack) ids.forEach(id => void loadClip(pack, id).catch(() => {}));
}

const pause = (id: string, next?: string) =>
  next === undefined ? 0 : /_eye$|_none$|assumed/.test(id) ? 0.12 : phrasesAfter.has(next) ? 0.38 : 0.1;
const phrasesAfter = new Set(["check_save", "see_screen", "correct", "left_eye", "left_none"]);

type ClipPlayback = Playback & { started: Promise<boolean> };
function playClips(pack: string, ids: string[]): ClipPlayback {
  let cancelled = false;
  const sources: AudioBufferSourceNode[] = [];
  let settle: (value: boolean) => void = () => {};
  let begin: (value: boolean) => void = () => {};
  const ended = new Promise<boolean>(resolve => { settle = resolve; });
  const started = new Promise<boolean>(resolve => { begin = resolve; });
  void (async () => {
    try {
      const decoded = await Promise.all(ids.map(id => loadClip(pack, id)));
      const ctx = context();
      if (ctx.state === "suspended") await ctx.resume();
      if (cancelled) return begin(true);
      if (ctx.state !== "running") throw Error("Audio locked");
      let at = ctx.currentTime + 0.05;
      decoded.forEach((buffer, index) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(at);
        sources.push(source);
        at += buffer.duration + pause(ids[index], ids[index + 1]);
        if (index === decoded.length - 1) source.onended = () => settle(true);
      });
      begin(true);
    } catch {
      begin(false);
    }
  })();
  return {
    ended, started,
    cancel() {
      cancelled = true;
      sources.forEach(source => { try { source.stop(); } catch { /* already stopped */ } });
      settle(false);
    },
  };
}

/** If the clips cannot load or play, speak the same text with the device voice instead. */
function withFallback(clips: ClipPlayback, fallback: () => Playback): Playback {
  let active: Playback = clips;
  let cancelled = false;
  const ended = clips.started.then(ok => {
    if (ok || cancelled) return clips.ended;
    active = fallback();
    return active.ended;
  });
  return { ended, cancel() { cancelled = true; clips.cancel(); active.cancel(); } };
}

export function speechChunks(text: string, limit = 160) {
  const chunks: string[] = [];
  for (const sentence of text.split(/(?<=[.?!])\s+/).map(part => part.trim()).filter(Boolean)) {
    const last = chunks.at(-1);
    if (last && last.length + sentence.length + 1 <= limit) chunks[chunks.length - 1] = last + " " + sentence;
    else chunks.push(sentence);
  }
  return chunks.length ? chunks : [text];
}

const novelty = /espeak|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley/i;

/** Higher is more natural. Cloud and neural voices beat old on-device desktop voices. */
export function voiceScore(voice: Pick<SpeechSynthesisVoice, "name" | "lang" | "localService" | "default">) {
  const lang = voice.lang.toLowerCase().replace("_", "-");
  let score = 0;
  if (/natural|neural|online|premium|enhanced|wavenet|studio/i.test(voice.name)) score += 10;
  if (/^google\b/i.test(voice.name)) score += 8;
  if (!voice.localService) score += 4;
  if (/^microsoft\b/i.test(voice.name) && !/online|natural/i.test(voice.name)) score -= 4;
  if (novelty.test(voice.name)) score -= 20;
  if (lang === "en-in") score += 3;
  else if (lang === "en-gb" || lang === "en-us") score += 1;
  if (voice.default) score += 1;
  return score;
}

export function readbackVoices(synthesis = window.speechSynthesis) {
  return (synthesis?.getVoices() ?? []).filter(voice => /^en\b/i.test(voice.lang))
    .sort((a, b) => voiceScore(b) - voiceScore(a));
}
