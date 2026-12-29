import { useMemo } from "react";

import type { WasteRecord } from "../data/types";
import { formatMoney, shortDate } from "../lib/format";
import { wasteReport } from "../money/waste";

type Props = {
  records: WasteRecord[];
  now: Date;
  currency: string;
};

function when(iso: string): string {
  return shortDate(iso.slice(0, 10));
}

/**
 * This week's loss, split by reason, then the last ten write-offs. No charts:
 * one figure, one count, a short list.
 */
export function WastePanel({ records, now, currency }: Props) {
  const report = useMemo(() => wasteReport(records, now), [records, now]);

  return (
    <section className="card">
      <header className="card__head">
        <h2>Waste this week</h2>
        <span className="muted small">
          from {when(report.weekStart.toISOString())}
        </span>
      </header>

      {report.count === 0 ? (
        <p className="alert alert--soft">
          Nothing pulled this week. When you pull a line, the reason and the
          money land here.
        </p>
      ) : (
        <>
          <div className="stats stats--waste">
            <div className="stat stat--danger">
              <span className="stat__label">Money lost</span>
              <b>{formatMoney(report.total, currency)}</b>
              <small>this week</small>
            </div>
            <div className="stat">
              <span className="stat__label">Pulled lines</span>
              <b>{report.count}</b>
              <small>{report.count === 1 ? "line pulled" : "lines pulled"}</small>
            </div>
          </div>

          <table className="waste-split">
            <thead>
              <tr>
                <th>Reason</th>
                <th>Lines</th>
                <th>Money</th>
              </tr>
            </thead>
            <tbody>
              {report.byReason.map((entry) => (
                <tr key={entry.reason}>
                  <td>{entry.label}</td>
                  <td>{entry.count}</td>
                  <td>{formatMoney(entry.total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {records.length > 0 ? (
        <>
          <h3 className="subhead">Last ten</h3>
          <ul className="waste-list">
            {report.recent.map((record) => (
              <li key={record.id}>
                <div>
                  <strong>{record.name}</strong>
                  <small>
                    {when(record.createdAt)} · {record.reason === "other" ? record.note || "Other" : reasonWord(record.reason)} ·{" "}
                    {String(record.quantity)} pulled
                  </small>
                </div>
                <span className="waste-list__money">
                  {formatMoney(record.costValue, currency)}
                  {record.basis === "sell" ? <small>at sell price</small> : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

const WORDS: Record<WasteRecord["reason"], string> = {
  expired: "Expired",
  damaged: "Damaged",
  stolen: "Stolen or short",
  scan: "Scanning error",
  other: "Other",
};

function reasonWord(reason: WasteRecord["reason"]): string {
  return WORDS[reason];
}
