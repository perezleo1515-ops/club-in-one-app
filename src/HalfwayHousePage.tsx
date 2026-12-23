import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CaddieLookup } from "./CaddieLookup";
import type { Nine } from "./course";
import { MenuPicture } from "./MenuPicture";
import { ChoicePanel, ChosenLines, MenuSection, QuantityStepper } from "./OrderPieces";
import { useChosenLines } from "./useChosenLines";
import { useOpenSections } from "./useOpenSections";
import {
  canOrderForCaddie,
  CATEGORY_LABELS,
  categoryOf,
  describeOrder,
  formatPrice,
  isReadyAndUnseen,
  MAX_NOTE_LENGTH,
  MAX_ORDER_ITEMS,
  MAX_QUANTITY,
  MENU_CATEGORIES,
  orderTotal,
  pictureOf,
  sectionSummary,
  STATUS_LABELS,
  type HalfwayOrder,
  type MenuItem,
  type NewHalfwayOrder,
  type OrderLine,
} from "./halfway";
import { createRoster, ratKey, type Rat } from "./roster";
import { RosterContext, useRoster } from "./RosterContext";

interface HalfwayHousePageProps {
  member: { uid: string; name: string };
  course: Nine[];
  today: string;
  menu: MenuItem[] | null; // null while loading
  rats: Rat[]; // members can order for a Rat too
  orders: HalfwayOrder[] | null;
  loadError: string | null;
  /** Each resolves to an error message, or null if it worked. */
  onPlace: (order: NewHalfwayOrder) => Promise<string | null>;
  onCancel: (order: HalfwayOrder) => Promise<string | null>;
  onReadySeen: (order: HalfwayOrder) => void;
}

/** Members order food ahead from the course, charged to their club account, and see when it's ready. */
export function HalfwayHousePage(props: HalfwayHousePageProps) {
  const { menu, orders, loadError, onReadySeen } = props;

  // Seeing the order on this page counts as seeing that it's ready, so it stops counting on the bell.
  useEffect(() => {
    (orders ?? []).filter(isReadyAndUnseen).forEach(onReadySeen);
  }, [orders, onReadySeen]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (menu === null || orders === null) {
    return (
      <p className="card" role="status">
        Loading the halfway house…
      </p>
    );
  }
  return (
    <>
      <OrderForm {...props} menu={menu} />
      <YourOrders orders={orders} today={props.today} onCancel={props.onCancel} />
    </>
  );
}

/** How many of an item the member is ordering for themselves, or for their caddie. */
const quantityKey = (itemId: string, forCaddie: boolean) => (forCaddie ? `${itemId}:caddie` : itemId);

function OrderForm({ member, course, today, menu, rats, onPlace }: HalfwayHousePageProps & { menu: MenuItem[] }) {
  const roster = useRoster();
  // Members order for Rats too, like on the pay card. Every Rat has an account, so one without is only test data.
  const caddies = useMemo(
    () =>
      createRoster([
        ...roster.caddies,
        ...rats.filter((rat) => rat.hasAccount).map((rat) => ({ number: ratKey(rat.id), name: rat.name })),
      ]),
    [roster, rats],
  );
  const available = menu.filter((item) => item.available).sort((a, b) => a.name.localeCompare(b.name));
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [caddieInput, setCaddieInput] = useState("");
  const [turnAfter, setTurnAfter] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [sending, setSending] = useState(false);

  // Items with choices (like the burger) are added one configured line at a time; the rest use − and +.
  const { chosenLines, addChosen: addLine, removeChosen, clearChosen } = useChosenLines(MAX_QUANTITY);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [openSections, toggleSection] = useOpenSections();
  const simpleLines: OrderLine[] = available.flatMap((item) =>
    [false, true]
      .filter((forCaddie) => (quantities[quantityKey(item.id, forCaddie)] ?? 0) > 0)
      .map((forCaddie) => ({
        itemId: item.id,
        name: item.name,
        price: item.price,
        quantity: quantities[quantityKey(item.id, forCaddie)],
        forCaddie,
      })),
  );
  const lines = [...simpleLines, ...chosenLines];
  const forCaddie = lines.some((line) => line.forCaddie);
  const caddie = caddies.find(caddieInput);

  function addChosen(line: OrderLine) {
    setStatus(null);
    setChoosing(null);
    addLine(line);
  }

  function setQuantity(key: string, quantity: number) {
    setStatus(null);
    setQuantities((current) => ({
      ...current,
      [key]: Math.min(MAX_QUANTITY, Math.max(0, quantity)),
    }));
  }

  async function place(event: FormEvent) {
    event.preventDefault();
    if (sending) {
      return;
    }
    if (lines.length === 0) {
      setStatus({ text: "Add at least one item to your order.", ok: false });
      return;
    }
    if (lines.length > MAX_ORDER_ITEMS) {
      setStatus({
        text: `Up to ${MAX_ORDER_ITEMS} different items per order. Send the rest as a second order.`,
        ok: false,
      });
      return;
    }
    if (forCaddie && !caddie) {
      setStatus({
        text: "Enter your caddie's name or number, and tap them in the list.",
        ok: false,
      });
      return;
    }
    setSending(true);
    const error = await onPlace({
      memberUid: member.uid,
      memberName: member.name,
      date: today,
      lines,
      turnAfter,
      note: note.trim(),
      caddieKey: forCaddie && caddie ? caddie.number : "",
      caddieName: forCaddie && caddie ? caddie.name : "",
    });
    setSending(false);
    if (error) {
      setStatus({ text: error, ok: false });
      return;
    }
    setStatus({
      text: forCaddie
        ? `Order sent! Your caddie's items will be at the caddie window. You'll see when it's ready, and it's charged to your club account.`
        : "Order sent! You'll see when it's ready, and it's charged to your club account.",
      ok: true,
    });
    setQuantities({});
    clearChosen();
    setNote("");
  }

  if (available.length === 0) {
    return (
      <section className="card">
        <h2>Halfway House</h2>
        <p className="hint">The menu isn't up yet. You can still order at the window.</p>
      </section>
    );
  }

  const stepper = (item: MenuItem, forWhom: boolean) => {
    const key = quantityKey(item.id, forWhom);
    return (
      <QuantityStepper
        label={forWhom ? `${item.name} for your caddie` : item.name}
        quantity={quantities[key] ?? 0}
        max={MAX_QUANTITY}
        onChange={(quantity) => setQuantity(key, quantity)}
      />
    );
  };

  return (
    <form className="card halfway-order" onSubmit={place} noValidate>
      <h2>Order ahead</h2>
      <p className="hint">
        Order from the course so it's ready when you make the turn. Tick "For my caddie" to have an item handed out at
        the caddie window. Charged to your club account.
      </p>
      {MENU_CATEGORIES.map((category) => {
        const items = available.filter((item) => categoryOf(item) === category);
        if (items.length === 0) {
          return null;
        }
        return (
          <MenuSection
            key={category}
            id={`menu-${category}`}
            title={CATEGORY_LABELS[category]}
            summary={sectionSummary(
              items.length,
              lines
                .filter((line) => items.some((item) => item.id === line.itemId))
                .reduce((sum, line) => sum + line.quantity, 0),
            )}
            open={openSections.includes(category)}
            onToggle={() => toggleSection(category)}
          >
            <ul className="menu-list">
              {items.map((item) => {
                const caddieKey = quantityKey(item.id, true);
                const caddieChecked = (quantities[caddieKey] ?? 0) > 0;
                if (item.options?.length) {
                  const added = chosenLines.filter((line) => line.itemId === item.id);
                  return (
                    <li key={item.id}>
                      <MenuPicture name={pictureOf(item)} />
                      <span className="menu-item-name">
                        {item.name}
                        <span className="hint">{formatPrice(item.price)}</span>
                      </span>
                      <button
                        type="button"
                        className="choose-button"
                        aria-expanded={choosing === item.id}
                        aria-label={`Choose ${item.name}`}
                        onClick={() => setChoosing(choosing === item.id ? null : item.id)}
                      >
                        Choose
                      </button>
                      {choosing === item.id && (
                        <ChoicePanel
                          item={item}
                          allowForCaddie={canOrderForCaddie(item)}
                          onAdd={addChosen}
                          onCancel={() => setChoosing(null)}
                        />
                      )}
                      <ChosenLines lines={added} onRemove={removeChosen} />
                    </li>
                  );
                }
                return (
                  <li key={item.id}>
                    <MenuPicture name={pictureOf(item)} />
                    <span className="menu-item-name">
                      {item.name}
                      <span className="hint">{formatPrice(item.price)}</span>
                    </span>
                    {stepper(item, false)}
                    {canOrderForCaddie(item) && (
                      <span className="for-caddie">
                        <label>
                          <input
                            type="checkbox"
                            checked={caddieChecked}
                            onChange={() => setQuantity(caddieKey, caddieChecked ? 0 : 1)}
                          />
                          For my caddie
                        </label>
                        {caddieChecked && stepper(item, true)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </MenuSection>
        );
      })}

      {forCaddie && (
        <>
          <label htmlFor="halfway-caddie">Your caddie</label>
          <input
            id="halfway-caddie"
            value={caddieInput}
            placeholder="B-38 or name"
            autoCapitalize="words"
            autoComplete="off"
            onChange={(event) => {
              setStatus(null);
              setCaddieInput(event.target.value);
            }}
          />
          <RosterContext.Provider value={caddies}>
            <CaddieLookup typedText={caddieInput} favorites={[]} onPick={(picked) => setCaddieInput(picked.name)} />
          </RosterContext.Provider>
        </>
      )}

      <label htmlFor="turn-after">Which nine are you finishing?</label>
      <select id="turn-after" value={turnAfter} onChange={(event) => setTurnAfter(event.target.value)}>
        <option value="">Not sure</option>
        {course.map((nine) => (
          <option key={nine.name}>{nine.name}</option>
        ))}
      </select>
      <label htmlFor="order-note">Note (optional)</label>
      <input
        id="order-note"
        value={note}
        maxLength={MAX_NOTE_LENGTH}
        placeholder="Like: no onions"
        autoComplete="off"
        onChange={(event) => setNote(event.target.value)}
      />

      <p className="order-total">
        Total: <strong>{formatPrice(orderTotal(lines))}</strong>
      </p>
      {status && (
        <p className={status.ok ? "confirmation" : "errors"} role={status.ok ? "status" : "alert"}>
          {status.text}
        </p>
      )}
      <button type="submit" className="primary" disabled={sending}>
        {sending ? "Sending…" : "Place order"}
      </button>
    </form>
  );
}

function YourOrders({
  orders,
  today,
  onCancel,
}: {
  orders: HalfwayOrder[];
  today: string;
  onCancel: (order: HalfwayOrder) => Promise<string | null>;
}) {
  const todays = orders.filter((order) => order.date === today).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="card" aria-labelledby="your-orders-heading">
      <h2 id="your-orders-heading">Your orders today</h2>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      {todays.length === 0 ? (
        <p className="hint">No orders yet today.</p>
      ) : (
        <ul className="order-list">
          {todays.map((order) => (
            <li key={order.id} className={`order-status-${order.status}`}>
              <span>{describeOrder(order)}</span>
              <span className="order-status">
                {STATUS_LABELS[order.status]} · {formatPrice(orderTotal(order.lines))}
              </span>
              {order.status === "placed" && (
                <button type="button" className="link-button" onClick={async () => setError(await onCancel(order))}>
                  Cancel order
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
