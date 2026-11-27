import { type FormEvent, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { check } from "../lib/checks";
import { command, parseCell, parseTranscript } from "../lib/parser";
import { type Choice, type Field, type Grid, applyChoice, emptyGrid, eyeFields, fields, missing, valueOf } from "../lib/prescription";
import { formatPrompt, readFields } from "../lib/readback";
import { type Customer, type RecordEntry, normalizePhone, previousFor, sampleCustomers, samples, savePrescription } from "../lib/samples";
import { isCorrection, isNumberWord, isSign, readNumber, tokenize } from "../lib/speech-numbers";
import { VoiceFlow, type VoiceLanguage, type VoiceState, browserVoice } from "../lib/voice";
import { type Lab, type Order, defaultLab } from "./counter";

type Desk = {
  customer: Customer;
  previous?: RecordEntry;
  grid: Grid;
  history: Grid[];
  changed: Field[];
  assumedEyes: boolean;
  order?: Order;
};
type Draft = Partial<Record<Field, string>>;
type Target = "name" | "phone" | "test";
const noSubscription = () => () => {};
const noVoiceDuringRender = () => false;
const hasBrowserVoice = () => browserVoice().available;
const instruction = "Say theek hai to confirm, or say a correction.";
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
  const inputTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const typed = useRef({ next: "", applied: "", base: undefined as Grid | undefined, keys: [] as Field[] });
  const asked = useRef<Field | undefined>(undefined);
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
    update({ customer, previous: previousFor(customer), grid: emptyGrid(), history: [], changed: [], assumedEyes: false });
    focusPage();
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanPhone = normalizePhone(phone);
    if (!name.trim() || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setSetupError("Enter a name and a valid 10-digit Indian mobile number.");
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
    const next = { ...prev, grid, changed, assumedEyes, history, order: undefined };
    update(next);
    if (changed.length) {
      setDrafts(previous => Object.fromEntries(Object.entries(previous).filter(([field]) => !changed.includes(field as Field))));
    }
    return next;
  }

  function read(next = current.current, options: { rearm?: boolean; changed?: Field[]; assumption?: boolean } = {}) {
    if (!next || next.order) return;
    const issues = check(next.grid, next.previous?.grid);
    const blocker = issues.find(issue => issue.level === "blocked");
    const warnings = issues.filter(issue => issue.level === "warning");
    const issue = blocker ?? warnings.find(issue => issue.options?.length);
    asked.current = issue?.field;
    const reading = readFields(next.grid, options.changed, options.assumption ?? (!options.changed && next.assumedEyes));
    const messages = (blocker ? [blocker] : warnings).map(issue => formatPrompt(issue.text, issue.field));
    const spoken = [
      reading && reading + ".",
      ...new Set(messages),
      blocker ? "Answer the question or use the grid." : instruction,
    ].filter(Boolean).join(" ");
    setReview(spoken);
    void machine.current?.read(spoken, language, Boolean(options.rearm));
  }

  function confirm(rearm = false) {
    flushDictation(false);
    const desk = current.current;
    if (!desk || desk.order) return;
    const issues = check(desk.grid, desk.previous?.grid);
    if (issues.some(issue => issue.level === "blocked") || !gridHasSphere(desk.grid)) {
      setNotice("Resolve the required fields before confirming.");
      read(desk, { rearm });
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

  function undo(rearm = false) {
    const desk = current.current;
    if (!desk || !desk.history.length) {
      setNotice("Nothing to undo.");
      if (rearm) machine.current?.reset("awaiting answer");
      return;
    }
    stopTyping(true);
    setDictation("");
    const grid = desk.history.at(-1)!;
    const changed = fields.filter(field => desk.grid[field] !== grid[field]);
    const next = replaceGrid(desk, grid, changed, desk.assumedEyes, desk.history.slice(0, -1));
    setNotice("Last grid change undone.");
    read(next, { rearm, changed });
  }

  function choose(option: Choice, rearm = false) {
    const desk = current.current;
    if (!desk || desk.order) return;
    stopTyping(true);
    setDictation("");
    const next = replaceGrid(desk, applyChoice(desk.grid, option), fields.filter(field => field in option.patch));
    setNotice("");
    read(next, { rearm, changed: next.changed });
  }

  function receive(text: string, alternatives: string[], source: "mic" | "sample" | "typed", speak = true) {
    const desk = current.current;
    if (!desk || desk.order) return;
    if (source !== "typed") stopTyping(true);
    if (source === "mic") setDictation("");
    const action = source === "sample" ? undefined : command(text);
    const rearm = source === "mic";
    setTranscript(text);
    setNotice("");
    if (action === "confirm") {
      if (alternatives.some(alternative => command(alternative) !== "confirm")) {
        setNotice("Confirmation was unclear. Say confirm again or use the button.");
        read(desk, { rearm });
      } else if (gridHasSphere(desk.grid) || fields.some(field => desk.grid[field].status !== "missing")) {
        confirm(rearm);
      } else {
        setNotice("Enter a prescription first.");
        if (rearm) machine.current?.reset("awaiting answer");
      }
      return;
    }
    if (action === "repeat") { read(desk, { rearm }); return; }
    if (action === "undo") { undo(rearm); return; }
    if (action === "clear right" || action === "clear left") {
      const eye = action === "clear right" ? "right" : "left";
      const changed = eyeFields.map(field => `${eye}.${field}` as const);
      const grid = { ...desk.grid };
      changed.forEach(field => { grid[field] = missing(); });
      const next = replaceGrid(desk, grid, changed);
      setNotice((eye === "right" ? "Right" : "Left") + " eye cleared.");
      read(next, { rearm });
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
        if (options.length === 1) { choose(options[0], rearm); return; }
      }
      if (placement) {
        const choices = pending.options.filter(option => option.label.toLowerCase().startsWith(words[0] + " "));
        if (words.length === 1 && !alternatives.length && choices.length === 1) { choose(choices[0], rearm); return; }
        if (words.every(word => isNumberWord(word) || isSign(word) || isCorrection(word))) {
          setNotice("Name the sphere or cylinder, or pick an option.");
          read(desk, { rearm, changed: [] });
          return;
        }
      }
    }

    const result = parseTranscript(text, alternatives, target);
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
      if (rearm) machine.current?.reset("awaiting answer");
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
      if (!speak) {
        const issue = check(next.grid, next.previous?.grid).find(issue => issue.level === "blocked" || issue.options?.length);
        asked.current = issue?.field;
        setReview(result.assumedEyes ? "No eye names heard. First set assigned to right, second to left if given." : "");
        return;
      }
    }
    const correction = fields.some(field => desk.grid[field].status !== "missing") && corrected.length <= 2;
    read(next, { rearm, changed: correction ? corrected : undefined, assumption: result.assumedEyes });
  }

  function flushDictation(speak: boolean) {
    stopTyping();
    const entry = typed.current;
    if (entry.next !== entry.applied) {
      entry.applied = entry.next;
      if (entry.next.trim() || entry.base) receive(entry.next, [], "typed", speak);
    } else if (speak && entry.next.trim()) {
      read();
    }
    if (speak) {
      stopTyping(true);
      setDictation("");
    }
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
    begin(sampleCustomers[index]);
    setPlaying(index);
    const { text, alternatives } = samples[index];
    receive(text, [...alternatives], "sample");
  }

  function toggleMic(target: Target) {
    const flow = machine.current;
    if (!flow) return;
    if (flow.state === "listening" || flow.state === "reading back") {
      flow.reset("awaiting answer");
      return;
    }
    voiceTarget.current = target;
    setNotice("");
    setSetupError("");
    if (target === "test") flushDictation(false);
    void flow.listen(language);
  }

  function editTest() {
    if (!current.current) return;
    machine.current?.reset();
    stopTyping(true);
    setReview("");
    setDictation("");
    setNotice("Review and confirm any changes.");
    update({ ...current.current, order: undefined });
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
      ? "Mic unavailable. Use dictation or type the values."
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
    machine.current = flow;
    return () => {
      flow.reset();
      machine.current = undefined;
      clearTimeout(inputTimer.current);
    };
  }, []);

  return {
    desk, lab, setLab, drafts, name, setName, phone, setPhone, setupError, setSetupError, language,
    changeLanguage(next: VoiceLanguage) { machine.current?.reset(); setLanguage(next); },
    voice, live, transcript, dictation, notice, review, playing, supportsVoice,
    start, newTest, read, confirm, undo, choose, flushDictation, onDictation, editField, sample, toggleMic, editTest,
    finishField(field: Field) { setDrafts(previous => ({ ...previous, [field]: undefined })); },
  };
}
