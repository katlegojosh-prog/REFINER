import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { Product } from "../data/types";
import {
  FRIDGE_COUNT,
  ROW_COUNT,
  categoryClass,
  categoryOf,
  clampFacings,
  clampUnits,
  clearSlot,
  defaultFridgeName,
  emptyPlanogram,
  lineCount,
  nextPosition,
  renameFridge,
  rowFacings,
  setSlot,
  sizeLabel,
  slotAt,
  slotsInRow,
  type PlanFridge,
  type Planogram,
  type PlanSlot,
} from "../planogram/plan";
import {
  checkLine,
  loadChecks,
  shortDateTime,
  totalOf,
  type ShelfCheckRecord,
} from "../planogram/shelfCheck";
import { personParts } from "../lib/person";
import { BinIcon, PencilIcon } from "./icons";
import { ShelfCheckSheet } from "./ShelfCheckSheet";
import { Sheet } from "./Sheet";

type Props = {
  plan: Planogram | null;
  products: Product[];
  canEdit: boolean;
  /** Where this phone keeps its shelf checks. */
  storeId: string;
  /** The person's saved name, or "" when it was skipped. */
  userName: string;
  /** The sign-in label, shown after the name. */
  userLogin: string;
  onSave: (plan: Planogram) => Promise<void>;
};

type Spot = { row: number; position: number };

const ROWS = Array.from({ length: ROW_COUNT }, (_, index) => index + 1);
const FACINGS = Array.from({ length: 8 }, (_, index) => index + 1);

function facingLine(count: number): string {
  return count === 1 ? "1 facing" : `${String(count)} facings`;
}

function lineText(count: number): string {
  return count === 1 ? "1 line" : `${String(count)} lines`;
}

function headName(fridge: PlanFridge): string {
  return fridge.name === defaultFridgeName(fridge.id) ? `F${String(fridge.id)}` : fridge.name;
}

/**
 * The planogram has two views. "All fridges" is the table the owner drew: one
 * row per size, one column per fridge. A tap opens one fridge, drawn the same
 * way, and a tap on a cell fills or changes it. Everything is a tap, never a
 * drag, because a plan is filled with one hand in a cold aisle.
 */
export function PlanogramPanel({
  plan: stored,
  products,
  canEdit,
  storeId,
  userName,
  userLogin,
  onSave,
}: Props) {
  const plan = stored ?? emptyPlanogram();
  const [openId, setOpenId] = useState<number | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [checks, setChecks] = useState<ShelfCheckRecord[]>([]);
  const [checkOpen, setCheckOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // The last checks are read from this phone, for this store.
  useEffect(() => {
    setChecks(loadChecks(storeId));
  }, [storeId]);

  const fridge = openId === null ? null : plan.fridges.find((entry) => entry.id === openId) ?? null;

  // A cell takes its colour from the saved category, and only guesses the
  // family from the name when the line has no category yet.
  const saved = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  function tintOf(slot: PlanSlot): string {
    const category = slot.productId ? saved.get(slot.productId)?.category : "";
    return category ? categoryClass(category) : categoryOf(slot.name);
  }

  function save(next: Planogram) {
    void onSave(next);
  }

  function openFridge(id: number) {
    setOpenId(id);
    setSpot(null);
    setDraftName(null);
  }

  function printButton() {
    return (
      <button className="btn btn--ghost btn--small" type="button" onClick={() => window.print()}>
        Print
      </button>
    );
  }

  return (
    <div className="stack planogram">
      <section className="card no-print planogram__check">
        <header className="card__head">
          <h2>Shelf check</h2>
          <span className="muted small">
            {checks.length === 0
              ? "no checks saved"
              : checks.length === 1
                ? "1 check saved"
                : `${String(checks.length)} checks saved`}
          </span>
        </header>

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => setCheckOpen(true)}
        >
          Start shelf check
        </button>

        <p className="planogram__lastcheck">
          {checks[0] ? (
            <button
              type="button"
              className="link"
              onClick={() => setHistoryOpen(true)}
            >
              {checkLine(checks[0])}
            </button>
          ) : (
            <span className="muted small">No check saved yet.</span>
          )}
        </p>
      </section>

      {fridge === null ? (
        <section className="card planogram__head no-print">
          <header className="card__head">
            <h2>Planogram</h2>
            {printButton()}
          </header>

          <p className="note">
            {FRIDGE_COUNT} fridges, one row per size. Tap a fridge to fill its lines.
          </p>

          <div className="plan-table__scroll">
            <table className="plan-table" aria-label="Lines per fridge and size">
              <thead>
                <tr>
                  <th scope="col">Size</th>
                  {plan.fridges.map((entry) => (
                    <th scope="col" key={entry.id}>
                      <button
                        type="button"
                        className="plan-table__head"
                        aria-label={`Open ${entry.name}`}
                        onClick={() => openFridge(entry.id)}
                      >
                        {headName(entry)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row}>
                    <th scope="row">{sizeLabel(row)}</th>
                    {plan.fridges.map((entry) => {
                      const count = lineCount(entry, row);
                      return (
                        <td key={entry.id}>
                          <button
                            type="button"
                            className={count === 0 ? "plan-count is-empty" : "plan-count"}
                            aria-label={`${entry.name}, ${sizeLabel(row)}: ${lineText(count)}`}
                            onClick={() => openFridge(entry.id)}
                          >
                            {count === 0 ? <span aria-hidden="true">–</span> : lineText(count)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <section className="card planogram__head no-print">
            <button
              type="button"
              className="link planogram__back"
              onClick={() => {
                setOpenId(null);
                setDraftName(null);
              }}
            >
              All fridges
            </button>

            {draftName === null ? (
              <div className="fridge-name">
                <h2>{fridge.name}</h2>
                {canEdit ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--small planogram__pencil"
                    aria-label={`Rename ${fridge.name}`}
                    onClick={() => setDraftName(fridge.name)}
                  >
                    <PencilIcon size={16} />
                    <span>Rename</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <form
                className="fridge-rename"
                onSubmit={(event) => {
                  event.preventDefault();
                  save(renameFridge(plan, fridge.id, draftName));
                  setDraftName(null);
                }}
              >
                <input
                  value={draftName}
                  maxLength={40}
                  aria-label="Fridge name"
                  onChange={(event) => setDraftName(event.target.value)}
                />
                <button className="btn btn--primary btn--small" type="submit">
                  Save name
                </button>
                <button
                  className="btn btn--ghost btn--small"
                  type="button"
                  onClick={() => setDraftName(null)}
                >
                  Cancel
                </button>
              </form>
            )}

            <div className="planogram__head-row">
              <p className="note">One row per size, smallest at the top. Tap a line or a plus.</p>
              {printButton()}
            </div>
          </section>

          <section className="card planogram__rows no-print" aria-label={fridge.name}>
            {ROWS.map((row) => {
              const lines = slotsInRow(fridge, row);
              const free = nextPosition(fridge, row);
              return (
                <div className="fr-row" key={row}>
                  <p className="fr-row__size">{sizeLabel(row)}</p>
                  <div className="fr-row__grid">
                    {lines.map((slot) => (
                      <button
                        key={slot.position}
                        type="button"
                        className={`plan-block plan-block--${tintOf(slot)}`}
                        aria-label={`${slot.name} ${slot.size} on ${sizeLabel(row)}`}
                        onClick={() => setSpot({ row, position: slot.position })}
                      >
                        <span className="plan-block__name">{slot.name}</span>
                        <span className="plan-block__size">{slot.size}</span>
                      </button>
                    ))}
                    {free > 0 ? (
                      <button
                        type="button"
                        className="plan-block plan-block--empty"
                        aria-label={`Add a line to ${sizeLabel(row)}`}
                        disabled={!canEdit}
                        onClick={() => setSpot({ row, position: free })}
                      >
                        <span aria-hidden="true">+</span>
                      </button>
                    ) : null}
                  </div>
                  <p className="shelf__label">
                    {sizeLabel(row)} · {facingLine(rowFacings(fridge, row))}
                  </p>
                </div>
              );
            })}
          </section>
        </>
      )}

      <PrintPlan plan={plan} />

      {spot && fridge ? (
        <SlotSheet
          plan={plan}
          fridge={fridge}
          spot={spot}
          products={products}
          canEdit={canEdit}
          onSave={save}
          onClose={() => setSpot(null)}
        />
      ) : null}

      {checkOpen ? (
        <ShelfCheckSheet
          plan={plan}
          storeId={storeId}
          userName={userName}
          userLogin={userLogin}
          onSaved={setChecks}
          onClose={() => setCheckOpen(false)}
        />
      ) : null}

      {historyOpen ? (
        <Sheet
          title="Shelf check history"
          subtitle="The last ten checks on this phone"
          onClose={() => setHistoryOpen(false)}
        >
          <div className="sheet__body">
            {checks.length === 0 ? (
              <p className="empty">No checks saved yet.</p>
            ) : (
              <ul className="checkhistory">
                {checks.map((record) => {
                  const full = totalOf(record.counts, "full");
                  const gap = totalOf(record.counts, "gap");
                  const wrong = totalOf(record.counts, "wrong");
                  const marked = record.counts.filter(
                    (entry) => entry.full + entry.gap + entry.wrong > 0,
                  );
                  const person = personParts(record.by, record.login);
                  return (
                    <li key={record.id}>
                      <div className="checkhistory__head">
                        <b>{shortDateTime(record.at)}</b>
                        <span>{record.minutes} min</span>
                      </div>
                      <small>
                        {person.name}
                        {person.login ? (
                          <span className="person__login"> ({person.login})</span>
                        ) : null}
                      </small>
                      <small>
                        {String(full)} full · {String(gap)} gap ·{" "}
                        {String(wrong)} wrong
                      </small>
                      {marked.length > 0 ? (
                        <small>
                          {marked
                            .map(
                              (entry) =>
                                `F${String(entry.fridgeId)} ${String(entry.full)}/${String(entry.gap)}/${String(entry.wrong)}`,
                            )
                            .join(" · ")}
                        </small>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}

type SlotSheetProps = {
  plan: Planogram;
  fridge: PlanFridge;
  spot: Spot;
  products: Product[];
  canEdit: boolean;
  onSave: (plan: Planogram) => void;
  onClose: () => void;
};

/** Fill or clear one cell. One product, one tap, one save. */
function SlotSheet({
  plan,
  fridge,
  spot,
  products,
  canEdit,
  onSave,
  onClose,
}: SlotSheetProps) {
  const existing = slotAt(fridge, spot.row, spot.position);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState(existing?.productId ?? "");
  const [facings, setFacings] = useState(String(existing?.facings ?? 1));
  const [units, setUnits] = useState(String(existing?.unitsPerFacing ?? 1));

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? products.filter((product) => product.name.toLowerCase().includes(needle))
      : products;
    return list.slice(0, 40);
  }, [products, query]);

  const chosen = products.find((product) => product.id === chosenId) ?? null;

  function commit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen) return;
    const slot: PlanSlot = {
      row: spot.row,
      position: spot.position,
      productId: chosen.id,
      name: chosen.name,
      size: chosen.size,
      facings: clampFacings(Number(facings)),
      unitsPerFacing: clampUnits(Number(units)),
    };
    onSave(setSlot(plan, fridge.id, slot));
    onClose();
  }

  return (
    <Sheet
      title={`${sizeLabel(spot.row)} · line ${String(spot.position)}`}
      subtitle={fridge.name}
      onClose={onClose}
    >
      <form className="sheet__body" onSubmit={commit}>
        <label className="field">
          <span>Search stock</span>
          <input
            value={query}
            aria-label="Search stock"
            placeholder="Type a product name"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="pick-list" role="group" aria-label="Stock lines">
          {matches.length === 0 ? (
            <p className="note">No stock line matches that name.</p>
          ) : (
            matches.map((product) => (
              <button
                key={product.id}
                type="button"
                className={product.id === chosenId ? "pick is-on" : "pick"}
                aria-pressed={product.id === chosenId}
                onClick={() => setChosenId(product.id)}
              >
                <span className="pick__name">{product.name}</span>
                <span className="pick__size">
                  {product.size}
                  {product.category ? ` · ${product.category}` : ""}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="field-grid">
          <label className="field">
            <span>Facings</span>
            <select
              value={facings}
              aria-label="Facings"
              onChange={(event) => setFacings(event.target.value)}
            >
              {FACINGS.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Units per facing</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              value={units}
              aria-label="Units per facing"
              onChange={(event) => setUnits(event.target.value)}
            />
          </label>
        </div>

        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="submit"
            disabled={!canEdit || chosen === null}
          >
            Save position
          </button>
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>

        {existing && canEdit ? (
          <div className="form__actions">
            <button
              className="btn btn--ghost planogram__bin"
              type="button"
              aria-label="Clear this position"
              onClick={() => {
                onSave(clearSlot(plan, fridge.id, spot.row, spot.position));
                onClose();
              }}
            >
              <BinIcon size={18} />
              Bin
            </button>
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}

/** The A4 sheets: the overview first, then one page per filled fridge. */
function PrintPlan({ plan }: { plan: Planogram }) {
  const filled = plan.fridges.filter((fridge) => fridge.slots.length > 0);

  return (
    <div className="plan-print" aria-hidden="true">
      <section className="plan-page">
        <h2>All fridges</h2>
        <table className="plan-page__table">
          <thead>
            <tr>
              <th scope="col">Size</th>
              {plan.fridges.map((fridge) => (
                <th scope="col" key={fridge.id}>
                  {headName(fridge)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row}>
                <th scope="row">{sizeLabel(row)}</th>
                {plan.fridges.map((fridge) => {
                  const count = lineCount(fridge, row);
                  return (
                    <td key={fridge.id}>{count === 0 ? "—" : lineText(count)}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {filled.map((fridge) => (
        <section className="plan-page" key={fridge.id}>
          <h2>{fridge.name}</h2>
          {ROWS.map((row) => {
            const lines = slotsInRow(fridge, row);
            return (
              <div className="plan-page__shelf" key={row}>
                <span className="plan-page__no">{sizeLabel(row)}</span>
                <div className="plan-page__row">
                  {lines.map((slot) => (
                    <span className="plan-page__block" key={slot.position}>
                      <b>{slot.name}</b>
                      <small>{slot.size}</small>
                      <small>
                        {String(slot.facings)} × {String(slot.unitsPerFacing)}
                      </small>
                    </span>
                  ))}
                  {lines.length === 0 ? <span className="plan-page__blank">No lines</span> : null}
                </div>
                <span className="plan-page__count">
                  {facingLine(rowFacings(fridge, row))}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
