import { type FormEvent, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { check } from "../lib/checks";
import { command, parseCell, parseTranscript, spokenEye } from "../lib/parser";
import { type Choice, type Eye, type Field, type Grid, applyChoice, emptyGrid, eyeFields, fields, missing, valueOf } from "../lib/prescription";
import { formatPrompt, readFields } from "../lib/readback";
import { type Customer, type RecordEntry, normalizePhone, previousFor, sampleCustomers, samples, savePrescription } from "../lib/samples";
import { isCorrection, isNumberWord, isSign, readNumber, tokenize } from "../lib/speech-numbers";
import { VoiceFlow, type VoiceLanguage, type VoiceState, browserVoice, preloadClips, readbackVoices, unlockAudio } from "../lib/voice";
import { phrases, readbackClips } from "../lib/voice-clips";
import { type Lab, type Order, defaultLab } from "./counter";

type Desk = {
  customer: Customer;
  previous?: RecordEntry;
  grid: Grid;
  history: Grid[];
  changed: Field[];
  assumedEyes: boolean;
  reviewing?: boolean;
  order?: Order;
};
type Draft = Partial<Record<Field, string>>;
type Target = "name" | "phone" | "test";
const noSubscription = () => () => {};
const noVoiceDuringRender = () => false;
const hasBrowserVoice = () => browserVoice().available;
const focusPage = () => requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus());

export function gridHasSphere(grid: Grid) {
  return valueOf(grid["right.sphere"]) !== undefined || valueOf(grid["left.sphere"]) !== undefined;
}

export function useSpeko() {
  const [desk, setDesk] = useState<Desk>();
  const current = useRef<Desk | undefined>(undefined);
  const [lab, setLab] = useState<Lab>(defaultLab);
  const [drafts, setDrafts] = useState<Draft>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [setupError, setSetupError] = useState("");
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const [voice, setVoice] = useState<VoiceState>("idle");
  const [live, setLive] = useState("");
  const [transcript, setTranscript] = useState("");
  const [dictation, setDictation] = useState("");
  const [notice, setNotice] = useState("");
  const [review, setReview] = useState("");
  const [playing, setPlaying] = useState<number>();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const inputTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const typed = useRef({ next: "", applied: "", base: undefined as Grid | undefined, keys: [] as Field[] });
  const asked = useRef<Field | undefined>(undefined);
  const activeEye = useRef<Eye | undefined>(undefined);
  const machine = useRef<VoiceFlow | undefined>(undefined);
  const voiceTarget = useRef<Target>("test");
  const supportsVoice = useSyncExternalStore(noSubscription, hasBrowserVoice, noVoiceDuringRender);

  function update(next?: Desk) {
    current.current = next;
    setDesk(next);
  }

  function stopTyping(reset = false) {
    clearTimeout(inputTimer.current);
    if (reset) typed.current = { next: "", applied: "", base: undefined, keys: [] };
  }

  function begin(customer: Customer) {
    machine.current?.reset();
    voiceTarget.current = "test";
    stopTyping(true);
    setDictation("");
    setTranscript("");
    setNotice("");
    setReview("");
    setDrafts({});
    setPlaying(undefined);
    setLab(defaultLab);
    asked.current = undefined;
    activeEye.current = undefined;
    update({ customer, previous: previousFor(customer), grid: emptyGrid(), history: [], changed: [], assumedEyes: false });
    preloadClips(Object.keys(phrases), voiceURI);
    focusPage();
  }

  function startDemo() {
    setSetupError("");
    begin({ name: name.trim() || "Demo patient", phone: "" });
  }

  /** Sends a demo-script line as if it was spoken, for testers without a working mic. */
  function say(text: string) {
    flushDictation(true);
    receive(text, [], "guide");
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanPhone = normalizePhone(phone);
    if (!name.trim() || (phone.trim() && !/^[6-9]\d{9}$/.test(cleanPhone))) {
      setSetupError(!name.trim() ? "Enter the patient’s name." : "Enter a valid Indian mobile number or leave it blank.");
      return;
    }
    setSetupError("");
    begin({ name: name.trim(), phone: cleanPhone });
  }

  function newTest() {
    machine.current?.reset();
    stopTyping(true);
    setName("");
    setPhone("");
    setSetupError("");
    setPlaying(undefined);
    update();
    focusPage();
  }

  function replaceGrid(prev: Desk, grid: Grid, changed: Field[], assumedEyes = prev.assumedEyes, history = [...prev.history.slice(-39), prev.grid]) {
    const next = { ...prev, grid, changed, assumedEyes, history, reviewing: false, order: undefined };
    update(next);
    if (changed.length) {
      setDrafts(previous => Object.fromEntries(Object.entries(previous).filter(([field]) => !changed.includes(field as Field))));
    }
    return next;
  }

  function read(next = current.current, rearm = machine.current?.state === "listening") {
    if (!next || next.order) return;
    if (!fields.some(field => next.grid[field].status !== "missing")) {
      setNotice("Dictate or enter a value before review.");
      return;
    }
    const issues = check(next.grid, next.previous?.grid);
    const blocker = issues.find(issue => issue.level === "blocked");
    const warnings = issues.filter(issue => issue.level === "warning");
    const issue = blocker ?? warnings.find(issue => issue.options?.length);
    asked.current = issue?.field;
    const reading = readFields(next.grid, undefined, next.assumedEyes);
    const messages = (blocker ? [blocker] : warnings).map(issue => formatPrompt(issue.text, issue.field));
    const spoken = [
      reading && reading + ".",
      ...new Set(messages),
      blocker ? "Please correct the marked field." : "Check these values, then save the prescription.",
    ].filter(Boolean).join(" ");
    update({ ...next, reviewing: true });
    setNotice(blocker?.text ?? "Review the values. Say “Save prescription” when ready.");
    setReview(spoken);
    const clips = readbackClips(next.grid, { assumedEyes: next.assumedEyes, blocked: Boolean(blocker), warnings: warnings.length > 0 });
    void machine.current?.read(spoken, language, rearm, voiceURI, clips);
  }

  function confirm() {
    flushDictation(false);
    const desk = current.current;
    if (!desk || desk.order) return;
    const issues = check(desk.grid, desk.previous?.grid);
    if (!desk.reviewing) {
      setNotice("Say “Review prescription” before saving.");
      return;
    }
    if (issues.some(issue => issue.level === "blocked") || !gridHasSphere(desk.grid)) {
      setNotice("Resolve the required fields before confirming.");
      return;
    }
    machine.current?.reset("confirmed");
    asked.current = undefined;
    const date = new Date().toISOString();
    const saved = savePrescription(desk.customer, { grid: desk.grid, date });
    const id = "SP-" + crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0").toUpperCase();
    update({ ...desk, order: { id, date, saved, warnings: issues } });
    focusPage();
  }

  function undo() {
    const desk = current.current;
    if (!desk || !desk.history.length) {
      setNotice("Nothing to undo.");
      return;
    }
    stopTyping(true);
    setDictation("");
    const grid = desk.history.at(-1)!;
    const changed = fields.filter(field => desk.grid[field] !== grid[field]);
    replaceGrid(desk, grid, changed, desk.assumedEyes, desk.history.slice(0, -1));
    setReview("");
    setNotice("Last grid change undone.");
  }

  function choose(option: Choice) {
    const desk = current.current;
    if (!desk || desk.order) return;
    stopTyping(true);
    setDictation("");
    const next = replaceGrid(desk, applyChoice(desk.grid, option), fields.filter(field => field in option.patch));
    asked.current = undefined;
    setReview("");
    setNotice(next.changed.length ? "Updated. Continue dictating or review the prescription." : "");
  }

  function receive(text: string, alternatives: string[], source: "mic" | "sample" | "typed" | "guide") {
    const desk = current.current;
    if (!desk || desk.order) return;
    if (source !== "typed") stopTyping(true);
    if (source === "mic") setDictation("");
    const action = source === "sample" ? undefined : command(text);
    setTranscript(text);
    setNotice("");
    if (action === "acknowledge") {
      setNotice(desk.reviewing ? "Ready for corrections. Say “Save prescription” when done." : "Keep dictating. Say “Review prescription” when done.");
      return;
    }
    if (action === "save") {
      if (alternatives.some(alternative => command(alternative) !== "save")) setNotice("Save command was unclear. Use the Save prescription button.");
      else confirm();
      return;
    }
    if (action === "review" || action === "repeat") { read(desk, source === "mic" ? true : undefined); return; }
    if (action === "undo") { undo(); return; }
    if (action === "clear right" || action === "clear left") {
      const eye = action === "clear right" ? "right" : "left";
      const changed = eyeFields.map(field => `${eye}.${field}` as const);
      const grid = { ...desk.grid };
      changed.forEach(field => { grid[field] = missing(); });
      replaceGrid(desk, grid, changed);
      asked.current = undefined;
      setReview("");
      setNotice((eye === "right" ? "Right" : "Left") + " eye cleared.");
      return;
    }

    const target = source === "sample" ? undefined : asked.current;
    const words = tokenize(text).filter(word => ![",", ".", ";"].includes(word));
    const pending = target ? desk.grid[target] : undefined;
    const placement = pending?.status === "needs choice" && pending.options.some(option => /^(Sphere|Cylinder) /.test(option.label));
    if (target && pending?.status === "needs choice") {
      const signAnswer = words.length === 1 && isSign(words[0]);
      if (signAnswer && !placement && alternatives.every(alternative => {
        const tokens = tokenize(alternative).filter(word => ![",", ".", ";"].includes(word));
        return tokens.length === 1 && isSign(tokens[0]) && ["-", "minus"].includes(tokens[0]) === ["-", "minus"].includes(words[0]);
      })) {
        const negative = ["-", "minus"].includes(words[0]);
        const options = pending.options.filter(option => typeof option.patch[target] === "number" && (option.patch[target]! < 0) === negative);
        if (options.length === 1) { choose(options[0]); return; }
      }
      if (placement) {
        const choices = pending.options.filter(option => option.label.toLowerCase().startsWith(words[0] + " "));
        if (words.length === 1 && !alternatives.length && choices.length === 1) { choose(choices[0]); return; }
        if (words.every(word => isNumberWord(word) || isSign(word) || isCorrection(word))) {
          setNotice("Name the sphere or cylinder, or pick an option.");
          return;
        }
      }
    }

    const eye = spokenEye(text);
    const answering = desk.reviewing && target && target !== "pd";
    const continuation = source !== "sample" && !eye && !answering &&
      /^(?:sphere|sph|cylinder|cyl|axis)\b/.test(words.join(" ")) ? activeEye.current : undefined;
    const prefix = (line: string) => continuation && !spokenEye(line) ? continuation + " " + line : line;
    const result = parseTranscript(prefix(text), alternatives.map(prefix), target);
    if (eye) activeEye.current = eye;
    const changed = fields.filter(field => result.patch[field]?.status !== "missing" && field in result.patch);
    if (placement && target && !changed.includes(target) &&
        changed.includes(target.startsWith("right.") ? "right.cylinder" : "left.cylinder")) {
      result.patch[target] = missing();
      changed.push(target);
    }
    const entry = typed.current;
    if (source === "typed" && target && words.length && changed.length === 1 && changed[0] === target &&
      words.every(word => isNumberWord(word) || isSign(word)) && !entry.keys.includes(target)) {
      entry.base = undefined;
      entry.keys = [];
    }
    const revising = source === "typed" && entry.base;
    if (!changed.length && !revising) {
      if (text.trim()) setNotice("No prescription values caught. Repeat the side or enter a value.");
      return;
    }
    const grid = { ...desk.grid };
    if (revising) entry.keys.forEach(field => { grid[field] = revising[field]; });
    for (const field of changed) grid[field] = result.patch[field]!;
    const corrected = [...new Set([...(revising ? entry.keys : []), ...changed])];
    const next = replaceGrid(desk, grid, corrected, desk.assumedEyes || result.assumedEyes, revising ? desk.history : undefined);
    if (source === "typed") {
      entry.base ||= desk.grid;
      entry.keys = changed;
    }
    const blocked = check(next.grid, next.previous?.grid).find(issue => issue.level === "blocked");
    asked.current = blocked?.options?.length ? blocked.field : undefined;
    setReview("");
    setNotice(blocked?.text ?? "");
  }

  function flushDictation(clear: boolean) {
    stopTyping();
    const entry = typed.current;
    if (entry.next !== entry.applied) {
      entry.applied = entry.next;
      if (entry.next.trim() || entry.base) receive(entry.next, [], "typed");
    }
    if (clear) {
      stopTyping(true);
      setDictation("");
    }
  }

  function pasteDictation(text: string) {
    flushDictation(true);
    machine.current?.reset();
    receive(text, [], "typed");
    stopTyping(true);
  }

  function onDictation(text: string) {
    stopTyping();
    machine.current?.reset();
    typed.current.next = text;
    setDictation(text);
    inputTimer.current = setTimeout(() => flushDictation(false), 900);
  }

  function editField(field: Field, input: string) {
    stopTyping(true);
    setDictation("");
    machine.current?.reset();
    asked.current = undefined;
    const desk = current.current;
    if (!desk) return;
    const parsed = parseCell(field, input.trim(), false);
    const next = replaceGrid(desk, { ...desk.grid, [field]: parsed }, [field]);
    setDrafts(drafts => ({ ...drafts, [field]: input }));
    setReview("");
    setNotice("");
    const issue = check(next.grid, next.previous?.grid).find(issue => issue.level === "blocked" || issue.options?.length);
    asked.current = issue?.field;
  }

  function sample(index: number) {
    const desk = current.current;
    const entered = desk?.customer.name || name.trim();
    begin(entered ? { name: entered, phone: "", sample: true } : sampleCustomers[index]);
    setPlaying(index);
    const { text, alternatives } = samples[index];
    receive(text, [...alternatives], "sample");
  }

  function toggleMic(target: Target) {
    const flow = machine.current;
    if (!flow) return;
    if (flow.state === "reading back" && target === "test") {
      flow.reset();
      void flow.listen(language, true);
      return;
    }
    if (flow.state === "listening" || flow.state === "reading back") {
      flow.reset("awaiting answer");
      return;
    }
    voiceTarget.current = target;
    setNotice("");
    setSetupError("");
    if (target === "test") flushDictation(false);
    void flow.listen(language, target === "test");
  }

  function editTest() {
    if (!current.current) return;
    machine.current?.reset();
    stopTyping(true);
    setReview("");
    setDictation("");
    setNotice("Review and confirm any changes.");
    update({ ...current.current, reviewing: false, order: undefined });
    focusPage();
  }

  const onResult = useEffectEvent((text: string, alternatives: string[]) => {
    if (voiceTarget.current === "name") {
      setName(text.trim().replace(/[.!?]+$/, ""));
      machine.current?.reset();
    } else if (voiceTarget.current === "phone") {
      const words = tokenize(text).filter(word => ![",", ".", ";"].includes(word));
      const digits = words.map(word => /^\d+$/.test(word) ? word : readNumber([word], "pd")?.value)
        .filter(value => value !== undefined).join("");
      const normalized = normalizePhone(digits);
      if (/^[6-9]\d{9}$/.test(normalized)) setPhone(normalized);
      else setSetupError("Say the mobile number one digit at a time, or type it.");
      machine.current?.reset();
    } else {
      receive(text, alternatives, "mic");
    }
  });
  const onVoiceError = useEffectEvent((error: string) => {
    const fallback = ["unsupported", "not-allowed", "service-not-allowed", "audio-capture", "network", "unavailable"].includes(error);
    const side = asked.current?.split(".")[0];
    const text = error === "playback" ? "Audio read-back unavailable. Review the values on screen." : fallback
      ? "Mic unavailable. Use Wispr Flow or type the values."
      : error === "listening-timeout" ? "No speech detected. Start the mic again or use Wispr Flow."
      : side === "right" || side === "left" ? `Didn’t catch that. Please repeat the ${side} side.`
        : "Didn’t catch that. Tap the mic to repeat.";
    if (voiceTarget.current === "test") setNotice(text);
    else setSetupError(fallback ? "Mic unavailable. Use dictation or type the customer details." : text);
  });

  useEffect(() => {
    const flow = new VoiceFlow(browserVoice(), {
      state: setVoice,
      interim: setLive,
      result: (text, alternatives) => onResult(text, alternatives),
      error: error => onVoiceError(error),
    });
    const synth = window.speechSynthesis;
    const refreshVoices = () => setVoices(readbackVoices(synth));
    const frame = requestAnimationFrame(refreshVoices);
    const pauseInBackground = () => { if (document.hidden) flow.reset(); };
    synth?.addEventListener("voiceschanged", refreshVoices);
    document.addEventListener("pointerdown", unlockAudio);
    document.addEventListener("keydown", unlockAudio);
    document.addEventListener("visibilitychange", pauseInBackground);
    machine.current = flow;
    return () => {
      flow.reset();
      machine.current = undefined;
      clearTimeout(inputTimer.current);
      cancelAnimationFrame(frame);
      synth?.removeEventListener("voiceschanged", refreshVoices);
      document.removeEventListener("pointerdown", unlockAudio);
      document.removeEventListener("keydown", unlockAudio);
      document.removeEventListener("visibilitychange", pauseInBackground);
    };
  }, []);

  return {
    desk, lab, setLab, drafts, name, setName, phone, setPhone, setupError, setSetupError, language,
    changeLanguage(next: VoiceLanguage) { machine.current?.reset(); setLanguage(next); },
    pauseVoice() { machine.current?.reset(); },
    reviewPrescription() { flushDictation(true); read(); },
    voice, live, transcript, dictation, notice, review, playing, supportsVoice, voices, voiceURI, setVoiceURI,
    previewVoice() { void machine.current?.read(phrases.preview, language, machine.current.state === "listening", voiceURI, ["preview"]); },
    start, startDemo, say, newTest, read, confirm, undo, choose, flushDictation, pasteDictation, onDictation, editField, sample, toggleMic, editTest,
    finishField(field: Field) { setDrafts(previous => ({ ...previous, [field]: undefined })); },
  };
}
