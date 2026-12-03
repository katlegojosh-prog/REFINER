import { useMemo, useState } from "react";
import { buildReport } from "@refiner/contract";

import type { Product } from "../data/types";
import { downloadCsv } from "../lib/csv";

type Props = { products: Product[]; now: Date };

export function ReportPanel({ products, now }: Props) {
  const report = useMemo(() => buildReport(products, now), [products, now]);
  const [copied, setCopied] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied("Copied to the clipboard.");
    } catch {
      setCopied("Could not reach the clipboard — select the text and copy it.");
    }
    window.setTimeout(() => setCopied(null), 4000);
  }

  return (
    <div className="stack">
      <section className="card">
        <header className="card__head">
          <h2>Manager report</h2>
          <span className="muted">
            generated from {products.length} lines
          </span>
        </header>
        <p className="note">
          Plain text so it pastes into WhatsApp without losing its shape. The
          same function is tested against a fixed clock, so the numbers do not
          depend on the machine's timezone.
        </p>
        <pre className="report">{report}</pre>
        <div className="form__actions">
          <button className="btn btn--primary" type="button" onClick={copy}>
            Copy for WhatsApp
          </button>
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => downloadCsv(products, now)}
          >
            Export CSV
          </button>
        </div>
        {copied ? <p className="alert alert--ok">{copied}</p> : null}
      </section>
    </div>
  );
}
