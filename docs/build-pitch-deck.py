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
        self.text(f"{self.page:02d} / 07", WIDTH - 127, 627, 12, color=self.muted)
        self.pdf.showPage()

    def row(self, top, label, detail, *, label_width=245, detail_size=21):
        self.line(MARGIN, top, WIDTH - MARGIN)
        self.text(label, MARGIN, top + 17, 20, bold=True, width=label_width - 20)
        self.text(detail, MARGIN + label_width, top + 16, detail_size, color=self.muted)

    def save(self):
        self.pdf.save()


deck = Deck(Path(__file__).with_name("pitch-deck.pdf"))

deck.start("Problem and solution", dark=True)
deck.text("Speak the eye test.", MARGIN, 201, 47, bold=True, width=620)
deck.text("Get a checked prescription.", MARGIN, 261, 42, bold=True, width=650, color=LIME)
deck.text(
    "In small optical shops, copying a handwritten result into a lab order can drop a minus sign, change an axis or swap eyes.",
    MARGIN, 347, 23, width=585,
)
deck.text(
    "Speko captures dictated results and asks the optometrist to verify the values before the order goes to the counter.",
    MARGIN, 448, 23, width=585,
)
deck.line(788, 220, 1128, strong=True)
deck.text("23.5%", 788, 231, 57, bold=True, color=LIME)
deck.text(
    "Share of spectacle reassessments attributed to documentation (12.7%) or transcription (10.8%) errors.",
    788, 307, 20, width=325,
)
deck.text(
    "One tertiary eye care centre. Overall reassessment was about 0.5%. The error rate in small shops is unknown.",
    788, 428, 17, color=MUTED_LIGHT, width=325,
)
deck.link("Arumugam, Singh and Ramani, 2018", STUDY, 788, 554)
deck.end()

deck.start("Prescription workflow")
deck.text("The optometrist approves the result before it reaches the counter.", MARGIN, 174, 25, color=MUTED)
workflow = [
    ("Capture", "Speak the measurement in English, Hindi or Hinglish. Speko fills the right and left eyes, powers, axis and pupillary distance."),
    ("Review", "Speko reads the values back, asks about unclear signs or numbers and flags changes from the last confirmed test."),
    ("Correct and confirm", "Say a correction to change one field. Missing required values block confirmation. The optometrist can accept flagged warnings."),
    ("Hand off", "Confirmation creates a printable lab order and a customer prescription card that staff can print, copy or share on WhatsApp."),
]
for index, (name, detail) in enumerate(workflow):
    deck.row(241 + index * 83, name, detail)
deck.link("Prototype source on GitHub", REPO, MARGIN, 582)
deck.link("Live guided demo", LIVE, 300, 582)
deck.end()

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
deck.text("These are separate national estimates. Speko starts with small shops around Thane.", MARGIN, 579, 15, color=MUTED)
deck.end()

deck.start("Related products")
deck.text(
    "Speko focuses on the optometrist-to-counter handoff in small Indian optical shops.",
    MARGIN, 172, 25, color=MUTED,
)
for index, (name, detail, url) in enumerate([
    ("Doctora", "Its optometry AI scribe drafts structured refraction and other exam fields for a clinician to confirm before writing to the EHR.", "https://doctora.io/"),
    ("Optha OS", "Indian eye clinic software that offers AI dictation and drafts clinical notes for doctor approval.", "https://optha.in/"),
    ("DrHelper PRO", "Its EMR supports ophthalmology prescriptions. Its site lists Hindi and Marathi voice-to-prescription dictation as coming soon.", "https://drhelper.in/"),
]):
    top = 239 + index * 108
    deck.row(top, name, detail)
    deck.link("Product site", url, MARGIN, top + 49)
deck.end()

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

deck.start("Storage, sharing and hosting")
deck.text("The optical rules run in the browser and the prototype requires no API keys.", MARGIN, 173, 25, color=MUTED)
for index, (name, detail) in enumerate([
    ("Prescription checks", "Speko uses its own rules for parsing and checks. It adds no AI model and incurs no per-use model cost for these steps."),
    ("WhatsApp links", "The link opens a message for review. Staff can print or copy the prescription if WhatsApp is unavailable."),
    ("Docker hosting", "The same container can run on another Docker host if hosting becomes unavailable or too expensive."),
    ("Browser storage", "Confirmed records stay in one browser and can be lost if its data is cleared. A real deployment needs a secure database."),
]):
    deck.row(239 + index * 86, name, detail)
deck.end()

deck.start("Launch plan", dark=True)
deck.text("First pilot in and around Thane", MARGIN, 176, 31, bold=True, color=LIME)
deck.text(
    "Talk to local optometrists about how they record tests and where copying goes wrong. Then compare a four-week pilot across 10 small shops with the preceding four weeks.",
    MARGIN, 231, 22, width=495,
)
deck.text(
    "Count the actual errors caught by warnings. If copying errors are too rare to matter, rethink the product. If the pilot supports it, explore optical software partners and lens labs.",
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
