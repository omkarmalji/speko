# Speko microphone checklist

Open `http://localhost:3000` in Chrome with a real microphone and speakers. Start with English (IN). Use Hindi (IN) for the Devanagari examples. Use fictional customer details. Start a fresh eye test for each row unless it asks you to continue. Leave the **Actual** column blank until you hear and see the result.

| # | Say or do | Expected result | Actual |
|---|---|---|---|
| 1 | Dictate a fictional name and leave the mobile number blank. | The patient name fills, and the exam starts with no number. | |
| 2 | Right minus two twenty-five, minus point seven five, axis one seventy-five. Pause and say theek hai. Then say left minus two, minus one, axis five. Add plus one seventy-five. PD sixty-two. | R: -2.25, -0.75, 175, +1.75. L: -2.00, -1.00, 5, +1.75. PD 62. The mic stays open between turns. | |
| 3 | Left axis ten. | After row 2, L axis alone changes to 10. No automatic read-back interrupts dictation. | |
| 4 | Right sphere minus two fifty. | After row 3, R sphere alone becomes -2.50. | |
| 5 | Repeat. Then undo. | Repeat reads the full test. Undo restores R sphere to -2.25. | |
| 6 | Clear right. | After row 5, the right row empties. The left row and PD remain. | |
| 7 | Daahina sphere minus sava do, nahi, minus dhai, cylinder minus point five, axis pe ninety. | R: -2.50, -0.50, 90. Verify the first sphere value was discarded. | |
| 8 | राइट स्फीयर माइनस दो, सिलेंडर माइनस पॉइंट फाइव, एक्सिस पे पंद्रह। लेफ्ट स्फीयर प्लेनो। | R: -2.00, -0.50, 15. L sphere: 0.00. If alternatives disagree, only affected fields ask for a choice. | |
| 9 | Right sphere two twenty-five, cylinder minus one. | R sphere remains blank with +2.25 and -2.25 options. R cylinder is -1.00 and R axis is requested. Confirm is blocked. | |
| 10 | Minus. Then right axis ten. | After row 9, minus resolves the sign. The named axis fills. R: -2.25, -1.00, 10. | |
| 11 | Right minus one axis one seventy-five. | R axis 175. Pick sphere or cylinder for -1.00. Picking cylinder still requires a sphere. | |
| 12 | Minus two, minus one, axis ten. Minus three, minus one, axis fifteen. | R: -2.00, -1.00, 10. L: -3.00, -1.00, 15. The read-back states the assumed order. | |
| 13 | Play **Unclear axis**, then start the mic and say fifteen. | L axis resolves to 15 if recognition agrees. The -2.30 sphere warning offers -2.25 and -2.50. | |
| 14 | After row 13, say review prescription. Stay silent through playback. When the mic resumes, say theek hai, then save prescription. | Read-back does not trigger saving. Theek hai keeps the exam open. Save prescription opens the counter and preserves the patient name. | |
| 15 | Play room noise or say nothing while listening. Then deny mic permission and try the dictation box. | Capture asks you to repeat or shows the fallback. Existing values remain. Typing still fills the grid. | |
| 16 | Select Wispr Flow. Dictate one eye with the desktop shortcut, then dictate the other eye. | The field stays focused and each inserted phrase fills the grid without clearing the other eye. | |

For unexpected results, record the exact transcript, browser, language, spoken phrase and fields that changed. Use fictional details only.
