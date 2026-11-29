"use client";

import { Check, EyeSlash, Microphone, PaperPlaneRight, SpeakerHigh } from "@phosphor-icons/react";
import { type Grid, valueOf } from "../lib/prescription";

type Step = { title: string; say: string; why: string; done(grid: Grid, reviewing: boolean): boolean };

export const demoSteps: Step[] = [
  {
    title: "Read the right eye",
    say: "Right eye sphere minus two twenty-five, cylinder minus point seven five, axis ninety",
    why: "The R row fills in as you speak. Pause between phrases if you like.",
    done: grid => valueOf(grid["right.sphere"]) !== undefined,
  },
  {
    title: "Read the left eye",
    say: "Left eye sphere minus one fifty, cylinder minus point five, axis one hundred ten",
    why: "The L row fills in. The right eye stays as it was.",
    done: grid => valueOf(grid["left.sphere"]) !== undefined,
  },
  {
    title: "Fix a mistake",
    say: "Left axis one hundred five",
    why: "Only the left axis box changes, from 110 to 105.",
    done: grid => valueOf(grid["left.axis"]) === 105,
  },
  {
    title: "Ask for a read-back",
    say: "Review prescription",
    why: "Speko reads the numbers aloud so you can check them against the grid.",
    done: (_grid, reviewing) => reviewing,
  },
  {
    title: "Save it",
    say: "Save prescription",
    why: "Opens the lab order and the patient’s prescription card.",
    done: () => false,
  },
];

export function currentStep(grid: Grid, reviewing: boolean) {
  if (reviewing) return demoSteps.length - 1;
  const next = demoSteps.slice(0, 3).findIndex(step => !step.done(grid, reviewing));
  return next === -1 ? 3 : next;
}

type Props = {
  grid: Grid; reviewing: boolean; capturing: boolean; speaking: boolean; supportsVoice: boolean;
  onSay(text: string): void; onHide(): void;
};

export function DemoGuide({ grid, reviewing, capturing, speaking, supportsVoice, onSay, onHide }: Props) {
  const index = currentStep(grid, reviewing);
  const step = demoSteps[index];
  const cue = speaking ? "Listen to the read-back. Then say:"
    : capturing ? "Listening. Say this out loud:"
    : supportsVoice ? "Tap Start mic, then say:" : "Type this in the box below, or tap Send:";

  return <section className="demo-guide" aria-labelledby="demo-guide-title" data-listening={capturing}>
    <div className="guide-head">
      <span className="guide-kicker">Try it · step {index + 1} of {demoSteps.length}</span>
      <button className="guide-hide" type="button" onClick={onHide} aria-label="Hide demo script"><EyeSlash size={16} /> Hide</button>
    </div>
    <ol className="guide-dots" aria-label="Demo steps">
      {demoSteps.map((item, at) => <li key={item.title} data-state={at < index ? "done" : at === index ? "current" : "next"}
        aria-current={at === index ? "step" : undefined}><span className="sr-only">{item.title}</span>{at < index && <Check size={11} weight="bold" />}</li>)}
    </ol>
    <h2 id="demo-guide-title">{step.title}</h2>
    <p className="guide-cue">{speaking ? <SpeakerHigh size={16} weight="fill" /> : <Microphone size={16} weight={capturing ? "fill" : "regular"} />} {cue}</p>
    <p className="guide-phrase">“{step.say}”</p>
    <div className="guide-foot">
      <p>{step.why}</p>
      <button className="quiet-button guide-send" type="button" disabled={speaking} onClick={() => onSay(step.say)}>
        <PaperPlaneRight size={16} /> {supportsVoice ? "No mic? Send this line" : "Send"}
      </button>
    </div>
  </section>;
}
