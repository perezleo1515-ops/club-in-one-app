import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CaddieLookup } from "./CaddieLookup";
import { formatPrice, parsePrice } from "./halfway";
import { PAY_KIND_LABELS, type NewPayCard, type PayCard, type PayKind } from "./payCards";
import type { PayCardStore } from "./payCardStore";
import { formatRequestDate } from "./requests";
import { caddieLabel, createRoster, ratKey, type Rat } from "./roster";
import { RosterContext, useRoster } from "./RosterContext";

interface PayCardPageProps {
  member: { uid: string; name: string };
  rats: Rat[];
  today: string; // "YYYY-MM-DD"
  store: PayCardStore;
}

/**
 * The virtual pay card, laid out like the club's paper one. Members don't see a suggested amount: they ask the caddie
 * master what to pay, as they do now, because the caddie master often suggests more depending on the member and the
 * caddie, and a number on the screen could replace that conversation (Leo, 2026-12-05).
 */
export function PayCardPage({ member, rats, today, store }: PayCardPageProps) {
  const roster = useRoster();
  // Members pay Rats too, so they're on the list (by "rat:" and their id, since they have no number). Every Rat
  // has an account, so a Rat without one is only test data and isn't listed.
  const payable = useMemo(
    () =>
      createRoster([
        ...roster.caddies,
        ...rats.filter((rat) => rat.hasAccount).map((rat) => ({ number: ratKey(rat.id), name: rat.name })),
      ]),
    [roster, rats],
  );
  const [caddieInput, setCaddieInput] = useState("");
  const [holes, setHoles] = useState<9 | 18>(18);
  const [kind, setKind] = useState<PayKind>("carry");
  const [total, setTotal] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [sending, setSending] = useState(false);
  const [cards, setCards] = useState<PayCard[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(
    () =>
      store.subscribe(
        member.uid,
        (loaded) => {
          setCards(loaded);
          setLoadError(null);
        },
        setLoadError,
      ),
    [store, member.uid],
  );

  const caddie = payable.find(caddieInput);

  function edited<T>(setValue: (value: T) => void) {
    return (value: T) => {
      setErrors([]);
      setConfirmation("");
      setValue(value);
    };
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending) {
      return;
    }
    setConfirmation("");
    const cents = parsePrice(total);
    const problems = [
      ...(caddie ? [] : ["Enter your caddie's name or number, and tap them in the list."]),
      ...(cents && cents > 0 ? [] : ["Enter the total, including tip, like 45."]),
    ];
    setErrors(problems);
    if (!caddie || !cents) {
      return;
    }
    const card: NewPayCard = {
      memberUid: member.uid,
      memberName: member.name,
      caddieKey: caddie.number,
      caddieName: caddie.name,
      date: today,
      holes,
      kind,
      total: cents,
    };
    setSending(true);
    try {
      await store.add(card);
      setConfirmation(`Sent! ${formatPrice(cents)} for ${caddie.name}, charged to your club account.`);
      setCaddieInput("");
      setTotal("");
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Your pay card couldn't be sent. Try again."]);
    }
    setSending(false);
  }

  const choice = <T extends string | number>(
    name: string,
    value: T,
    current: T,
    onPick: (value: T) => void,
    label: string,
  ) => (
    <label className="paper-check">
      <input type="radio" name={name} checked={current === value} onChange={() => edited(onPick)(value)} />
      <span className="paper-box-mark" aria-hidden="true" />
      {label}
    </label>
  );

  return (
    <>
      <form className="paper-card pay-card" onSubmit={send} noValidate>
        <h2 className="paper-title">Pay Card</h2>
        <p className="paper-caption">Butterfield Country Club · {formatRequestDate(today)}</p>

        <div className="paper-number">
          <label htmlFor="pay-caddie" className="paper-box-label">
            Caddie #
          </label>
          <input
            id="pay-caddie"
            value={caddieInput}
            onChange={(e) => edited(setCaddieInput)(e.target.value)}
            placeholder="B-38 or name"
            autoCapitalize="words"
            autoComplete="off"
          />
        </div>
        <RosterContext.Provider value={payable}>
          <CaddieLookup
            typedText={caddieInput}
            favorites={[]}
            onPick={(picked) => edited(setCaddieInput)(picked.name)}
          />
        </RosterContext.Provider>

        <fieldset className="paper-section">
          <legend className="paper-heading">Rate per bag</legend>
          <div className="paper-ratings">
            {choice("pay-kind", "carry", kind, setKind, PAY_KIND_LABELS.carry)}
            {choice("pay-kind", "forecaddie", kind, setKind, PAY_KIND_LABELS.forecaddie)}
            {choice("pay-holes", 9, holes, setHoles, "9 holes")}
            {choice("pay-holes", 18, holes, setHoles, "18 holes")}
          </div>
        </fieldset>

        <p className="ask-caddie-master">
          Ask the caddie master what to pay {caddie ? caddie.name : "your caddie"}, then enter that total.
        </p>

        <div className="pay-card-lines">
          <div>
            <label htmlFor="pay-total" className="paper-box-label">
              Total (including tip)
            </label>
            <input
              id="pay-total"
              className="paper-line-input"
              value={total}
              inputMode="decimal"
              placeholder="$"
              autoComplete="off"
              onChange={(e) => edited(setTotal)(e.target.value)}
            />
          </div>
        </div>
        <div className="paper-member">
          <span className="paper-signature">{member.name}</span>
          <span className="paper-caption">Member signature · charged to your club account</span>
        </div>

        {errors.length > 0 && (
          <ul className="errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        {confirmation && (
          <p className="confirmation" role="status">
            {confirmation}
          </p>
        )}
        <button type="submit" className="paper-deposit" disabled={sending}>
          {sending ? "Sending…" : "Send pay card"}
        </button>
      </form>

      <section className="card" aria-labelledby="pay-cards-heading">
        <h2 id="pay-cards-heading">Your pay cards</h2>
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
                <li key={card.id}>
                  <span>
                    {formatRequestDate(card.date)} · {card.caddieName} ({caddieLabel(card.caddieKey)})
                  </span>
                  <span className="order-status">
                    {formatPrice(card.total)} · {card.holes} holes · {PAY_KIND_LABELS[card.kind]}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>
    </>
  );
}
