"use client";

import { ArrowClockwise, ArrowLeft, ArrowRight, ArrowUUpLeft, Check, CheckCircle, CircleNotch, Eyeglasses, Keyboard, Microphone, Play, ShieldCheck, SpeakerHigh, Stop, Warning, Waveform } from "@phosphor-icons/react";
import { check } from "../lib/checks";
import { fields } from "../lib/prescription";
import { resetDemoData, samples } from "../lib/samples";
import type { VoiceLanguage, VoiceState } from "../lib/voice";
import { Counter, orderDate } from "./counter";
import { PrescriptionGrid } from "./grid";
import { gridHasSphere, useSpeko } from "./use-speko";

const voiceLabels: Record<VoiceState, string> = {
  idle: "Mic off", listening: "Listening", checking: "Checking",
  "reading back": "Reading back", "awaiting answer": "Ready for your answer", confirmed: "Confirmed",
};
const placeholder = "Right sphere minus two twenty-five, cylinder minus point seven five, axis one seventy-five…";

export default function Speko() {
  const app = useSpeko();
  const { desk, lab, voice, supportsVoice } = app;
  const issues = desk ? check(desk.grid, desk.previous?.grid) : [];
  const blockers = issues.filter(issue => issue.level === "blocked");
  const warnings = issues.filter(issue => issue.level === "warning");
  const hasValues = desk && fields.some(field => desk.grid[field].status !== "missing");
  const capturing = voice === "listening";
  const speaking = voice === "reading back";
  const active = capturing || speaking;
  const step = desk?.order ? 3 : desk ? 2 : 1;

  return <>
    <header className="masthead nonprint">
      <div className="masthead-inner">
        <div className="brand"><span className="brand-mark"><Eyeglasses size={25} weight="bold" /></span><span>speko<span className="brand-period">.</span></span></div>
        <ol className="steps" aria-label="Eye test progress">
          {["Customer", "Eye test", "Counter"].map((label, index) => <li key={label} aria-current={index + 1 === step ? "step" : undefined} data-done={index + 1 < step}>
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
      <div className="setup-layout">
        <section className="setup-panel surface">
          <h2>Customer details</h2>
          <p className="muted">Use their mobile number to find the last prescription in this browser.</p>
          <form onSubmit={app.start} noValidate>
            <label htmlFor="customer-name">Customer name</label>
            <div className="input-with-action">
              <input id="customer-name" type="text" value={app.name} onChange={e => app.setName(e.target.value)} autoComplete="name" placeholder="e.g. Anaya Shah" />
              {supportsVoice && <button type="button" className="icon-button" aria-label="Dictate customer name" onClick={() => app.toggleMic("name")}><Microphone size={21} /></button>}
            </div>
            <label htmlFor="customer-phone">Indian mobile number</label>
            <div className="input-with-action phone">
              <span>+91</span><input id="customer-phone" type="text" value={app.phone} onChange={e => app.setPhone(e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile number" />
              {supportsVoice && <button type="button" className="icon-button" aria-label="Dictate mobile number" onClick={() => app.toggleMic("phone")}><Microphone size={21} /></button>}
            </div>
            {capturing && <p className="inline-status" role="status">{app.live || "Listening for customer details…"}</p>}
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
        <div><button className="quiet-button back" type="button" onClick={app.newTest}><ArrowLeft size={17} /> New eye test</button>
          <h1 tabIndex={-1}>Eye test<span className="brand-period">.</span></h1>
          <p className="customer-name">{desk.customer.name} <span>{desk.customer.sample ? "Sample customer" : "+91 " + desk.customer.phone}</span></p>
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
            <PrescriptionGrid grid={desk.grid} issues={issues} changed={desk.changed} draft={app.drafts} onEdit={app.editField} onBlur={app.finishField} />
            {desk.assumedEyes && <p className="assignment">Eye names were omitted. Sets assigned in right, then left order.</p>}
          </section>
          {hasValues && <section className="surface review">
            <div className="panel-heading">
              <h2>Review</h2>
              <span className={`pill ${blockers.length ? "blocked" : warnings.length ? "warning" : "ready"}`}>
                {blockers.length || warnings.length ? <Warning size={15} weight="bold" /> : <CheckCircle size={15} weight="fill" />}
                {blockers.length ? `${blockers.length} to resolve` : warnings.length ? `${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}` : "Ready to confirm"}
              </span>
            </div>
            {issues.length > 0 && <ul className="issues">{issues.map((issue, index) =>
              <li key={issue.field + index} className={issue.level}>
                <div><strong>{issue.level === "blocked" ? "Required" : "Check"}</strong> {issue.text}</div>
                {Boolean(issue.options?.length) && <div className="choices">{issue.options!.map(option =>
                  <button className="button ghost" type="button" key={option.label} onClick={() => app.choose(option)}>{option.label}</button>)}</div>}
              </li>
            )}</ul>}
            <div className="confirm-actions">
              <button className="button ghost" type="button" onClick={() => app.read()}><SpeakerHigh size={20} /> Read back</button>
              <button className="button primary" type="button" disabled={blockers.length > 0 || !gridHasSphere(desk.grid)} onClick={() => app.confirm()}>
                <CheckCircle size={20} weight="bold" /> {warnings.length ? "Confirm with warnings" : "Confirm prescription"}
              </button>
            </div>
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
          <section className="surface voice-panel">
            <div className="panel-heading"><h2><Waveform size={22} /> Voice capture</h2>
              <span className="voice-indicator" role="status" data-active={active}>{voiceLabels[voice]}</span>
            </div>
            <div className="microphone-area" data-compact={!supportsVoice && !active}>
              {(supportsVoice || active) && <button type="button" className="mic-button" onClick={() => app.toggleMic("test")}
                aria-label={active ? "Stop voice" : "Start microphone"} data-state={voice}>
                {active ? <Stop size={32} weight="fill" /> : voice === "checking" ? <CircleNotch size={34} /> : <Microphone size={36} weight="fill" />}
              </button>}
              <strong>{capturing ? "Speak now" : speaking ? "Listen to the read-back" : supportsVoice ? "Tap to start speaking" : "Browser mic unavailable"}</strong>
              <span>{capturing ? "Tap again to stop" : speaking ? "Mic is off during playback" : supportsVoice ? "Say the eye, power, and axis." : "Use the dictation box, a sample, or the grid."}</span>
            </div>
            <div className="transcript"><h3>Transcript</h3><p role="status">{app.live || app.transcript || "Spoken results will appear here."}</p></div>
            {app.review && <p className="screen-readback">{app.review}</p>}
            {app.notice && <p className="inline-error" role="status">{app.notice}</p>}
          </section>
          <section className="surface dictation">
            <div className="panel-heading"><h2><Keyboard size={22} /> Dictation box</h2></div>
            <label htmlFor="dictation">Type or use Wispr Flow here.</label>
            <textarea id="dictation" rows={3} value={app.dictation} onChange={e => app.onDictation(e.target.value)} placeholder={placeholder} spellCheck={false} />
            <button className="button ghost" type="button" disabled={!app.dictation.trim()} onClick={() => app.flushDictation(true)}>
              Fill prescription <ArrowRight size={17} />
            </button>
          </section>
          <details className="surface sample-drawer"><summary>Try sample input</summary><SamplePanel onPlay={app.sample} active={app.playing} compact /></details>
        </aside>
      </div>
    </main>}
    <footer className="shell nonprint"><ShieldCheck size={17} /> Prototype. Optometrist must verify every value.</footer>
  </>;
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
