import { useEffect, useState, type FormEvent } from "react";
import {
  isPlausibleBarcode,
  parseCalendarDate,
  type ProductInput,
} from "@refiner/contract";

import type { Product } from "../data/types";
import { errorMessage } from "../data/types";
import { money } from "@refiner/contract";
import { BarcodeScanner } from "./BarcodeScanner";

type Props = {
  editing: Product | null;
  onSubmit: (input: ProductInput) => Promise<void>;
  onCancel: () => void;
};

type FormState = {
  barcode: string;
  name: string;
  size: string;
  qty: string;
  buy: string;
  sell: string;
  expiry: string;
  note: string;
};

const BLANK: FormState = {
  barcode: "",
  name: "",
  size: "",
  qty: "1",
  buy: "",
  sell: "",
  expiry: "",
  note: "",
};

function toForm(product: Product | null): FormState {
  if (!product) return BLANK;
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    qty: String(product.qty),
    buy: String(product.buy),
    sell: String(product.sell),
    expiry: product.expiry,
    note: product.note,
  };
}

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ProductForm({ editing, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(() => toForm(editing));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    setForm(toForm(editing));
    setError(null);
    setSaved(false);
    setScanning(false);
  }, [editing]);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function acceptScan(code: string) {
    if (!isPlausibleBarcode(code)) {
      setError(`"${code}" does not look like a barcode. Type it instead.`);
      return;
    }
    set("barcode", code);
    setScanning(false);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Give the product a name.");
      return;
    }
    if (parseCalendarDate(form.expiry) === null) {
      setError("Pick a real expiry date (YYYY-MM-DD).");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await onSubmit({
        barcode: form.barcode,
        name: form.name,
        size: form.size,
        qty: toNumber(form.qty),
        buy: toNumber(form.buy),
        sell: toNumber(form.sell),
        expiry: form.expiry,
        note: form.note,
      });
      setSaved(true);
      setForm(BLANK);
      setScanning(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const margin = toNumber(form.sell) - toNumber(form.buy);

  return (
    <form className="card form" onSubmit={submit}>
      <header className="card__head">
        <h2>{editing ? "Edit line" : "Add a shelf line"}</h2>
        {editing ? (
          <span className="muted small">added {editing.createdAt.slice(0, 10)}</span>
        ) : (
          <span className="muted small">scan, then confirm the details</span>
        )}
      </header>

      <div className="field-grid">
        <label className="field">
          <span>Barcode</span>
          <div className="field__row">
            <input
              value={form.barcode}
              onChange={(event) => set("barcode", event.target.value)}
              placeholder="6001240100011"
              inputMode="numeric"
              maxLength={64}
            />
            <button
              type="button"
              className="btn btn--small btn--scan"
              onClick={() => setScanning((value) => !value)}
              aria-expanded={scanning}
            >
              {scanning ? "Close" : "📷 Scan"}
            </button>
          </div>
        </label>
        <label className="field">
          <span>Product name *</span>
          <input
            value={form.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Clover Full Cream Milk"
            maxLength={120}
          />
        </label>
        <label className="field">
          <span>Size</span>
          <input
            value={form.size}
            onChange={(event) => set("size", event.target.value)}
            placeholder="1L / 700g / 250ml"
            maxLength={40}
          />
        </label>
        <label className="field">
          <span>Quantity</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={form.qty}
            onChange={(event) => set("qty", event.target.value)}
          />
        </label>
        <label className="field">
          <span>Cost price</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={form.buy}
            onChange={(event) => set("buy", event.target.value)}
            placeholder="15.99"
          />
        </label>
        <label className="field">
          <span>Shelf price</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={form.sell}
            onChange={(event) => set("sell", event.target.value)}
            placeholder="21.99"
          />
        </label>
        <label className="field">
          <span>Expiry date *</span>
          <input
            type="date"
            value={form.expiry}
            onChange={(event) => set("expiry", event.target.value)}
          />
        </label>
        <label className="field field--wide">
          <span>Note</span>
          <input
            value={form.note}
            onChange={(event) => set("note", event.target.value)}
            placeholder="Chilled aisle, check daily"
            maxLength={500}
          />
        </label>
      </div>

      {scanning ? <BarcodeScanner onDetected={acceptScan} /> : null}

      {form.buy || form.sell ? (
        <p className="note">
          Margin per unit: <b>{money(margin)}</b>
          {margin < 0 ? " — selling below cost." : ""}
        </p>
      ) : null}

      {error ? <p className="alert alert--error">{error}</p> : null}
      {saved && !error ? (
        <p className="alert alert--ok">Saved at generation 4.</p>
      ) : null}

      <div className="form__actions">
        <button className="btn btn--primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Add to stock"}
        </button>
        <button className="btn btn--ghost" type="button" onClick={onCancel}>
          {editing ? "Cancel edit" : "Clear"}
        </button>
      </div>
    </form>
  );
}
