import { useEffect, useState, type FormEvent } from "react";
import { formatPrice, parsePrice } from "./halfway";
import {
  CADDIE_CLASSES,
  copyRates,
  formatRange,
  PAY_KIND_LABELS,
  PAY_KINDS,
  rateProblem,
  type CaddieClass,
  type PayCard,
  type PayKind,
  type PayRates,
} from "./payCards";
import type { PayCardStore } from "./payCardStore";
import { formatRequestDate } from "./requests";
import { caddieLabel } from "./roster";

interface PayCardsAdminPageProps {
  store: PayCardStore;
  editorName: string; // the caddie master, whose name goes on any change
  editorUid: string;
}

/** The caddie master sees every pay card, newest first, and can change one (members settle amounts with them). */
export function PayCardsAdminPage({ store, editorName, editorUid }: PayCardsAdminPageProps) {
  const [cards, setCards] = useState<PayCard[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(
    () =>
      store.subscribeAll((loaded) => {
        setCards(loaded);
        setLoadError(null);
      }, setLoadError),
    [store],
  );

  return (
    <>
      <SuggestedRates store={store} by={{ uid: editorUid, name: editorName }} />
      <section className="card" aria-labelledby="pay-cards-admin-heading">
        <h2 id="pay-cards-admin-heading">Pay cards</h2>
        <p className="hint">Every pay card members send, newest first. Each is charged to the member's club account.</p>
        {loadError ? (
          <p className="load-error" role="alert">
            {loadError}
          </p>
        ) : cards === null ? (
          <p role="status">Loading…</p>
        ) : cards.length === 0 ? (
          <p className="hint">No pay cards yet.</p>
        ) : (
          <ul className="order-list">
            {[...cards]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((card) => (
                <PayCardRow key={card.id} card={card} store={store} editorName={editorName} editorUid={editorUid} />
              ))}
          </ul>
        )}
      </section>
    </>
  );
}

const HOLES = [9, 18] as const;

/**
 * The suggested rates members see on their pay card, laid out like the paper card's table. The caddie master can
 * change them when the club raises rates, so nobody has to change the app's code (handoff audit, 2026-11-30).
 */
function SuggestedRates({ store, by }: { store: PayCardStore; by: { uid: string; name: string } }) {
  const [rates, setRates] = useState<PayRates | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PayRates | null>(null); // null while not editing
  const [status, setStatus] = useState<{ saved: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(
    () =>
      store.subscribeRates((loaded) => {
        setRates(loaded);
        setLoadError(null);
      }, setLoadError),
    [store],
  );

  function change(
    kind: PayKind,
    caddieClass: CaddieClass,
    holes: 9 | 18,
    field: "rate" | "low" | "high" | "plus",
    value: string | boolean,
  ) {
    if (!draft) {
      return;
    }
    const next = copyRates(draft);
    const box = next[kind][caddieClass][holes];
    if (field === "plus") {
      box.plus = value as boolean;
    } else {
      // Kept as typed until saved, so a half-typed number isn't fixed up mid-edit; checked on Save.
      box[field] = (value as string).trim() === "" ? NaN : Number(value);
    }
    setDraft(next);
    setStatus(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) {
      return;
    }
    const problem = rateProblem(draft);
    if (problem) {
      setStatus({ saved: false, text: problem });
      return;
    }
    setSaving(true);
    try {
      await store.saveRates(draft, by);
      setDraft(null);
      setStatus({ saved: true, text: "Saved." });
    } catch (caught) {
      setStatus({
        saved: false,
        text: caught instanceof Error ? caught.message : "Couldn't save. Try again.",
      });
    }
    setSaving(false);
  }

  const message =
    status &&
    (status.saved ? (
      <p className="confirmation" role="status">
        {status.text}
      </p>
    ) : (
      <p className="errors" role="alert">
        {status.text}
      </p>
    ));

  return (
    <section className="card" aria-labelledby="suggested-rates-heading">
      <h2 id="suggested-rates-heading">Suggested rates</h2>
      <p className="hint">
        Per bag, your starting point when a member asks what to pay: the rate, then the total with tip, fair to
        excellent. Members don't see these.
      </p>
      {loadError && (
        <p className="load-error" role="alert">
          {loadError}
        </p>
      )}
      {rates === null && !loadError && <p role="status">Loading…</p>}
      {rates && !draft && (
        <>
          {PAY_KINDS.map((kind) => (
            <table key={kind} className="rates-table" aria-label={`${PAY_KIND_LABELS[kind]} rates`}>
              <caption>{PAY_KIND_LABELS[kind]}</caption>
              <thead>
                <tr>
                  <th scope="col">Caddie</th>
                  <th scope="col">9 holes</th>
                  <th scope="col">18 holes</th>
                </tr>
              </thead>
              <tbody>
                {CADDIE_CLASSES.map((caddieClass) => (
                  <tr key={caddieClass}>
                    <th scope="row">{caddieClass}</th>
                    {HOLES.map((holes) => (
                      <td key={holes}>
                        <strong>${rates[kind][caddieClass][holes].rate}</strong>
                        <span className="hint"> · {formatRange(rates[kind][caddieClass][holes])}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
          {message}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setDraft(copyRates(rates));
              setStatus(null);
            }}
          >
            Change rates
          </button>
        </>
      )}
      {draft && (
        <form onSubmit={save} noValidate>
          <p className="hint">
            Whole dollars. Tick "or more" to show a + after the excellent amount, as on the paper card.
          </p>
          {PAY_KINDS.map((kind) => (
            <fieldset key={kind} className="rates-edit">
              <legend>{PAY_KIND_LABELS[kind]}</legend>
              {CADDIE_CLASSES.flatMap((caddieClass) =>
                HOLES.map((holes) => {
                  const box = draft[kind][caddieClass][holes];
                  const where = `${PAY_KIND_LABELS[kind]}, ${caddieClass}, ${holes} holes`;
                  const shown = (value: number) => (Number.isNaN(value) ? "" : String(value));
                  return (
                    <div key={`${caddieClass}-${holes}`} className="rates-edit-row">
                      <span className="rates-edit-label">
                        {caddieClass} · {holes}
                      </span>
                      <label>
                        <span className="hint">Rate</span>
                        <input
                          aria-label={`${where}: rate`}
                          inputMode="numeric"
                          value={shown(box.rate)}
                          onChange={(event) => change(kind, caddieClass, holes, "rate", event.target.value)}
                        />
                      </label>
                      <label>
                        <span className="hint">Fair</span>
                        <input
                          aria-label={`${where}: fair`}
                          inputMode="numeric"
                          value={shown(box.low)}
                          onChange={(event) => change(kind, caddieClass, holes, "low", event.target.value)}
                        />
                      </label>
                      <label>
                        <span className="hint">Excellent</span>
                        <input
                          aria-label={`${where}: excellent`}
                          inputMode="numeric"
                          value={shown(box.high)}
                          onChange={(event) => change(kind, caddieClass, holes, "high", event.target.value)}
                        />
                      </label>
                      <label className="rates-plus">
                        <input
                          type="checkbox"
                          aria-label={`${where}: or more`}
                          checked={box.plus}
                          onChange={(event) => change(kind, caddieClass, holes, "plus", event.target.checked)}
                        />
                        <span className="hint">or more</span>
                      </label>
                    </div>
                  );
                }),
              )}
            </fieldset>
          ))}
          {message}
          <div className="editor-actions">
            <button type="submit" className="primary" disabled={saving}>
              {saving ? "Saving…" : "Save rates"}
            </button>
            <button type="button" className="secondary" onClick={() => setDraft(null)} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function PayCardRow({ card, store, editorName }: { card: PayCard } & PayCardsAdminPageProps) {
  const [editing, setEditing] = useState(false);
  const [total, setTotal] = useState((card.total / 100).toFixed(2));
  const [holes, setHoles] = useState<9 | 18>(card.holes);
  const [kind, setKind] = useState<PayKind>(card.kind);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const who = `${card.memberName} → ${card.caddieName}`;

  async function save(event: FormEvent) {
    event.preventDefault();
    const cents = parsePrice(total);
    if (!cents || cents <= 0) {
      setError("Enter the total, like 45.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await store.update(card, { total: cents, holes, kind }, editorName);
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't save. Try again.");
    }
    setSaving(false);
  }

  return (
    <li>
      <span>
        <strong>{card.memberName}</strong> paid {card.caddieName} ({caddieLabel(card.caddieKey)})
      </span>
      <span className="order-status">
        {formatPrice(card.total)} · {card.holes} holes · {PAY_KIND_LABELS[card.kind]} · {formatRequestDate(card.date)}
        {card.editedByName && ` · changed by ${card.editedByName}`}
      </span>
      {editing ? (
        <form className="pay-card-edit" onSubmit={save} noValidate>
          <label>
            Total
            <input value={total} inputMode="decimal" onChange={(event) => setTotal(event.target.value)} />
          </label>
          <label>
            Holes
            <select value={holes} onChange={(event) => setHoles(Number(event.target.value) as 9 | 18)}>
              <option value={9}>9 holes</option>
              <option value={18}>18 holes</option>
            </select>
          </label>
          <label>
            Kind
            <select value={kind} onChange={(event) => setKind(event.target.value as PayKind)}>
              <option value="carry">{PAY_KIND_LABELS.carry}</option>
              <option value="forecaddie">{PAY_KIND_LABELS.forecaddie}</option>
            </select>
          </label>
          <button type="submit" className="save-account" disabled={saving}>
            Save
          </button>
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Cancel
          </button>
          {error && (
            <span className="field-error" role="alert">
              {error}
            </span>
          )}
        </form>
      ) : (
        <button type="button" className="link-button" aria-label={`Edit ${who}`} onClick={() => setEditing(true)}>
          Edit
        </button>
      )}
    </li>
  );
}
