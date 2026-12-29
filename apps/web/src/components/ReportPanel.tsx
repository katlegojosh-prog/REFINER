import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  Legend,
  XAxis,
  YAxis,
  ResponsiveContainer,
  LabelList,
} from "recharts";
import { buildReport, daysUntil, formatMoney } from "@refiner/contract";
import { downloadCsv } from "../lib/csv";
import { eventLine, watchProductEvents, type ProductEvent } from "../data/productEvents";
import type { MarkdownRecord, Product, WasteRecord } from "../data/types";
import type { CountSave } from "../lib/saves";
import { savedThisWeek } from "../lib/rules";
import { OrderList } from "./OrderList";
import { SavedCard } from "./SavedCard";
import { WastePanel } from "./WastePanel";

type Props = {
  products: Product[];
  now: Date;
  storeName: string;
  currency: string;
  address: string;
  waste: WasteRecord[];
  markdowns: MarkdownRecord[];
  saves: CountSave[];
  events?: ProductEvent[];
};

const tickStyle = { fill: "currentColor", fontSize: 12 } as const;

function ChartCard({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card">
      <header className="card__head">
        <h2>{title}</h2>
      </header>
      <div className="chart-box" style={{ width: "100%", height: 260 }}>{children}</div>
      <p className="chart-summary">{summary}</p>
    </section>
  );
}

export function ReportPanel({
  products,
  now,
  storeName,
  currency,
  address,
  waste,
  markdowns,
  saves,
  events: eventsProp,
}: Props) {
  const report = useMemo(
    () => buildReport(products, now, storeName, currency),
    [products, now, storeName, currency],
  );
  const saved = useMemo(
    () => savedThisWeek({ products, markdowns, saves, now }),
    [products, markdowns, saves, now],
  );

  const [ownEvents, setOwnEvents] = useState<ProductEvent[]>([]);
  useEffect(() => {
    if (eventsProp) return;
    return watchProductEvents(setOwnEvents, () => setOwnEvents([]));
  }, [eventsProp]);
  const events = eventsProp ?? ownEvents;

  const [orderOpen, setOrderOpen] = useState(false);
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

  const wasteByReason = useMemo(() => {
    const byReason = new Map<string, { reason: string; count: number; total: number }>();
    for (const rec of waste) {
      const key = rec.reason ?? "other";
      const row = byReason.get(key) ?? { reason: key, count: 0, total: 0 };
      row.count += 1;
      row.total += rec.costValue;
      byReason.set(key, row);
    }
    return [...byReason.values()].filter((r) => r.count > 0);
  }, [waste]);
  const wasteTotal = wasteByReason.reduce((s, r) => s + r.total, 0);
  const wasteCount = wasteByReason.reduce((s, r) => s + r.count, 0);

  const expiryBins = useMemo(() => {
    const bins: { label: string; count: number }[] = [
      { label: "Overdue", count: 0 },
      { label: "Today", count: 0 },
      { label: "1–2 days", count: 0 },
      { label: "3–7 days", count: 0 },
      { label: "8–14 days", count: 0 },
    ];
    let count = 0;
    for (const p of products) {
      const d = daysUntil(p.expiry, now);
      if (d === null) continue;
      count += 1;
      if (d < 0) bins[0]!.count += 1;
      else if (d === 0) bins[1]!.count += 1;
      else if (d <= 2) bins[2]!.count += 1;
      else if (d <= 7) bins[3]!.count += 1;
      else if (d <= 14) bins[4]!.count += 1;
    }
    return { bins, count, in14: bins.slice(1).reduce((s, b) => s + b.count, 0) };
  }, [products, now]);

  const stockByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      const cat = p.category?.trim() || "Uncategorised";
      map.set(cat, (map.get(cat) ?? 0) + p.sell * p.qty);
    }
    return [...map.entries()]
      .map(([category, value]) => ({ category, value: Math.round(value * 100) / 100 }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [products]);
  const stockTotal = stockByCat.reduce((s, r) => s + r.value, 0);

  const slowest = useMemo(() => {
    if (!events.length) return { hasData: false, rows: [] as { name: string; days: number }[], summary: "" };
    const firstAdd = new Map<string, number>();
    for (const e of events) {
      if (e.action !== "add") continue;
      const t = new Date(e.created_at).getTime();
      if (!Number.isFinite(t)) continue;
      const cur = firstAdd.get(e.product_name);
      if (cur === undefined || t < cur) firstAdd.set(e.product_name, t);
    }
    if (firstAdd.size < 2) return { hasData: false, rows: [] as { name: string; days: number }[], summary: "" };
    const rows = [...firstAdd.entries()]
      .map(([name, t]) => ({ name, days: Math.max(0, Math.floor((now.getTime() - t) / 86400000)) }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 8);
    const top = rows[0];
    return {
      hasData: rows.length > 1,
      rows,
      summary: top ? `${top.name} has been on the shelf longest (${top.days} days).` : "",
    };
  }, [events, now]);

  const changeLog = useMemo(() => {
    const since = now.getTime() - 30 * 86400000;
    return [...events]
      .filter((e) => new Date(e.created_at).getTime() >= since)
      .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
      .map(eventLine);
  }, [events, now]);

  if (orderOpen) {
    return (
      <OrderList
        products={products}
        saves={saves}
        now={now}
        shopName={storeName}
        onBack={() => setOrderOpen(false)}
      />
    );
  }

  return (
    <div className="stack">
      <section className="card card--tight">
        <div className="row">
          <div className="row__label">
            <b>Order list</b>
            <small>What is short, and how much to buy for 7 days.</small>
          </div>
          <button className="btn btn--primary" type="button" onClick={() => setOrderOpen(true)}>
            Order list
          </button>
        </div>
      </section>

      <SavedCard figure={saved} currency={currency} />

      <ChartCard
        title="Waste by reason"
        summary={wasteByReason.length ? `${wasteCount} lines wasted · ${formatMoney(wasteTotal, currency)} lost` : "No waste recorded yet"}
      >
        {wasteByReason.length ? (
          <ResponsiveContainer>
            <BarChart data={wasteByReason} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="chart-grid" />
              <XAxis dataKey="reason" tick={tickStyle} />
              <YAxis tick={tickStyle} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="total" name="Value lost" fill="var(--danger)" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="count" position="top" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty">No waste recorded yet</p>
        )}
      </ChartCard>

      <ChartCard
        title="Expiry in the next 14 days"
        summary={expiryBins.count ? `${expiryBins.in14} items expire in the next 14 days` : "Not enough sales data yet"}
      >
        {expiryBins.count ? (
          <ResponsiveContainer>
            <BarChart data={expiryBins.bins} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="chart-grid" />
              <XAxis dataKey="label" tick={tickStyle} interval={0} angle={-15} textAnchor="end" height={50} />
              <YAxis tick={tickStyle} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="count" name="Lines" fill="var(--warn)" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="count" position="top" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty">Not enough sales data yet</p>
        )}
      </ChartCard>

      <ChartCard
        title="Stock value by category"
        summary={stockByCat.length ? `${formatMoney(stockTotal, currency)} on the shelf` : "Prices are missing, so the stock value cannot be shown yet. Add prices in Stock."}
      >
        {stockByCat.length ? (
          <ResponsiveContainer>
            <BarChart data={stockByCat} layout="vertical" margin={{ top: 8, right: 48, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="chart-grid" horizontal={false} />
              <XAxis type="number" tick={tickStyle} />
              <YAxis type="category" dataKey="category" tick={tickStyle} width={110} />
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Value" fill="var(--accent)" radius={[0, 4, 4, 0]}>
                <LabelList dataKey="value" position="right" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty">Prices are missing, so the stock value cannot be shown yet. Add prices in Stock.</p>
        )}
      </ChartCard>

      <ChartCard
        title="Slowest sellers"
        summary={slowest.hasData ? slowest.summary : "Not enough sales data yet"}
      >
        {slowest.hasData ? (
          <ResponsiveContainer>
            <BarChart data={slowest.rows} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="chart-grid" />
              <XAxis dataKey="name" tick={tickStyle} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={tickStyle} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="days" name="Days on shelf" fill="var(--ok)" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="days" position="top" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty">Not enough sales data yet</p>
        )}
      </ChartCard>

      <section className="card">
        <header className="card__head">
          <h2>Store report</h2>
          <span className="muted small">{address ? `${address} · ` : ""}generated from {products.length} lines</span>
        </header>
        {products.length === 0 ? (
          <p className="alert alert--soft">Nothing on the shelf yet, so this report has no lines. Open Add and put a line on the shelf first.</p>
        ) : null}
        <p className="note">Plain text so it pastes into WhatsApp without losing its shape.</p>
        <pre className="report report--scroll">{report}</pre>
        <div className="form__actions">
          <button className="btn btn--primary" type="button" onClick={copy}>Copy for WhatsApp</button>
          <button className="btn btn--ghost" type="button" onClick={() => downloadCsv(products, now, storeName)}>Export file</button>
        </div>
        {copied ? <p className="alert alert--ok">{copied}</p> : null}
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Change log</h2>
          <span className="muted small">Last 30 days, newest first</span>
        </header>
        <div className="report-scroll">
          {changeLog.length === 0 ? (
            <p className="alert alert--soft">No changes in the last 30 days.</p>
          ) : (
            <pre className="report report--scroll-inner">{changeLog.join("\n")}</pre>
          )}
        </div>
        <p className="note">Scroll inside the box to see older changes.</p>
      </section>

      <WastePanel records={waste} now={now} currency={currency} />
    </div>
  );
}
