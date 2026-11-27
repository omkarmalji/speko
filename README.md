# Speko

Speak the eye test, get a checked prescription. Speko is a voice-first prototype for optical shops in India. It fills a reviewable grid from an English, Hindi or Hinglish transcript. An optometrist confirms the result before the counter can print a lab order or share a prescription card.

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

1. Play a sample from the home screen. English shows a complete result. Hinglish shows a self-correction. Unclear axis asks you to choose 15 or 50 and shows an off-quarter power warning. The sample names and past prescriptions are fictional.
2. For your own test, enter or dictate a customer name and Indian mobile number. A matching number shows the last confirmed prescription in this browser. Edit any grid field directly.
3. Tap the mic, or use the dictation box with Wispr Flow, another dictation tool or the keyboard. The box fills after a short pause. **Fill prescription** applies immediately and reads back the result if speech synthesis is available.
4. Review the values, resolve any required fields, and confirm. Warnings can be accepted. At the counter, print the lab order or card, copy the prescription, or open WhatsApp. The WhatsApp link prefills the message for review. Sample links leave the recipient blank.

Try these phrases:

- `Right: minus two twenty-five, minus point seven five, axis one seventy-five. Left: minus two, minus one, axis five. Add plus one seventy-five. PD 62.`
- `Daahina sphere minus sava do, nahi, minus dhai, cylinder minus point five, axis pe ninety.`
- `Left axis ten`, `right sphere minus two fifty`, `add plus two`.
- `Repeat`, `undo`, `clear right`, `clear left`, `theek hai`. Commands also work in the dictation box.

For different Add values, explicitly introduce each eye, such as `right add plus one fifty. Left add plus two.` Open **Lab order details** before confirmation to fill in the shop, lens type and frame.

## Browser support and privacy

Try Chrome on localhost or HTTPS for the mic. Speech recognition availability depends on the browser, permission, device and connection. Browser speech synthesis uses available device voices. The transcript, required questions and grid stay visible if audio fails. Run the [real microphone checklist](docs/voice-test-checklist.md) on the device you plan to use.

The browser's speech service may send mic audio to its provider. Chrome speech recognition may use a Google service. Speko itself runs the parser and checks locally, uses no AI model, and stores only confirmed prescription values and dates keyed by mobile number in this browser's local storage. It does not retain the spoken audio or save the transcript. Clearing browser data removes the stored history. **Reset demo data** clears sample history only. Opening a WhatsApp link passes the prescription text and, for a typed customer, the WhatsApp recipient to WhatsApp.

Speko is a prototype. Use fictional data when testing. An optometrist must verify every value. Dictate explicit eye names, signs and field labels when precision matters. Recognition may stop at a long pause. The built-in checks flag common input problems and changes from a previous test.

Built with AI coding tools. Wispr Flow is an optional input method and has no API integration.
