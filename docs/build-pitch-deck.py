"""Build the selectable-text Speko pitch deck with Python and ReportLab.

Run: python -m pip install reportlab
     python docs/build-pitch-deck.py
"""

from os import environ
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


WIDTH, HEIGHT, MARGIN = 1200, 675, 72
PAPER = "#F5F7EF"
WHITE = "#EEF6EF"
INK = "#17231C"
DARK = "#101715"
MUTED = "#46594E"
MUTED_LIGHT = "#B9CBBF"
GREEN = "#315E39"
LIME = "#BFF58C"
RULE = "#B8C8B9"
DARK_RULE = "#40574A"

STUDY = "https://pubmed.ncbi.nlm.nih.gov/29105120/"
WORKFORCE = "https://www.raab.world/country-profiles/india"
STORES = "https://redseer.com/articles/the-global-vision-deficit-why-half-the-world-still-cant-see-clearly/"
BROWSER_SPEECH = "https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition"
KOKORO = "https://huggingface.co/hexgrad/Kokoro-82M"
LIVE = "https://speko-one.vercel.app"
TOTAL = 10
REPO = "https://github.com/omkarmalji/speko"


def fonts():
    """Use available system fonts. Embed them in the PDF when present."""
    windows = Path(environ.get("WINDIR", "C:/Windows")) / "Fonts"
    options = [
        (windows / "segoeui.ttf", windows / "segoeuib.ttf"),
        (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
         Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
    ]
    for regular, bold in options:
        if regular.is_file() and bold.is_file():
            pdfmetrics.registerFont(TTFont("Deck", str(regular)))
            pdfmetrics.registerFont(TTFont("DeckBold", str(bold)))
            return "Deck", "DeckBold"
    return "Helvetica", "Helvetica-Bold"


REGULAR, BOLD = fonts()


class Deck:
    def __init__(self, path):
        self.pdf = canvas.Canvas(str(path), pagesize=(WIDTH, HEIGHT), pageCompression=1)
        self.pdf.setTitle("Speko | India Runs on Voice")
        self.pdf.setSubject("Hackathon prototype pitch")
        self.pdf.setAuthor("Speko")
        self.pdf.setCreator("Speko")
        self.page = 0
        self.dark = False

    @property
    def ink(self):
        return WHITE if self.dark else INK

    @property
    def muted(self):
        return MUTED_LIGHT if self.dark else MUTED

    @property
    def accent(self):
        return LIME if self.dark else GREEN

    def text(self, value, x, top, size=22, *, bold=False, color=None, width=None, leading=None):
        width = WIDTH - MARGIN - x if width is None else width
        leading = leading or size * 1.37
        font = BOLD if bold else REGULAR
        lines = simpleSplit(value, font, size, width)
        for line in lines:
            assert pdfmetrics.stringWidth(line, font, size) <= width + .1, line
        bottom = top + (len(lines) - 1) * leading + size * 1.15
        assert bottom <= HEIGHT - 22, (self.page, value, bottom)
        self.pdf.setFont(font, size)
        self.pdf.setFillColor(HexColor(color or self.ink))
        for index, line in enumerate(lines):
            self.pdf.drawString(x, HEIGHT - top - size - index * leading, line)
        return bottom

    def line(self, x, top, right, *, strong=False):
        color = self.accent if strong else DARK_RULE if self.dark else RULE
        self.pdf.setStrokeColor(HexColor(color))
        self.pdf.setLineWidth(2.4 if strong else .9)
        self.pdf.line(x, HEIGHT - top, right, HEIGHT - top)

    def start(self, title, *, dark=False):
        self.page += 1
        self.dark = dark
        self.pdf.setFillColor(HexColor(DARK if dark else PAPER))
        self.pdf.rect(0, 0, WIDTH, HEIGHT, stroke=0, fill=1)
        self.text("speko.", MARGIN, 40, 25, bold=True, color=self.accent)
        self.line(172, 64, WIDTH - MARGIN)
        self.text(title, MARGIN, 98, 51, bold=True, leading=54)
        self.pdf.bookmarkPage(f"slide-{self.page}")
        self.pdf.addOutlineEntry(title, f"slide-{self.page}")

    def link(self, label, url, x, top, *, size=13):
        self.text(label, x, top, size, bold=True, color=self.accent)
        finish = x + pdfmetrics.stringWidth(label, BOLD, size)
        self.pdf.linkURL(url, (x, HEIGHT-top-size*1.24, finish, HEIGHT-top), thickness=0)

    def end(self):
        self.line(MARGIN, 615, WIDTH - MARGIN)
        self.text("India Runs on Voice", MARGIN, 627, 12, color=self.muted)
        self.text(f"{self.page:02d} / {TOTAL:02d}", WIDTH - 127, 627, 12, color=self.muted)
        self.pdf.showPage()

    def cover(self):
        self.page += 1
        self.dark = True
        self.pdf.setFillColor(HexColor(DARK))
        self.pdf.rect(0, 0, WIDTH, HEIGHT, stroke=0, fill=1)
        self.text("speko.", MARGIN, 72, 40, bold=True, color=LIME)
        self.pdf.bookmarkPage(f"slide-{self.page}")
        self.pdf.addOutlineEntry("Speko", f"slide-{self.page}")

    def table(self, top, columns, rows, *, size=19, row_height=86):
        """columns: [(x, width, heading, accent)]; rows: [[cell, ...]]"""
        for x, width, heading, accent in columns:
            self.text(heading, x, top, 15, bold=True, color=self.accent if accent else self.muted, width=width)
        for index, cells in enumerate(rows):
            line_top = top + 33 + index * row_height
            self.line(MARGIN, line_top, WIDTH - MARGIN)
            for (x, width, _, accent), cell in zip(columns, cells):
                first = x == columns[0][0]
                self.text(cell, x, line_top + 15, 20 if first else size, bold=first or accent,
                          color=None if first or accent else self.muted, width=width)

    def row(self, top, label, detail, *, label_width=245, detail_size=21):
        self.line(MARGIN, top, WIDTH - MARGIN)
        self.text(label, MARGIN, top + 17, 20, bold=True, width=label_width - 20)
        self.text(detail, MARGIN + label_width, top + 16, detail_size, color=self.muted)

    def save(self):
        self.pdf.save()


deck = Deck(Path(__file__).with_name("speko-pitch-deck.pdf"))

# 1. Cover: the whole pitch in one screen.
deck.cover()
deck.text("Speak the eye test.", MARGIN, 190, 66, bold=True)
deck.text("Get a checked prescription.", MARGIN, 272, 66, bold=True, color=LIME)
deck.text(
    "Voice-first prescriptions for small optical shops in India. The optometrist speaks during the test. "
    "Speko fills the prescription, checks it, reads it back and hands a lab order to the counter.",
    MARGIN, 382, 24, width=900, color=MUTED_LIGHT,
)
deck.link("Try the live guided demo", LIVE, MARGIN, 520, size=18)
deck.link("Source code on GitHub", REPO, 340, 520, size=18)
deck.line(MARGIN, 615, WIDTH - MARGIN)
deck.text("India Runs on Voice  ·  Scaler × Wispr Flow hackathon, Round 2", MARGIN, 627, 12, color=MUTED_LIGHT)
deck.pdf.showPage()

# 2. Problem: one concrete failure and the evidence.
deck.start("The problem", dark=True)
deck.text("Every prescription is written twice.", MARGIN, 186, 34, bold=True, color=LIME, width=640)
deck.text(
    "During the test, the optometrist's hands are on the trial frame and lenses. The numbers go on paper, "
    "then get copied again into a lab order.",
    MARGIN, 250, 22, width=600,
)
deck.text(
    "One dropped minus sign, a changed axis or swapped eyes means the wrong lenses are made, "
    "and the shop pays for a remake.",
    MARGIN, 382, 22, width=600,
)
deck.line(788, 200, 1128, strong=True)
deck.text("23.5%", 788, 211, 57, bold=True, color=LIME)
deck.text(
    "Share of spectacle reassessments attributed to documentation (12.7%) or transcription (10.8%) errors.",
    788, 287, 20, width=325,
)
deck.text(
    "One tertiary eye care centre. Overall reassessment was about 0.5%. The error rate in small shops is unknown.",
    788, 408, 17, color=MUTED_LIGHT, width=325,
)
deck.link("Arumugam, Singh and Ramani, 2018", STUDY, 788, 534)
deck.end()

# 3. Solution.
deck.start("How Speko works")
deck.text("The optometrist speaks. Speko writes, checks and reads it back.", MARGIN, 174, 25, color=MUTED)
for index, (name, detail) in enumerate([
    ("Capture", "Speak the measurement in English, Hindi or Hinglish. Speko fills the right and left eyes, powers, axis and pupillary distance."),
    ("Review", "Speko reads the values back, asks about unclear signs or numbers and flags changes from the last confirmed test."),
    ("Correct and confirm", "Say a correction to change one field. Missing required values block confirmation. The optometrist can accept flagged warnings."),
    ("Hand off", "Confirmation creates a printable lab order and a customer prescription card that staff can print, copy or share on WhatsApp."),
]):
    deck.row(241 + index * 83, name, detail)
deck.end()

# 4. Why voice, why now.
deck.start("Why voice, and why now")
deck.text("Speaking is the one channel that is free during an eye test.", MARGIN, 174, 25, color=MUTED)
for index, (name, detail) in enumerate([
    ("Hands are busy", "The optometrist changes lenses and adjusts the trial frame throughout the test. Writing means stopping."),
    ("Speech is in the browser", "Chrome's built-in speech recognition on a phone or laptop is enough. Nothing to install, no new hardware."),
    ("Mixed-language numbers", "Values are spoken in English, Hindi or Hinglish. Speko turns them into signed, stepped optical values."),
    ("WhatsApp handoff", "The customer's prescription card goes out as a WhatsApp message, a channel shops already use."),
]):
    deck.row(241 + index * 83, name, detail)
deck.end()

# 5. Proof the build works.
deck.start("What works today")
deck.text("A working prototype that anyone can try in about a minute, with no eye-care knowledge.", MARGIN, 174, 25, color=MUTED)
for index, (name, detail) in enumerate([
    ("Guided demo", "Five steps show the exact line to say. Without a mic, a \"Send this line\" button plays each step."),
    ("Safety checks", "Speko asks when a number is unclear, such as fifteen or fifty, flags a missing sign or an off-step power, and blocks confirmation while values are missing."),
    ("Natural read-back", "Values are read back in a recorded natural voice, with an Indian-accent option."),
    ("Built to run", "52 automated tests cover the parser, checks and voice clips. It starts with one docker compose command and needs no API keys."),
]):
    deck.row(241 + index * 83, name, detail, detail_size=20)
deck.link("Try the live guided demo", LIVE, MARGIN, 582)
deck.text("Not yet tested with optometrists or shops.", 330, 582, 13, color=MUTED)
deck.end()

# 6. Users and market.
deck.start("Who it is for")
deck.text("Optometrists and counter staff in small optical shops in India.", MARGIN, 173, 25, color=MUTED)
deck.text(
    "Optometrists can dictate while their hands are on the trial lenses. Counter staff can prepare the lab order and give the customer their card.",
    MARGIN, 221, 22, width=970,
)
for x, number, name, detail, source, url in [
    (72, "About 54,000", "Optometrists in India", "National workforce estimate. Some work outside optical retail.", "IAPB Vision Atlas, 2020, via RAAB", WORKFORCE),
    (625, "Roughly 85,000", "Optical stores in India", "Speko estimate using Redseer's figure of about 60 stores per million people. Includes stores outside our initial segment.", "Redseer, The Global Vision Deficit", STORES),
]:
    deck.line(x, 335, x + 496, strong=True)
    deck.text(number, x, 347, 47, bold=True, color=GREEN, width=490)
    deck.text(name, x, 410, 23, bold=True, width=480)
    deck.text(detail, x, 451, 20, color=MUTED, width=466)
    deck.link(source, url, x, 548)
deck.text("These are separate national estimates. Speko starts with small shops in one city, Pune, before going wider.", MARGIN, 579, 15, color=MUTED)
deck.end()

# 7. Differentiation, framed around the job rather than rival features.
deck.start("Built for the shop, not the hospital")
deck.text("Eye-care AI scribes live inside clinic software. Small shops need the counter handoff.", MARGIN, 172, 25, color=MUTED)
deck.table(244, [
    (MARGIN, 200, "", False),
    (300, 400, "Clinic scribes such as Doctora and Optha OS", False),
    (760, 368, "Speko", True),
], [
    ["Built for", "Eye clinics and hospitals with records software", "Small optical shops"],
    ["Setup", "Adopt clinic software or connect an EHR", "Open a link. No login, no API keys"],
    ["Output", "Clinical notes for the doctor to approve", "A lab order and a WhatsApp prescription card"],
], row_height=82)
deck.text("Based on each product's public website, November 2026.", MARGIN, 552, 14, color=MUTED)
deck.link("Doctora", "https://doctora.io/", MARGIN, 582)
deck.link("Optha OS", "https://optha.in/", 150, 582)
deck.end()

# 8. Dependencies (required by the brief).
deck.start("What it depends on")
deck.text("Speech input depends on the browser. The prescription workflow also works with text input.", MARGIN, 172, 24, color=MUTED)
deck.text("Dependency", MARGIN, 231, 15, bold=True, color=GREEN)
deck.text("What happens if it gets costly or stops", 335, 231, 15, bold=True, color=GREEN)
deck.row(264, "Browser speech\nrecognition",
    "Support varies by browser. Chrome can send audio to Google's servers and needs internet. If it fails, use a separate dictation tool or type.",
    label_width=263, detail_size=20)
deck.row(360, "Read-back\nvoice",
    "Clips recorded with the open-source Kokoro model ship with the app, so there is no API cost. If audio fails, the device voice or the on-screen values take over.",
    label_width=263, detail_size=20)
deck.row(456, "Wispr Flow",
    "Optional dictation into the text box, with no API integration. The browser mic, typing and the sample flow remain available.",
    label_width=263, detail_size=20)
deck.text("Future option: evaluate a paid Indian-language speech service such as Sarvam. The prototype uses browser speech recognition.", MARGIN, 552, 16, color=MUTED)
deck.link("Browser recognition", BROWSER_SPEECH, MARGIN, 582)
deck.link("Kokoro TTS", KOKORO, 246, 582)
deck.end()

# 9. Running costs and limits.
deck.start("Running costs and limits")
deck.text("The optical rules run in the browser and the prototype requires no API keys.", MARGIN, 173, 25, color=MUTED)
for index, (name, detail) in enumerate([
    ("Prescription checks", "Speko uses its own rules for parsing and checks. It adds no AI model and incurs no per-use model cost for these steps."),
    ("WhatsApp links", "The link opens a message for review. Staff can print or copy the prescription if WhatsApp is unavailable."),
    ("Docker hosting", "The same container can run on another Docker host if hosting becomes unavailable or too expensive."),
    ("Browser storage", "Confirmed records stay in one browser and can be lost if its data is cleared. A real deployment needs a secure database."),
]):
    deck.row(239 + index * 86, name, detail)
deck.end()

# 10. Launch plan.
deck.start("Launch plan", dark=True)
deck.text("One city first: Pune", MARGIN, 176, 31, bold=True, color=LIME)
deck.text(
    "Start where the team can sit in on eye tests in person. Learn how shops record results, then compare a four-week pilot across 10 small shops with the four weeks before.",
    MARGIN, 231, 22, width=495,
)
deck.text(
    "Count the real errors caught by warnings. If copying errors are too rare to matter, rethink the product. If the pilot works, widen to other cities in Maharashtra and explore optical software partners and lens labs.",
    MARGIN, 389, 22, width=495,
)
deck.line(625, 189, 1128, strong=True)
deck.text("Pilot targets", 625, 204, 21, bold=True, color=LIME)
for index, goal in enumerate([
    "50% fewer remakes caused by wrong numbers",
    "Lab order ready within one minute of the test ending",
    "At least 95% of spoken prescriptions confirmed with no more than one voice correction",
    "7 of 10 shops still using Speko and 3 willing to pay",
]):
    top = 256 + index * 76
    deck.line(625, top, 1128)
    deck.text(goal, 625, top + 13, 21, width=485)
deck.text("Targets are proposed. The pilot and growth channels have yet to be tested.", MARGIN, 576, 16, color=MUTED_LIGHT)
deck.end()

deck.save()
