import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  isPlausibleBarcode,
  parseCalendarDate,
  type ProductInput,
} from "@refiner/contract";

import type { Product } from "../data/types";
import { friendlyError } from "../lib/errors";
import { resizePhoto } from "../lib/photo";
import { findBarcodeDuplicate, mergeInput } from "../lib/duplicates";
import {
  DATE_CHOICES,
  chipFor,
  expiryForChip,
  isDateMissing,
} from "../lib/dates";
import { formatMoney, shortDate } from "../lib/format";
import { ExistingProductSheet, ScanSheet } from "./ProductPopups";
import { ScanIcon } from "./icons";

/** The last choice in both pick-lists: type a value that is not there yet. */
const OTHER = "__other__";

type Props = {
  editing: Product | null;
  products: readonly Product[];
  currency: string;
  /** The shop's own sizes and categories, from Settings → Lists. */
  sizes: readonly string[];
  categories: readonly string[];
  /** Save a newly typed size or category in its list. */
  onAddValue: (kind: "size" | "category", value: string) => void;
  /** A fresh shop with nothing on the shelf yet. */
  firstRun?: boolean;
  /** A Staff member sees the price and category but cannot change them. */
  priceLocked?: boolean;
  onSubmit: (input: ProductInput) => Promise<void>;
  onMerge: (existing: Product, input: ProductInput) => Promise<void>;
  onCancel: () => void;
};

type FormState = {
  barcode: string;
  name: string;
  size: string;
  category: string;
  qty: string;
  buy: string;
  sell: string;
  expiry: string;
  note: string;
  photo: string | null | undefined;
};

const BLANK: FormState = {
  barcode: "",
  name: "",
  size: "",
  category: "",
  qty: "1",
  buy: "",
  sell: "",
  expiry: "",
  note: "",
  photo: undefined,
};

function toForm(product: Product | null): FormState {
  if (!product) return BLANK;
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: String(product.qty),
    buy: String(product.buy),
    sell: String(product.sell),
    expiry: product.expiry,
    note: product.note,
    photo: (product as Product & { photo?: string | null }).photo ?? undefined,
  };
}

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A saved value that is not in the list opens the "Other" box, not a blank. */
function pickFor(value: string, list: readonly string[]): string {
  if (!value) return "";
  return list.includes(value) ? value : OTHER;
}

export function ProductForm({
  editing,
  products,
  currency,
  sizes,
  categories,
  onAddValue,
  firstRun = false,
  priceLocked = false,
  onSubmit,
  onMerge,
  onCancel,
}: Props) {
  const [form, setForm] = useState<FormState>(() => toForm(editing));
  const [sizePick, setSizePick] = useState<string>(() =>
    pickFor(editing?.size ?? "", sizes),
  );
  const [sizeNew, setSizeNew] = useState<string>(() =>
    sizes.includes(editing?.size ?? "") ? "" : (editing?.size ?? ""),
  );
  const [categoryPick, setCategoryPick] = useState<string>(() =>
    pickFor(editing?.category ?? "", categories),
  );
  const [categoryNew, setCategoryNew] = useState<string>(() =>
    categories.includes(editing?.category ?? "") ? "" : (editing?.category ?? ""),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [existingHit, setExistingHit] = useState<Product | null>(null);
  const [catalogueHint, setCatalogueHint] = useState<string | null>(null);
  const [cataloguePending, setCataloguePending] = useState(false);
  const [photoPending, setPhotoPending] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const scanTriggerRef = useRef<HTMLElement | null>(null);
  // True once a scan is accepted or the pop-up is closing: one detection only.
  const scanLock = useRef(false);
  const photoPickId = useRef(0);
  const lastLookupBarcode = useRef("");
  const nameFromLookup = useRef(false);
  const sizeFromLookup = useRef(false);

  useEffect(() => {
    setForm(toForm(editing));
    setSizePick(pickFor(editing?.size ?? "", sizes));
    setSizeNew(sizes.includes(editing?.size ?? "") ? "" : (editing?.size ?? ""));
    setCategoryPick(pickFor(editing?.category ?? "", categories));
    setCategoryNew(
      categories.includes(editing?.category ?? "")
        ? ""
        : (editing?.category ?? ""),
    );
    setError(null);
    setSaved(false);
    setScanning(false);
    setScanError(null);
    setExistingHit(null);
    scanLock.current = true;
    setPhotoPending(false);
    setPhotoError(null);
    setCatalogueHint(null);
    setCataloguePending(false);
    lastLookupBarcode.current = "";
    nameFromLookup.current = false;
    sizeFromLookup.current = false;
    // The lists are read once per edit; a new value is saved after the submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  useEffect(() => {
    const code = form.barcode.trim();
    if (code.length < 8) {
      lastLookupBarcode.current = "";
      setCatalogueHint(null);
      setCataloguePending(false);
      return;
    }
    if (!/^\d{8,14}$/.test(code)) {
      lastLookupBarcode.current = "";
      return;
    }
    if (code === lastLookupBarcode.current) return;
    lastLookupBarcode.current = code;

    const controller = new AbortController();
    setCataloguePending(true);
    setCatalogueHint(null);
    fetch("/api/product-lookup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ barcode: code }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("lookup failed");
        return response.json() as Promise<{
          found?: boolean;
          name?: string | null;
          size?: string | null;
        }>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setCataloguePending(false);
        if (!data?.found) {
          setCatalogueHint(null);
          return;
        }
        const hitName = typeof data.name === "string" ? data.name : "";
        const hitSize = typeof data.size === "string" ? data.size : "";
        if (hitName) {
          setForm((current) => {
            if (current.name.trim() !== "" && !nameFromLookup.current) {
              return current;
            }
            nameFromLookup.current = true;
            return { ...current, name: hitName };
          });
        }
        if (hitSize) {
          const currentSize =
            sizePick === OTHER ? sizeNew.trim() : sizePick;
          if (currentSize === "" || sizeFromLookup.current) {
            sizeFromLookup.current = true;
            if (sizes.includes(hitSize)) {
              setSizePick(hitSize);
              setSizeNew("");
            } else {
              setSizePick(OTHER);
              setSizeNew(hitSize);
            }
          }
        }
        if (hitName) setCatalogueHint(`Found in catalogue: ${hitName}`);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setCataloguePending(false);
        setCatalogueHint(null);
      });
    return () => controller.abort();
    // The size list is read once per edit, so it is safe to read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.barcode]);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const sizeValue = sizePick === OTHER ? sizeNew.trim() : sizePick;
  const categoryValue =
    categoryPick === OTHER ? categoryNew.trim() : categoryPick;

  function openScan(trigger: HTMLElement | null) {
    scanTriggerRef.current = trigger;
    scanLock.current = false;
    setScanError(null);
    setScanning(true);
  }

  function closeScan() {
    scanLock.current = true;
    setScanning(false);
    setScanError(null);
  }

  function closeExisting() {
    if (busy) return;
    setExistingHit(null);
  }

  function acceptScan(code: string) {
    if (scanLock.current) return;
    if (!isPlausibleBarcode(code)) {
      setScanError(`"${code}" does not look like a barcode. Type it instead.`);
      return;
    }
    scanLock.current = true;
    setScanError(null);
    set("barcode", code);
    setError(null);
    // Close the scan pop-up first, so only one pop-up is ever mounted.
    setScanning(false);
    if (!editing) {
      const hit = findBarcodeDuplicate(products, code);
      if (hit) setExistingHit(hit);
    }
  }

  function toInput(): ProductInput {
    return {
      barcode: form.barcode,
      name: form.name,
      size: sizeValue,
      category: categoryValue,
      qty: toNumber(form.qty),
      buy: toNumber(form.buy),
      sell: toNumber(form.sell),
      expiry: form.expiry,
      note: form.note,
      photo: form.photo,
    };
  }

  /** A newly typed value joins its list, so the next line can pick it. */
  function rememberTypedValues() {
    if (sizePick === OTHER && sizeValue) onAddValue("size", sizeValue);
    if (categoryPick === OTHER && categoryValue) {
      onAddValue("category", categoryValue);
    }
  }

  function blank() {
    setForm(BLANK);
    setSizePick("");
    setSizeNew("");
    setCategoryPick("");
    setCategoryNew("");
    setScanning(false);
    setScanError(null);
    setExistingHit(null);
    setError(null);
  }

  function openPhotoPicker() {
    photoInputRef.current?.click();
  }

  function removePhoto() {
    photoPickId.current += 1;
    setPhotoPending(false);
    setPhotoError(null);
    setForm((current) => ({ ...current, photo: null }));
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  async function handlePhotoFile(file: File | null) {
    if (!file) return;
    const pickId = ++photoPickId.current;
    setPhotoError(null);
    setPhotoPending(true);
    try {
      const resized = await resizePhoto(file);
      if (pickId !== photoPickId.current) return;
      setForm((current) => ({ ...current, photo: resized }));
    } catch (caught) {
      if (pickId !== photoPickId.current) return;
      setPhotoError(
        caught instanceof Error ? caught.message : "That photo could not be read.",
      );
    } finally {
      if (pickId === photoPickId.current) setPhotoPending(false);
    }
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Give the product a name.");
      return;
    }
    // An empty date is the honest "Not sure", set by its chip.
    if (form.expiry.trim() && parseCalendarDate(form.expiry) === null) {
      setError("That date is not a real date. Tap a date chip.");
      return;
    }
    if (sizePick === OTHER && !sizeValue) {
      setError("Type the new size, or pick one from the list.");
      return;
    }
    if (categoryPick === OTHER && !categoryValue) {
      setError("Type the new category, or pick one from the list.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await onSubmit(toInput());
      rememberTypedValues();
      setSaved(true);
      blank();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  /** Add the typed quantity to the line that already has this barcode. */
  async function mergeInto(existing: Product) {
    // A merge only needs the quantity. A blank date keeps the saved date.
    if (form.expiry.trim() && parseCalendarDate(form.expiry) === null) {
      setError(
        "That date is not a real date. Leave it blank to keep the saved date.",
      );
      return;
    }
    if (sizePick === OTHER && !sizeValue) {
      setError("Type the new size, or pick one from the list.");
      return;
    }
    if (categoryPick === OTHER && !categoryValue) {
      setError("Type the new category, or pick one from the list.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onMerge(existing, toInput());
      rememberTypedValues();
      setExistingHit(null);
      blank();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    blank();
    setSaved(false);
  }

  const now = new Date();
  const dateChip = chipFor(form.expiry, now);
  const margin = toNumber(form.sell) - toNumber(form.buy);
  // An edit is not a duplicate of itself. A blank or new barcode matches nothing.
  const duplicate = editing
    ? null
    : findBarcodeDuplicate(products, form.barcode);
  const mergedPreview = duplicate ? mergeInput(duplicate, toInput()) : null;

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

      {firstRun && !editing ? (
        <p className="alert alert--soft">
          Add your first line. Scan the barcode or type the digits, then give the
          name. The name is the only field you must fill in; the date can wait if
          the case does not show one.
        </p>
      ) : null}

      <div className="field-grid">
        <label className="field">
          <span>Barcode</span>
          <div className="field__row">
            <input
              ref={barcodeInputRef}
              value={form.barcode}
              onChange={(event) => set("barcode", event.target.value)}
              placeholder="6001240100011"
              inputMode="numeric"
              maxLength={64}
            />
            <button
              type="button"
              className="btn btn--small btn--scan"
              onClick={(event) =>
                scanning ? closeScan() : openScan(event.currentTarget)
              }
              aria-expanded={scanning}
              disabled={busy}
            >
              <ScanIcon size={16} />
              {scanning ? "Close" : "Scan"}
            </button>
          </div>
        </label>
        <label className="field">
          <span>Product name *</span>
          <input
            value={form.name}
            onChange={(event) => {
              nameFromLookup.current = false;
              set("name", event.target.value);
            }}
            placeholder="Clover Full Cream Milk"
            maxLength={120}
          />
        </label>
        <div className="field">
          <span>Size</span>
          <select
            value={sizePick}
            aria-label="Size"
            onChange={(event) => {
              sizeFromLookup.current = false;
              setSizePick(event.target.value);
            }}
          >
            <option value="">Pick a size</option>
            {sizes.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
            <option value={OTHER}>Other</option>
          </select>
          {sizePick === OTHER ? (
            <input
              value={sizeNew}
              aria-label="New size"
              placeholder="500 ml"
              maxLength={40}
              onChange={(event) => {
                sizeFromLookup.current = false;
                setSizeNew(event.target.value);
              }}
            />
          ) : null}
        </div>
        <div className="field">
          <span>Category</span>
          {priceLocked ? (
            <>
              <p className="locked-value">{categoryValue || "No category"}</p>
              <small className="field__hint">
                Only the owner or a manager can change this.
              </small>
            </>
          ) : (
            <>
              <select
                value={categoryPick}
                aria-label="Category"
                onChange={(event) => setCategoryPick(event.target.value)}
              >
                <option value="">No category</option>
                {categories.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
                <option value={OTHER}>Other</option>
              </select>
              {categoryPick === OTHER ? (
                <input
                  value={categoryNew}
                  aria-label="New category"
                  placeholder="Frozen"
                  maxLength={40}
                  onChange={(event) => setCategoryNew(event.target.value)}
                />
              ) : null}
            </>
          )}
        </div>
        <label className="field">
          <span>Units</span>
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
        <div className="field">
          <span>Shelf price</span>
          {priceLocked ? (
            <>
              <p className="locked-value">
                {form.sell.trim()
                  ? formatMoney(toNumber(form.sell), currency)
                  : "No price yet"}
              </p>
              <small className="field__hint">
                Only the owner or a manager can change this.
              </small>
            </>
          ) : (
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={form.sell}
              onChange={(event) => set("sell", event.target.value)}
              placeholder="21.99"
              aria-label="Shelf price"
            />
          )}
        </div>
        <div className="field">
          <span>Use by date</span>
          <input
            type="date"
            aria-label="Use by date"
            value={form.expiry}
            onChange={(event) => set("expiry", event.target.value)}
          />
          <div className="chips">
            {DATE_CHOICES.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className={dateChip === choice.id ? "chip is-on" : "chip"}
                aria-pressed={dateChip === choice.id}
                onClick={() => set("expiry", expiryForChip(choice.id, now))}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <small className="field__hint">
            Use the date on the case.
            {isDateMissing(form.expiry)
              ? " Not sure: the row shows a grey Date missing tag."
              : ""}
          </small>
        </div>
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

      <div className="field field--wide">
        <span>Photo</span>
        {form.photo ? (
          <img className="row-photo" src={form.photo} alt="Product photo preview" />
        ) : (
          <div className="row-photo row-photo--empty" aria-hidden="true" />
        )}
        <div className="form__actions">
          {!form.photo ? (
            <button type="button" className="btn btn--small" onClick={openPhotoPicker}>
              Add photo
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--small" onClick={openPhotoPicker}>
                Change photo
              </button>
              <button type="button" className="btn btn--small btn--ghost" onClick={removePhoto}>
                Remove photo
              </button>
            </>
          )}
        </div>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          aria-label="Photo"
          onChange={(event) => void handlePhotoFile(event.target.files?.[0] ?? null)}
        />
        {photoPending ? <p>Reading photo...</p> : null}
        {photoError ? <p className="alert alert--error">{photoError}</p> : null}
      </div>

      {scanning ? (
        <ScanSheet
          onDetected={acceptScan}
          onClose={closeScan}
          error={scanError}
          returnFocus={() =>
            (scanTriggerRef.current?.isConnected
              ? scanTriggerRef.current
              : barcodeInputRef.current
            )?.focus()
          }
        />
      ) : null}

      {existingHit ? (
        <ExistingProductSheet
          product={existingHit}
          input={toInput()}
          currency={currency}
          busy={busy || photoPending}
          error={error}
          onMerge={() => void mergeInto(existingHit)}
          onClose={closeExisting}
          returnFocus={() => barcodeInputRef.current?.focus()}
        />
      ) : null}

      {duplicate && mergedPreview ? (
        <div className="alert alert--warn">
          <p>
            <b>{duplicate.name}</b>
            {duplicate.size ? ` ${duplicate.size}` : ""} already has barcode{" "}
            {duplicate.barcode}:             {duplicate.qty} in stock, use by{" "}
            {duplicate.expiry ? shortDate(duplicate.expiry) : "a date we do not have"}.
          </p>
          <p>
            Merge the quantity into that line and it becomes{" "}
            {mergedPreview.qty} in stock, use by{" "}
            {mergedPreview.expiry ? shortDate(mergedPreview.expiry) : "a date we do not have"}.
            Its name, size and prices stay. Or add it as a second line:
            use the Add to stock button below.
          </p>
          <button
            type="button"
            className="btn btn--small btn--primary"
            onClick={() => void mergeInto(duplicate)}
            disabled={busy}
          >
            Merge {String(toNumber(form.qty))} into that line
          </button>
        </div>
      ) : null}

      {form.buy || form.sell ? (
        <p className="note">
          Profit per unit: <b>{formatMoney(margin, currency)}</b>
          {margin < 0 ? " — selling below cost." : ""}
        </p>
      ) : null}

      {error ? <p className="alert alert--error">{error}</p> : null}
      {cataloguePending ? <p className="muted small">Looking up catalogue…</p> : null}
      {catalogueHint ? <p className="muted small">{catalogueHint}</p> : null}
      {saved && !error ? (
        <p className="alert alert--ok">Product saved.</p>
      ) : null}

      <div className="form__actions">
        <button className="btn btn--primary" type="submit" disabled={busy || photoPending}>
          {busy ? "Saving…" : "Save product"}
        </button>
        <button
          className="btn btn--ghost"
          type="button"
          onClick={() => (editing ? onCancel() : reset())}
        >
          {editing ? "Cancel edit" : "Clear"}
        </button>
      </div>

      {/* The scan action sits at the bottom, where a thumb reaches it. */}
      <div className="scan-cta">
        <button
          className="btn btn--primary"
          type="button"
          onClick={(event) =>
            scanning ? closeScan() : openScan(event.currentTarget)
          }
          aria-expanded={scanning}
          disabled={busy}
        >
          <ScanIcon size={18} /> Scan a barcode
        </button>
      </div>
    </form>
  );
}
