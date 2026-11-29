"use client";

import { ArrowClockwise, ArrowLeft, ArrowRight, ArrowUUpLeft, Check, CheckCircle, Eyeglasses, Keyboard, ListChecks, Microphone, Play, ShieldCheck, SpeakerHigh, Stop, Warning, Waveform } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { check } from "../lib/checks";
import { fields } from "../lib/prescription";
import { resetDemoData, samples } from "../lib/samples";
import { naturalVoices, type VoiceLanguage, type VoiceState } from "../lib/voice";
import { Counter, orderDate } from "./counter";
import { DemoGuide } from "./demo-guide";
import { PrescriptionGrid } from "./grid";
import { gridHasSphere, useSpeko } from "./use-speko";

const voiceLabels: Record<VoiceState, string> = {
  idle: "Mic off", listening: "Listening", checking: "Checking",
  "reading back": "Reading back", "awaiting answer": "Mic paused", confirmed: "Confirmed",
};
const placeholder = "Right sphere minus two twenty-five, cylinder minus point seven five, axis one seventy-five…";

export default function Speko() {
  const app = useSpeko();
  const { desk, lab, voice, supportsVoice } = app;
  const [dictationOpen, setDictationOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const dictationBox = useRef<HTMLTextAreaElement>(null);
  const issues = desk ? check(desk.grid, desk.previous?.grid) : [];
  const blockers = issues.filter(issue => issue.level === "blocked");
  const warnings = issues.filter(issue => issue.level === "warning");
  const hasValues = desk && fields.some(field => desk.grid[field].status !== "missing");
  const capturing = voice === "listening";
  const speaking = voice === "reading back";
  const active = capturing || speaking;
  const step = desk?.order ? 3 : desk ? 2 : 1;

  return <>
    <header className="masthead nonprint" data-step={step}>
      <div className="masthead-inner">
        <div className="brand"><span className="brand-mark"><Eyeglasses size={25} weight="bold" /></span><span>speko<span className="brand-period">.</span></span></div>
        <ol className="steps" aria-label="Eye test progress">
          {["Patient", "Eye test", "Counter"].map((label, index) => <li key={label} aria-current={index + 1 === step ? "step" : undefined} data-done={index + 1 < step}>
            <span>{index + 1 < step ? <Check size={12} weight="bold" /> : index + 1}</span>{label}</li>)}
        </ol>
        <label className="language"><span className="sr-only">Microphone language</span>
          <select value={app.language} onChange={event => app.changeLanguage(event.target.value as VoiceLanguage)}>
            <option value="en-IN">English (IN)</option><option value="hi-IN">हिन्दी (IN)</option>
          </select>
        </label>
      </div>
    </header>

    {!desk ? <main className="shell setup">
      <div className="page-heading"><div><h1 tabIndex={-1}>New eye test<span className="brand-period">.</span></h1>
        <p>Speak the eye test, get a checked prescription.</p></div></div>
      <section className="surface demo-intro" aria-labelledby="demo-intro-title">
        <div>
          <h2 id="demo-intro-title">New here? You play the eye doctor.</h2>
          <p>Optometrists call out lens numbers during an eye test. Speko types them into a prescription, reads it back to check, and prints the lab order. No eye knowledge needed: the screen shows every line to say.</p>
          <ol className="intro-steps">
            <li><strong>Start the guided demo.</strong> A fictional patient is created for you.</li>
            <li><strong>Tap Start mic</strong> and allow microphone access.</li>
            <li><strong>Read the highlighted line aloud.</strong> Five short lines, about a minute.</li>
          </ol>
          <p className="muted intro-note">Works best in Chrome or Edge. No mic? Every step has a “Send this line” button.</p>
        </div>
        <button type="button" className="button primary" onClick={app.startDemo}><ListChecks size={20} /> Start guided demo</button>
      </section>
      <div className="setup-layout">
        <section className="setup-panel surface">
          <p className="setup-kicker muted">Or set up a real patient</p>
          <h2>Patient details</h2>
          <form onSubmit={app.start} noValidate>
            <label htmlFor="customer-name">Patient name</label>
            <div className="input-with-action">
              <input id="customer-name" type="text" value={app.name} onChange={e => app.setName(e.target.value)} autoComplete="name" placeholder="e.g. Anaya Shah" />
              {supportsVoice && <button type="button" className="icon-button" aria-label="Dictate patient name" onClick={() => app.toggleMic("name")}><Microphone size={21} /></button>}
            </div>
            <label htmlFor="customer-phone">Mobile number <span className="muted">(optional)</span></label>
            <div className="input-with-action phone">
              <span>+91</span><input id="customer-phone" type="text" value={app.phone} onChange={e => app.setPhone(e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile number" />
              {supportsVoice && <button type="button" className="icon-button" aria-label="Dictate mobile number" onClick={() => app.toggleMic("phone")}><Microphone size={21} /></button>}
            </div>
            {capturing && <p className="inline-status" role="status">{app.live || "Listening for patient details…"}</p>}
            {app.setupError && <p role="status" className="inline-status">{app.setupError}</p>}
            <button type="submit" className="button primary">Start eye test <ArrowRight size={20} /></button>
          </form>
        </section>
        <SamplePanel onPlay={app.sample} />
      </div>
      <button className="quiet-button reset" type="button" onClick={() => app.setSetupError(resetDemoData() ? "Sample prescriptions reset." : "Browser storage unavailable.")}>
        <ArrowClockwise size={16} /> Reset demo data
      </button>
    </main> : desk.order ? <Counter customer={desk.customer} grid={desk.grid} lab={lab} order={desk.order} onNew={app.newTest} onEdit={app.editTest} /> :
    <main className="shell exam" data-mic={supportsVoice}>
      <div className="page-heading">
        <div className="exam-patient">
          <button className="quiet-button back" type="button" aria-label="New eye test" onClick={() => { setDictationOpen(false); app.newTest(); }}><ArrowLeft size={19} /><span>New test</span></button>
          <div><h1 tabIndex={-1}>{desk.customer.name}</h1>
            <p className="patient-context">Eye test{desk.customer.sample ? " · Sample prescription" : desk.customer.phone ? " · +91 " + desk.customer.phone : ""}</p></div>
        </div>
        {desk.previous && <details className="previous">
          <summary>Previous prescription <span>{orderDate(desk.previous.date)}</span></summary>
          <PrescriptionGrid grid={desk.previous.grid} />
        </details>}
      </div>

      <div className="exam-layout">
        <div className="exam-main">
          <section className="surface prescription">
            <div className="panel-heading"><h2>Prescription</h2>
              <button className="quiet-button" type="button" onClick={() => app.undo()} disabled={!desk.history.length}><ArrowUUpLeft size={17} /> Undo</button>
            </div>
            <div className="capture-actions">
              {supportsVoice && <button type="button" className={`button capture-mic ${active ? "ghost" : "primary"}`}
                onClick={() => { setDictationOpen(false); app.toggleMic("test"); }} data-active={active}>
                {capturing ? <Stop size={19} weight="fill" /> : <Microphone size={20} weight="fill" />}
                {capturing ? "Pause mic" : speaking ? "Resume dictation" : "Start mic"}
              </button>}
              {supportsVoice && <button type="button" className="button ghost" aria-expanded={dictationOpen} aria-controls="flow-dictation"
                onClick={() => {
                  if (!dictationOpen && active) app.pauseVoice();
                  setDictationOpen(!dictationOpen);
                  if (!dictationOpen) requestAnimationFrame(() => dictationBox.current?.focus());
                }}><Keyboard size={19} /> Wispr Flow</button>}
              <span className="capture-status" role="status" data-active={active}>
                <Waveform size={16} /> {voiceLabels[voice]}
              </span>
            </div>
            {guideOpen ? <DemoGuide grid={desk.grid} reviewing={Boolean(desk.reviewing)} capturing={capturing} speaking={speaking} supportsVoice={supportsVoice}
              onSay={app.say} onHide={() => setGuideOpen(false)} />
              : <button className="quiet-button guide-show" type="button" onClick={() => setGuideOpen(true)}><ListChecks size={17} /> Show demo script</button>}
            <PrescriptionGrid grid={desk.grid} issues={issues} changed={desk.changed} draft={app.drafts} onEdit={app.editField} onBlur={app.finishField} />
            {desk.assumedEyes && <p className="assignment">Eye names were omitted. Sets assigned in right, then left order.</p>}
            <div className="capture-feedback" aria-live="polite">
              <span>{app.notice || (desk.reviewing ? "Check the grid before saving." : "Say “Review prescription” when done.")}</span>
              {(app.live || app.transcript) && <p className="last-heard" title={app.live || app.transcript}>{app.live ? "Hearing" : "Heard"}: {app.live || app.transcript}</p>}
            </div>
            {(dictationOpen || !supportsVoice) && <section className="flow-dictation" id="flow-dictation">
              <label htmlFor="dictation">Wispr Flow or typed input</label>
              <p>Use your Flow shortcut here. On Windows, the default is Ctrl + Win.</p>
              <textarea ref={dictationBox} id="dictation" rows={2} value={app.dictation} onChange={e => app.onDictation(e.target.value)}
                onPaste={event => {
                  const text = event.clipboardData.getData("text/plain").trim();
                  if (text) { event.preventDefault(); app.pasteDictation(text); }
                }}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    app.flushDictation(true);
                  }
                }}
                placeholder={placeholder} spellCheck={false} />
              <button className="button ghost" type="button" disabled={!app.dictation.trim()} onClick={() => {
                app.flushDictation(true);
                dictationBox.current?.focus();
              }}>Apply dictation <ArrowRight size={17} /></button>
            </section>}
            <div className="confirm-actions">
              <button className={`button ${desk.reviewing ? "ghost" : "primary"}`} type="button" disabled={!hasValues || speaking} onClick={() => app.reviewPrescription()}>
                <SpeakerHigh size={18} /> {desk.reviewing ? "Read again" : "Review prescription"}
              </button>
              {desk.reviewing && <button className="button primary" type="button" disabled={blockers.length > 0 || !gridHasSphere(desk.grid) || speaking} onClick={() => app.confirm()}>
                <CheckCircle size={18} weight="bold" /> {warnings.length ? "Save with warnings" : "Save prescription"}
              </button>}
            </div>
          </section>
          {hasValues && (issues.length > 0 || (desk.reviewing && app.review)) && <section className="surface review">
            <div className="panel-heading">
              <h2>Review</h2>
              <span className={`pill ${blockers.length ? "blocked" : warnings.length ? "warning" : "ready"}`}>
                {blockers.length || warnings.length ? <Warning size={15} weight="bold" /> : <CheckCircle size={15} weight="fill" />}
                {blockers.length ? `${blockers.length} to resolve` : warnings.length ? `${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}` : "Ready to save"}
              </span>
            </div>
            {issues.length > 0 && <ul className="issues">{issues.map((issue, index) =>
              <li key={issue.field + index} className={issue.level}>
                <div><strong>{issue.level === "blocked" ? "Required" : "Check"}</strong> {issue.text}</div>
                {Boolean(issue.options?.length) && <div className="choices">{issue.options!.map(option =>
                  <button className="button ghost" type="button" key={option.label} onClick={() => app.choose(option)}>{option.label}</button>)}</div>}
              </li>
            )}</ul>}
            {desk.reviewing && app.review && <p className="screen-readback">{app.review}</p>}
          </section>}

          <details className="surface lab-details">
            <summary>Lab order details</summary>
            <div className="lab-inputs">
              <label>Shop name<input type="text" placeholder="Speko Optical" value={lab.shop} onChange={e => app.setLab({ ...lab, shop: e.target.value })} /></label>
              <label>Lens type<select value={lab.lens} onChange={e => app.setLab({ ...lab, lens: e.target.value })}>
                <option>Single vision</option><option>Bifocal</option><option>Progressive</option><option>Reading</option>
              </select></label>
              <label>Frame<input type="text" placeholder="Frame model or reference" value={lab.frame} onChange={e => app.setLab({ ...lab, frame: e.target.value })} /></label>
            </div>
          </details>
        </div>

        <aside className="input-station">
          <section className="surface exam-guide">
            <h2>Voice commands</h2>
            <dl>
              <dt>“Right sphere minus two”</dt><dd>Dictate one value or a full eye.</dd>
              <dt>“Left axis ninety”</dt><dd>Correct a value without leaving the exam.</dd>
              <dt>“Review prescription”</dt><dd>Hear the read-back and check the grid.</dd>
              <dt>“Save prescription”</dt><dd>Finish after review.</dd>
              <dt>“Theek hai” or “okay”</dt><dd>Acknowledge without saving. The exam stays open.</dd>
              <dt>“Undo” or “clear right eye”</dt><dd>Take back the last change or empty one row.</dd>
            </dl>
          </section>
          <details className="surface sample-drawer voice-settings">
            <summary>Read-back voice <span className="muted">· {voiceName(app.voiceURI, app.voices)}</span></summary>
            <div className="voice-settings-content">
              <p className="muted voice-hint">Speko’s natural voices are recorded with an open neural voice model and work the same on every device. Device voices vary by phone and browser.</p>
              <label htmlFor="readback-voice">English voice</label>
              <select id="readback-voice" value={app.voiceURI} onChange={event => app.setVoiceURI(event.target.value)}>
                <optgroup label="Speko natural">
                  {naturalVoices.map((item, index) => <option key={item.id} value={index ? item.id : ""}>{item.name}</option>)}
                </optgroup>
                {app.voices.length > 0 && <optgroup label="Device voices">
                  {app.voices.map(item => <option key={item.voiceURI} value={item.voiceURI}>{item.name} ({item.lang})</option>)}
                </optgroup>}
              </select>
              <button className="button ghost" type="button" disabled={speaking} onClick={app.previewVoice}><SpeakerHigh size={18} /> Preview voice</button>
            </div>
          </details>
          <details className="surface sample-drawer"><summary>Try sample input</summary><SamplePanel onPlay={app.sample} active={app.playing} compact /></details>
        </aside>
      </div>
    </main>}
    <footer className="shell nonprint"><ShieldCheck size={17} /> Prototype. Optometrist must verify every value.</footer>
  </>;
}

function voiceName(voiceURI: string, voices: SpeechSynthesisVoice[]) {
  const natural = !voiceURI ? naturalVoices[0] : naturalVoices.find(item => item.id === voiceURI);
  if (natural) return natural.short;
  return voices.find(item => item.voiceURI === voiceURI)?.name.replace(/^(Microsoft|Google) /, "").replace(/ - English.*$/, "") ?? "Device";
}

function SamplePanel({ onPlay, active, compact }: { onPlay(index: number): void; active?: number; compact?: boolean }) {
  return <section className={compact ? "samples compact" : "surface samples"}>
    {!compact && <><h2>Try sample input</h2><p className="muted">Fictional customers. No microphone needed.</p></>}
    <ul>{samples.map(({ title, detail }, index) => <li key={title}>
      <button type="button" aria-label={`Play sample: ${title}`} onClick={() => onPlay(index)} aria-current={index === active ? "true" : undefined}>
        <span className="sample-play"><Play size={16} weight="fill" /></span>
        <span className="sample-description"><strong>{title}</strong><span>{detail}</span></span>
        <ArrowRight className="sample-arrow" size={20} />
      </button>
    </li>)}</ul>
  </section>;
}
