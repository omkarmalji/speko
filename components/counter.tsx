import { ArrowLeft, CheckCircle, ClipboardText, Printer, WhatsappLogo } from "@phosphor-icons/react";
import { useState } from "react";
import type { Issue } from "../lib/checks";
import type { Grid } from "../lib/prescription";
import { prescriptionText } from "../lib/readback";
import { type Customer, whatsappLink } from "../lib/samples";
import { PrescriptionGrid } from "./grid";

export type Lab = { shop: string; lens: string; frame: string };
export type Order = { id: string; date: string; saved: boolean; warnings: Issue[] };
export const defaultLab: Lab = { shop: "", lens: "Single vision", frame: "" };
export const orderDate = (date: string) => new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeZone: "Asia/Kolkata",
}).format(new Date(date));

export function Counter({ customer, grid, lab, order, onEdit, onNew }: {
  customer: Customer; grid: Grid; lab: Lab; order: Order; onEdit(): void; onNew(): void;
}) {
  const [printKind, setPrintKind] = useState<"lab" | "card">("lab");
  const [copied, setCopied] = useState("");
  const shop = lab.shop.trim() || "Speko Optical";
  const date = orderDate(order.date);
  const message = [shop, "Prescription for " + customer.name, date, prescriptionText(grid)].join("\n");
  function print(kind: "lab" | "card") {
    setPrintKind(kind);
    requestAnimationFrame(() => window.print());
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("Prescription copied.");
    } catch {
      setCopied("Could not copy. You can print or open WhatsApp.");
    }
  }
  return <main className="shell counter" data-print={printKind}>
    <div className="page-heading nonprint">
      <div><p className="eyebrow"><CheckCircle size={17} weight="fill" /> Confirmed by optometrist</p><h1 tabIndex={-1}>Ready for the counter.</h1>
        <p>{order.saved ? "Prescription saved in this browser." : "Prescription confirmed. Browser storage is unavailable."}</p></div>
      <div className="heading-actions">
        <button className="button ghost" onClick={onEdit}><ArrowLeft size={18} /> Edit test</button>
        <button className="button primary" onClick={onNew}>New eye test</button>
      </div>
    </div>
    <div className="counter-layout">
      <section className="paper lab-paper">
        <div className="paper-heading"><div><p>{shop}</p><h2>Lab order</h2></div><span className="order-id">{order.id}</span></div>
        <dl className="metadata"><div><dt>Customer</dt><dd>{customer.name}{customer.sample ? " (sample)" : ""}</dd></div>
          <div><dt>Date</dt><dd>{date}</dd></div><div><dt>Lens type</dt><dd>{lab.lens}</dd></div>
          <div><dt>Frame</dt><dd>{lab.frame.trim() || "Not specified"}</dd></div></dl>
        <PrescriptionGrid grid={grid} />
        {order.warnings.length > 0 && <div className="accepted"><strong>Checked by optometrist</strong>
          <ul>{[...new Set(order.warnings.map(issue => issue.text))].map(text => <li key={text}>{text}</li>)}</ul></div>}
        <button className="button paper-action nonprint" onClick={() => print("lab")}><Printer size={19} /> Print lab order</button>
      </section>
      <section className="paper card-paper">
        <div className="paper-heading"><div><p>{shop}</p><h2>Prescription card</h2></div></div>
        <dl className="metadata"><div><dt>Customer</dt><dd>{customer.name}{customer.sample ? " (sample)" : ""}</dd></div><div><dt>Date</dt><dd>{date}</dd></div></dl>
        <PrescriptionGrid grid={grid} />
        <div className="card-actions nonprint">
          <a className="button primary" href={whatsappLink(customer, message)} target="_blank" rel="noreferrer"><WhatsappLogo size={20} /> Send on WhatsApp</a>
          <button className="button paper-action" onClick={copy}><ClipboardText size={18} /> Copy</button>
          <button className="button paper-action" onClick={() => print("card")}><Printer size={18} /> Print</button>
        </div>
        {customer.sample && <p className="sample-note nonprint">Sample card opens WhatsApp without a recipient.</p>}
        <p className="copy-status nonprint" role="status">{copied}</p>
      </section>
    </div>
  </main>;
}
