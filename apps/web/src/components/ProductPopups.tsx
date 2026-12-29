import { useEffect, useRef } from "react";

import type { Product, ProductInput } from "../data/types";
import { mergeInput } from "../lib/duplicates";
import { formatMoney, shortDate } from "../lib/format";
import {
  hasAnyPackPhotoDetails,
  packPhotoFieldText,
  type PackPhotoDetails,
} from "../lib/packPhotoRead";
import {
  lookupSourceHost,
  lookupSourceLabel,
  type ProductLookupHit,
} from "../lib/productLookup";
import { BarcodeScanner } from "./BarcodeScanner";

/**
 * The two pop-ups on the Add product form: the camera scanner and the details
 * of a product that already has the scanned barcode. Both reuse the `.sheet`
 * styles, lock the page behind them, trap Tab inside the panel, close on
 * Escape, the backdrop, or the Close button, and return focus on close.
 */

function useDialog(
  open: boolean,
  onClose: () => void,
  panelRef: React.RefObject<HTMLDivElement>,
  initialFocusRef: React.RefObject<HTMLElement>,
  returnFocus: (() => void) | undefined,
): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const returnRef = useRef(returnFocus);
  returnRef.current = returnFocus;

  useEffect(() => {
    if (!open) return;
    // Hide the phone keyboard before the pop-up takes focus.
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    document.body.classList.add("is-sheet");
    initialFocusRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !panel.contains(current)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (current === last || !panel.contains(current)) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("is-sheet");
      returnRef.current?.();
    };
  }, [open, panelRef, initialFocusRef]);
}

type ScanSheetProps = {
  onDetected: (code: string) => void;
  onClose: () => void;
  /** An invalid scanned code; shown inside the pop-up and keeps it open. */
  error: string | null;
  returnFocus?: () => void;
};

export function ScanSheet({
  onDetected,
  onClose,
  error,
  returnFocus,
}: ScanSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useDialog(true, onClose, panelRef, closeRef, returnFocus);

  return (
    <div
      className="sheet scan-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-title"
    >
      <button
        type="button"
        className="sheet__backdrop"
        aria-label="Dismiss pop-up"
        tabIndex={-1}
        onClick={onClose}
      />
      <div className="sheet__panel" ref={panelRef}>
        <header className="sheet__head">
          <h2 id="scan-title">Scan barcode</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="Close scanner"
            onClick={onClose}
          >
            Close
          </button>
        </header>
        <div className="sheet__body">
          <BarcodeScanner onDetected={onDetected} autoStart />
          {error ? (
            <p className="alert alert--error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type ExistingSheetProps = {
  product: Product;
  /** The form as typed now, so the merge preview shows the result. */
  input: ProductInput;
  currency: string;
  busy: boolean;
  /** A validation or save error shown inside the pop-up. */
  error: string | null;
  onMerge: () => void;
  onClose: () => void;
  returnFocus?: () => void;
};

export function ExistingProductSheet({
  product,
  input,
  currency,
  busy,
  error,
  onMerge,
  onClose,
  returnFocus,
}: ExistingSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const photo = (product as Product & { photo?: string | null }).photo ?? null;
  const preview = mergeInput(product, input);

  useDialog(true, onClose, panelRef, closeRef, returnFocus);

  return (
    <div
      className="sheet existing-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="existing-title"
    >
      <button
        type="button"
        className="sheet__backdrop"
        aria-label="Dismiss pop-up"
        tabIndex={-1}
        onClick={onClose}
      />
      <div className="sheet__panel" ref={panelRef}>
        <header className="sheet__head">
          <h2 id="existing-title">Already in stock</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="Close stock details"
            disabled={busy}
            onClick={onClose}
          >
            Close
          </button>
        </header>
        <div className="sheet__body">
          {photo ? (
            <img className="row-photo existing__photo" src={photo} alt="" />
          ) : null}
          <dl className="existing__grid">
            <div>
              <dt>Name</dt>
              <dd>{product.name}</dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{product.size || "No size"}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{product.category || "No category"}</dd>
            </div>
            <div>
              <dt>Barcode</dt>
              <dd>{product.barcode}</dd>
            </div>
            <div>
              <dt>Qty in stock</dt>
              <dd>{String(product.qty)}</dd>
            </div>
            <div>
              <dt>Use by</dt>
              <dd>{product.expiry ? shortDate(product.expiry) : "No date"}</dd>
            </div>
            {product.buy > 0 ? (
              <div>
                <dt>Cost price</dt>
                <dd>{formatMoney(product.buy, currency)}</dd>
              </div>
            ) : null}
            {product.sell > 0 ? (
              <div>
                <dt>Shelf price</dt>
                <dd>{formatMoney(product.sell, currency)}</dd>
              </div>
            ) : null}
          </dl>
          <p className="existing__merge">
            Merge the quantity into that line and it becomes{" "}
            {String(preview.qty)} in stock, use by{" "}
            {preview.expiry ? shortDate(preview.expiry) : "No date"}. Its name,
            size and prices stay.
          </p>
          {error ? (
            <p className="alert alert--error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="form__actions existing__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={onMerge}
            >
              Merge {String(Math.max(0, Math.trunc(input.qty)))} into that line
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={onClose}
            >
              Add as a second line
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

type LookupSheetProps = {
  hit: ProductLookupHit;
  onConfirm: () => void;
  onClose: () => void;
  returnFocus?: () => void;
};

export function LookupConfirmSheet({
  hit,
  onConfirm,
  onClose,
  returnFocus,
}: LookupSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const host = lookupSourceHost(hit.sourceUrl);
  const source = host
    ? `${lookupSourceLabel(hit.source)} (${host})`
    : lookupSourceLabel(hit.source);

  useDialog(true, onClose, panelRef, closeRef, returnFocus);

  return (
    <div
      className="sheet lookup-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lookup-title"
    >
      <button
        type="button"
        className="sheet__backdrop"
        aria-label="Dismiss pop-up"
        tabIndex={-1}
        onClick={onClose}
      />
      <div className="sheet__panel" ref={panelRef}>
        <header className="sheet__head">
          <h2 id="lookup-title">Use this product?</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="Close product lookup"
            onClick={onClose}
          >
            Close
          </button>
        </header>
        <div className="sheet__body">
          <p className="existing__merge">
            {hit.source === "firecrawl"
              ? "This comes from a web search. Check the pack before you use it."
              : "This comes from the shop catalogue. Check the pack before you use it."}
          </p>
          <dl className="existing__grid">
            <div>
              <dt>Name</dt>
              <dd>{hit.name || "No name found"}</dd>
            </div>
            <div>
              <dt>Barcode</dt>
              <dd>{hit.barcode || "No barcode"}</dd>
            </div>
            {hit.brand ? (
              <div>
                <dt>Brand</dt>
                <dd>{hit.brand}</dd>
              </div>
            ) : null}
            {hit.size ? (
              <div>
                <dt>Size</dt>
                <dd>{hit.size}</dd>
              </div>
            ) : null}
            <div>
              <dt>Source</dt>
              <dd>{source}</dd>
            </div>
          </dl>
          <p className="existing__merge">
            Use these details fills the name and size in the form. You can edit
            them after.
          </p>
          <div className="form__actions existing__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onConfirm}
            >
              Use these details
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
            >
              Ignore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

type PackPhotoSheetProps = {
  details: PackPhotoDetails;
  onConfirm: () => void;
  onClose: () => void;
  onEdit: () => void;
  returnFocus?: () => void;
};

export function PackPhotoConfirmSheet({
  details,
  onConfirm,
  onClose,
  onEdit,
  returnFocus,
}: PackPhotoSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const canUse = hasAnyPackPhotoDetails(details);

  useDialog(true, onClose, panelRef, closeRef, returnFocus);

  return (
    <div
      className="sheet pack-photo-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pack-photo-title"
    >
      <button
        type="button"
        className="sheet__backdrop"
        aria-label="Dismiss pop-up"
        tabIndex={-1}
        onClick={onClose}
      />
      <div className="sheet__panel" ref={panelRef}>
        <header className="sheet__head">
          <h2 id="pack-photo-title">Use these details?</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="Close photo details"
            onClick={onClose}
          >
            Close
          </button>
        </header>
        <div className="sheet__body">
          <p className="existing__merge">
            These details come from the pack photo. Check the pack before you use
            them. A field that was not readable stays empty.
          </p>
          <dl className="existing__grid">
            <div>
              <dt>Name</dt>
              <dd>{packPhotoFieldText(details.name)}</dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{packPhotoFieldText(details.size)}</dd>
            </div>
            <div>
              <dt>Expiry date</dt>
              <dd>{packPhotoFieldText(details.expiry)}</dd>
            </div>
          </dl>
          <div className="form__actions existing__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={!canUse}
              onClick={onConfirm}
            >
              Use these details
            </button>
            <button type="button" className="btn" onClick={onEdit}>
              Edit
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Ignore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
