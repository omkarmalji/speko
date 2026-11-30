# Speko

Speak the eye test, get a checked prescription. Speko is a voice-first prototype for optical shops in India. It fills a reviewable grid from an English, Hindi or Hinglish transcript. An optometrist confirms the result before the counter can print a lab order or share a prescription card.

- **Live guided demo:** [speko-one.vercel.app](https://speko-one.vercel.app). No mic needed; every step has a "Send this line" button.
- **Pitch deck:** [docs/speko-pitch-deck.pdf](docs/speko-pitch-deck.pdf)

## Run

With Docker Desktop or Docker Engine and the Compose plugin running:

```sh
docker compose up
```

Open [http://localhost:3000](http://localhost:3000). Compose builds the app on the first run. No API keys, .env file, database or separate service are required.

For local development with Node.js 22 or newer:

```sh
npm ci
npm run dev
```

Use `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` to verify changes. After building, `npm start` serves the standalone output.

## Try it

**New testers:** tap **Start guided demo** on the home screen. You play the optometrist. A demo script above the grid shows one line at a time to say aloud, ticks off each step and moves on by itself: right eye, left eye, a correction, the read-back, then save. Each step also has a **No mic? Send this line** button, so the whole flow works without a microphone.

To explore further:

1. Play a sample from the home screen. English shows a complete result. Hinglish shows a self-correction. Unclear axis asks you to choose 15 or 50 and shows an off-quarter power warning. The sample names and past prescriptions are fictional.
2. Enter or dictate the patient's name. The mobile number is optional. A matching number shows the last confirmed prescription in this browser.
3. Tap **Start mic** and dictate both eyes across as many turns as you need. The grid updates as the browser finishes each phrase. “Theek hai” keeps you in the exam. Edit any grid field directly.
4. Say **Review prescription**, or tap the button, to hear the read-back. Correct anything that needs attention and review again. Say **Save prescription** or tap **Save prescription** after checking the values.
5. At the counter, print the lab order or card, copy the prescription, or share via WhatsApp. With no phone number, WhatsApp opens without a selected recipient. An exam without a phone number stays available in the current tab.

To dictate with the Wispr Flow desktop app, select **Wispr Flow** beside the mic and use your Flow shortcut with the text field focused. Flow inserts text via the clipboard. Pasted phrases apply immediately and the field stays ready for the next phrase. You can also type and press Enter to apply. Choose or preview the read-back voice under **Read-back voice**.

Try these phrases:

- `Right: minus two twenty-five, minus point seven five, axis one seventy-five. Left: minus two, minus one, axis five. Add plus one seventy-five. PD 62.`
- `Daahina sphere minus sava do, nahi, minus dhai, cylinder minus point five, axis pe ninety.`
- `Left axis ten`, `right sphere minus two fifty`, `add plus two`.
- `Review prescription`, `save prescription`, `repeat`, `undo`, `clear right`, `clear left`. Commands also work in the dictation box.

For different Add values, explicitly introduce each eye, such as `right add plus one fifty. Left add plus two.` Open **Lab order details** before confirmation to fill in the shop, lens type and frame.

## Browser support and privacy

Try Chrome on localhost or HTTPS for the mic. Speech recognition availability depends on the browser, permission, device and connection. The read-back uses a natural neural voice by default: short MP3 clips recorded once with the open [Kokoro TTS](https://github.com/hexgrad/kokoro) model (Apache-2.0) and served from `public/voice`, so it sounds the same on every device and needs no API key or network service. Two packs ship: a US English voice (default) and an Indian-accented voice. Values outside the recorded set, such as off-quarter powers, fall back to the device's speech synthesis, which prefers cloud and neural voices over older desktop voices. To re-record the clips, run `npm run voice:clips` and follow [scripts/generate-voice.py](scripts/generate-voice.py). The transcript, required questions and grid stay visible if audio fails. Run the [real microphone checklist](docs/voice-test-checklist.md) on the device you plan to use.

The browser's speech service may send mic audio to its provider. Chrome speech recognition may use a Google service. Speko itself runs the parser and checks locally, uses no AI model, and stores only confirmed prescription values and dates keyed by mobile number in this browser's local storage. It does not retain the spoken audio or save the transcript. Clearing browser data removes the stored history. **Reset demo data** clears sample history only. Opening a WhatsApp link passes the prescription text and, for a typed customer, the WhatsApp recipient to WhatsApp.

Speko is a prototype. Use fictional data when testing. An optometrist must verify every value. Dictate explicit eye names, signs and field labels when precision matters. Recognition may stop at a long pause. The built-in checks flag common input problems and changes from a previous test.

Built with AI coding tools. Wispr Flow is an optional input method and has no API integration.
