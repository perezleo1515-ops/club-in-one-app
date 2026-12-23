import { useEffect, useState, type FormEvent } from "react";
import { describeLines, formatPrice, orderTotal, sectionSummary, type OrderLine } from "./halfway";
import { MenuPicture } from "./MenuPicture";
import { ChoicePanel, ChosenLines, MenuSection, QuantityStepper } from "./OrderPieces";
import {
  deliveryLabel,
  isShopOrderNews,
  isValidLocker,
  MAX_SHOP_ORDER_LINES,
  MAX_SHOP_QUANTITY,
  shopPictureOf,
  shopPriceLabel,
  shopStatusLabel,
  type Delivery,
  type NewShopOrder,
  type ShopCategory,
  type ShopItem,
  type ShopOrder,
} from "./proShop";
import { wordsFor, type Storefront } from "./storefronts";
import { useChosenLines } from "./useChosenLines";
import { useOpenSections } from "./useOpenSections";

interface ProShopPageProps {
  storefront: Storefront;
  member: { uid: string; name: string; lockerNumber?: string };
  today: string;
  categories: ShopCategory[] | null; // null while loading
  items: ShopItem[] | null;
  orders: ShopOrder[] | null; // null while loading; not loaded for a storefront that doesn't take orders
  loadError: string | null;
  /** Each resolves to an error message, or null if it worked. */
  onPlace: (order: NewShopOrder) => Promise<string | null>;
  onCancel: (order: ShopOrder) => Promise<string | null>;
  onSeen: (order: ShopOrder) => void;
  /** Saves the member's locker number on their account, for next time. */
  onSaveLocker: (locker: string) => Promise<string | null>;
}

/**
 * Members browse a storefront by section: they shop the pro shop or order ahead from the pool house, charged to their
 * club account, or read the clubhouse's menu.
 */
export function ProShopPage(props: ProShopPageProps) {
  const { storefront, categories, items, orders, loadError, onSeen } = props;

  // Seeing the order here counts as seeing that it's ready or delivered, so it stops counting on the bell.
  useEffect(() => {
    (orders ?? []).filter(isShopOrderNews).forEach(onSeen);
  }, [orders, onSeen]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (categories === null || items === null || (storefront.ordering && orders === null)) {
    return (
      <p className="card" role="status">
        Loading {storefront.place}…
      </p>
    );
  }
  if (!storefront.ordering) {
    return <ReadOnlyMenu storefront={storefront} categories={categories} items={items} />;
  }
  return (
    <>
      <ShopForm {...props} categories={categories} items={items} />
      <YourShopOrders storefront={storefront} orders={orders ?? []} onCancel={props.onCancel} />
    </>
  );
}

/** Items still offered, grouped under their sections in staff's order; anything in a removed section comes last. */
function sectionsOf(categories: ShopCategory[], available: ShopItem[]) {
  const known = new Set(categories.map((category) => category.id));
  const other: ShopCategory = { id: "other", name: "More", position: 0, picture: "plate" };
  return [...categories]
    .sort((a, b) => a.position - b.position)
    .map((category) => ({ category, inCategory: available.filter((item) => item.categoryId === category.id) }))
    .concat([{ category: other, inCategory: available.filter((item) => !known.has(item.categoryId)) }])
    .filter(({ inCategory }) => inCategory.length > 0);
}

/**
 * "Choice of temperature, cheese, toppings, and side": what a dish lets you pick, in one short line, since a menu
 * members only read doesn't need every cheese listed under every burger (the server has the details).
 */
function choiceSummary(item: ShopItem): string {
  const names = (item.options ?? []).map((group) => group.name.toLowerCase());
  const list =
    names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `Choice of ${list}`;
}

/** A menu members read, like the clubhouse's dinner menu: each dish with its picture, price, and choices. */
function ReadOnlyMenu({
  storefront,
  categories,
  items,
}: {
  storefront: Storefront;
  categories: ShopCategory[];
  items: ShopItem[];
}) {
  const available = items.filter((item) => item.available).sort((a, b) => a.name.localeCompare(b.name));
  const [openSections, toggleSection] = useOpenSections();
  return (
    <section className="card halfway-order" aria-labelledby={`${storefront.id}-menu-heading`}>
      <h2 id={`${storefront.id}-menu-heading`}>{storefront.name} menu</h2>
      {available.length === 0 ? (
        <p className="hint">{wordsFor(storefront).empty} Ask your server what's on tonight.</p>
      ) : (
        sectionsOf(categories, available).map(({ category, inCategory }) => (
          <MenuSection
            key={category.id}
            id={`${storefront.id}-${category.id}`}
            title={category.name}
            summary={sectionSummary(inCategory.length, 0)}
            open={openSections.includes(category.id)}
            onToggle={() => toggleSection(category.id)}
          >
            <ul className="menu-list">
              {inCategory.map((item) => (
                <li key={item.id}>
                  <MenuPicture name={shopPictureOf(item, category)} />
                  <span className="menu-item-name">
                    {item.name}
                    <span className="hint">{shopPriceLabel(item)}</span>
                    {item.options?.length ? <span className="hint">{choiceSummary(item)}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </MenuSection>
        ))
      )}
    </section>
  );
}

function ShopForm({
  storefront,
  member,
  today,
  categories,
  items,
  onPlace,
  onSaveLocker,
}: ProShopPageProps & { categories: ShopCategory[]; items: ShopItem[] }) {
  const available = items.filter((item) => item.available).sort((a, b) => a.name.localeCompare(b.name));
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const { chosenLines, addChosen, removeChosen, clearChosen } = useChosenLines(MAX_SHOP_QUANTITY);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [openSections, toggleSection] = useOpenSections();
  const [delivery, setDelivery] = useState<Delivery>("pickup");
  const [locker, setLocker] = useState(member.lockerNumber ?? "");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [sending, setSending] = useState(false);

  const simpleLines: OrderLine[] = available
    .filter((item) => !item.options?.length && (quantities[item.id] ?? 0) > 0)
    .map((item) => ({ itemId: item.id, name: item.name, price: item.price, quantity: quantities[item.id] }));
  const lines = [...simpleLines, ...chosenLines];

  async function place(event: FormEvent) {
    event.preventDefault();
    if (sending) {
      return;
    }
    const trimmedLocker = locker.trim();
    const problem =
      lines.length === 0
        ? "Add at least one item to your order."
        : lines.length > MAX_SHOP_ORDER_LINES
          ? `Up to ${MAX_SHOP_ORDER_LINES} different items per order. Send the rest as a second order.`
          : delivery === "locker" && !isValidLocker(trimmedLocker)
            ? "Type your locker number, like 112 (letters, numbers, and dashes only)."
            : null;
    if (problem) {
      setStatus({ text: problem, ok: false });
      return;
    }
    setSending(true);
    const error = await onPlace({
      memberUid: member.uid,
      memberName: member.name,
      date: today,
      lines,
      delivery,
      locker: delivery === "locker" ? trimmedLocker : "",
      note: note.trim(),
    });
    // The locker number is remembered on the member's account the first time, or when it changes.
    const lockerSaveError =
      !error && delivery === "locker" && trimmedLocker !== member.lockerNumber
        ? await onSaveLocker(trimmedLocker)
        : null;
    setSending(false);
    if (error) {
      setStatus({ text: error, ok: false });
      return;
    }
    setStatus({
      text:
        (delivery === "locker"
          ? `Order sent! It'll be delivered to locker ${trimmedLocker}, and you'll hear when it's there.`
          : `Order sent! You'll hear when it's ready at ${storefront.place}.`) +
        " It's charged to your club account." +
        (lockerSaveError ? " (Your locker number couldn't be saved for next time.)" : ""),
      ok: true,
    });
    setQuantities({});
    clearChosen();
    setNote("");
  }

  if (available.length === 0) {
    return (
      <section className="card">
        <h2>{storefront.name}</h2>
        <p className="hint">
          {wordsFor(storefront).empty} Stop by {storefront.place} to see what's {storefront.isMenu ? "on" : "in"}.
        </p>
      </section>
    );
  }

  return (
    <form className="card halfway-order" onSubmit={place} noValidate>
      <h2>{storefront.name}</h2>
      <p className="hint">
        Charged to your club account. Pick it up at {storefront.place}
        {storefront.lockerDelivery ? ", or have it delivered to your locker." : "."}
      </p>
      {sectionsOf(categories, available).map(({ category, inCategory }) => (
        <MenuSection
          key={category.id}
          id={`shop-${category.id}`}
          title={category.name}
          summary={sectionSummary(
            inCategory.length,
            lines
              .filter((line) => inCategory.some((item) => item.id === line.itemId))
              .reduce((sum, line) => sum + line.quantity, 0),
          )}
          open={openSections.includes(category.id)}
          onToggle={() => toggleSection(category.id)}
        >
          <ul className="menu-list">
            {inCategory.map((item) => (
              <li key={item.id}>
                <MenuPicture name={shopPictureOf(item, category)} />
                <span className="menu-item-name">
                  {item.name}
                  <span className="hint">{shopPriceLabel(item)}</span>
                </span>
                {item.options?.length ? (
                  <>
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
                        onAdd={(line) => {
                          setStatus(null);
                          setChoosing(null);
                          addChosen(line);
                        }}
                        onCancel={() => setChoosing(null)}
                      />
                    )}
                    <ChosenLines
                      lines={chosenLines.filter((line) => line.itemId === item.id)}
                      onRemove={removeChosen}
                    />
                  </>
                ) : (
                  <QuantityStepper
                    label={item.name}
                    quantity={quantities[item.id] ?? 0}
                    max={MAX_SHOP_QUANTITY}
                    onChange={(quantity) => {
                      setStatus(null);
                      setQuantities((current) => ({
                        ...current,
                        [item.id]: Math.min(MAX_SHOP_QUANTITY, Math.max(0, quantity)),
                      }));
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </MenuSection>
      ))}

      {storefront.lockerDelivery && (
        <fieldset className="delivery-choice">
          <legend>How do you want it?</legend>
          {(["pickup", "locker"] as Delivery[]).map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name="shop-delivery"
                checked={delivery === choice}
                onChange={() => {
                  setStatus(null);
                  setDelivery(choice);
                }}
              />
              {deliveryLabel(storefront, choice)}
              {choice === "locker" && member.lockerNumber && ` (${member.lockerNumber})`}
            </label>
          ))}
        </fieldset>
      )}
      {delivery === "locker" && (
        <>
          <label htmlFor="shop-locker">Locker number</label>
          <input
            id="shop-locker"
            value={locker}
            maxLength={10}
            inputMode="text"
            autoComplete="off"
            placeholder="Like: 112"
            onChange={(event) => {
              setStatus(null);
              setLocker(event.target.value);
            }}
          />
          <p className="hint">Saved on your account, so it's filled in next time.</p>
        </>
      )}
      <label htmlFor="shop-note">Note (optional)</label>
      <input
        id="shop-note"
        value={note}
        maxLength={100}
        placeholder={storefront.isMenu ? "Like: no onions, sauce on the side" : "Like: gift wrap, please"}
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

function YourShopOrders({
  storefront,
  orders,
  onCancel,
}: {
  storefront: Storefront;
  orders: ShopOrder[];
  onCancel: (order: ShopOrder) => Promise<string | null>;
}) {
  const [error, setError] = useState<string | null>(null);
  const newestFirst = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
  return (
    <section className="card" aria-labelledby="shop-yours-heading">
      <h2 id="shop-yours-heading">Your {storefront.place.replace(/^the /, "")} orders</h2>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      {newestFirst.length === 0 ? (
        <p className="hint">No orders yet.</p>
      ) : (
        <ul className="order-list">
          {newestFirst.map((order) => (
            <li key={order.id} className={`order-status-${order.status}`}>
              <span>{describeLines(order.lines)}</span>
              <span className="order-status">
                {shopStatusLabel(order, storefront)} · {formatPrice(orderTotal(order.lines))}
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
