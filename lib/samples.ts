import { parseTranscript } from "./parser";
import { emptyGrid, type Grid } from "./prescription";

export type Customer = { name: string; phone: string; sample?: boolean };
export type RecordEntry = { grid: Grid; date: string };
export const sampleCustomers: Customer[] = [
  { name: "Anaya Shah", phone: "0000000001", sample: true },
  { name: "Kabir Rao", phone: "0000000002", sample: true },
  { name: "Meera Joshi", phone: "0000000003", sample: true },
];
export const samples = [
  {
    title: "English result", detail: "Two eyes and near add",
    text: "Right: minus two twenty-five, minus point seven five, axis one seventy-five. Left: minus two, minus one, axis five. Add plus one seventy-five. PD 62.",
    alternatives: [],
  },
  {
    title: "Hinglish correction", detail: "A value corrected mid-sentence",
    text: "Daahina sphere minus sava do, nahi, minus dhai, cylinder minus point five, axis pe ninety. Baayan sphere minus do, cylinder minus point seven five, axis pe das. Add plus paune do. PD 61.",
    alternatives: [],
  },
  {
    title: "Unclear axis", detail: "Fifteen or fifty?",
    text: "Right sphere -2.30 cylinder -0.75 axis 175. Left sphere -2 cylinder -1 axis fifteen. Add +1.75. PD 62.",
    alternatives: ["Right sphere -2.30 cylinder -0.75 axis 175. Left sphere -2 cylinder -1 axis fifty. Add +1.75. PD 62."],
  },
] as const;

const previous = [
  "Right sphere -2 cylinder -0.75 axis 175. Left sphere -1.75 cylinder -1 axis 5. Add +1.50. PD 62.",
  "Right sphere -2.25 cylinder -0.50 axis 90. Left sphere -2 cylinder -0.75 axis 10. Add +1.75. PD 61.",
  "Right sphere -2.25 cylinder -0.75 axis 175. Left sphere -2 cylinder -1 axis 15. Add +1.75. PD 62.",
];
const key = "speko:prescriptions:v1";

export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

export function previousFor(customer: Customer): RecordEntry | undefined {
  const phone = normalizePhone(customer.phone);
  if (!phone) return;
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}")[phone] as RecordEntry | undefined;
    if (stored) return stored;
  } catch {
    // Storage may be unavailable or cleared by the browser.
  }
  const index = sampleCustomers.findIndex(sample => sample.phone === phone);
  if (index >= 0) return {
    grid: { ...emptyGrid(), ...parseTranscript(previous[index]).patch },
    date: "2026-10-20T06:00:00Z",
  };
}

export function savePrescription(customer: Customer, entry: RecordEntry) {
  const phone = normalizePhone(customer.phone);
  if (!phone || (customer.sample && !sampleCustomers.some(sample => sample.phone === phone))) return false;
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(key, JSON.stringify({ ...stored, [phone]: entry }));
    return true;
  } catch {
    return false;
  }
}

export function resetDemoData() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const sample of sampleCustomers) delete stored[sample.phone];
    localStorage.setItem(key, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

export function whatsappLink(customer: Customer, message: string) {
  const phone = normalizePhone(customer.phone);
  const recipient = customer.sample || !/^[6-9]\d{9}$/.test(phone) ? "" : "91" + phone;
  return "https://wa.me/" + recipient + "?text=" + encodeURIComponent(message);
}
