import { useState, type FormEvent } from "react";
import {
  CATEGORY_LABELS,
  describeOptions,
  categoryOf,
  describeLines,
  describeOrder,
  draftFrom,
  formatPrice,
  linesByWindow,
  MAX_ITEM_NAME_LENGTH,
  MENU_CATEGORIES,
  MENU_PICTURES,
  optionsFromDraft,
  orderTotal,
  parsePrice,
  pictureOf,
  STATUS_LABELS,
  type HalfwayOrder,
  type MenuCategory,
  type MenuItem,
  type MenuPictureName,
  type OptionGroupDraft,
  type OrderStatus,
} from "./halfway";
import { ChoiceEditor } from "./ChoiceEditor";
import { ErrorLine } from "./ErrorLine";
import type { HalfwayStore } from "./halfwayStore";
import { MenuPicture } from "./MenuPicture";
import { PictureSelect } from "./PictureSelect";
import { formatName } from "./roster";
import { useSave } from "./useSave";

interface OrdersProps {
  orders: HalfwayOrder[] | null;
  loadError: string | null;
  store: HalfwayStore;
}

const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  placed: { status: "ready", label: "Ready" },
  ready: { status: "pickedUp", label: "Picked up" },
};

/** Today's orders, newest waiting first: staff mark each ready, then picked up. */
export function HalfwayOrdersPage({ orders, loadError, store }: OrdersProps) {
  const { error, saving, run } = useSave();
  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (orders === null) {
    return (
      <p className="card" role="status">
        Loading orders…
      </p>
    );
  }
  const byTime = (a: HalfwayOrder, b: HalfwayOrder) => a.createdAt.localeCompare(b.createdAt);
  const open = orders.filter((order) => order.status === "placed" || order.status === "ready").sort(byTime);
  const done = orders.filter((order) => order.status === "pickedUp" || order.status === "cancelled").sort(byTime);
  return (
    <>
      <section className="card" aria-labelledby="open-orders-heading">
        <h2 id="open-orders-heading">Orders to make</h2>
        <p className="hint">Every order is charged to the member's club account.</p>
        <ErrorLine error={error} />
        {open.length === 0 ? (
          <p className="hint">No orders waiting.</p>
        ) : (
          <ul className="order-list">
            {open.map((order) => {
              const next = NEXT_STEP[order.status]!;
              const windows = linesByWindow(order.lines);
              return (
                <li key={order.id} className={`order-status-${order.status}`}>
                  <strong>{order.memberName}</strong>
                  {windows.member.length > 0 && (
                    <span className="window-line">
                      <span className="window-label">Member window:</span> {describeLines(windows.member)}
                    </span>
                  )}
                  {windows.caddie.length > 0 && (
                    <span className="window-line">
                      <span className="window-label">Caddie window, for {order.caddieName}:</span>{" "}
                      {describeLines(windows.caddie)}
                    </span>
                  )}
                  {order.note && <span className="hint">Note: {order.note}</span>}
                  <span className="order-status">
                    {STATUS_LABELS[order.status]} · {formatPrice(orderTotal(order.lines))}
                    {order.turnAfter && ` · finishing ${order.turnAfter}`} ·{" "}
                    {new Date(order.createdAt).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                  <div className="request-actions">
                    <button
                      type="button"
                      className="primary"
                      disabled={saving}
                      aria-label={`${next.label}: ${order.memberName}'s order`}
                      onClick={() => run(() => store.setStatus(order, next.status))}
                    >
                      {next.label}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="card" aria-labelledby="done-orders-heading">
        <h2 id="done-orders-heading">Done today</h2>
        {done.length === 0 ? (
          <p className="hint">None yet.</p>
        ) : (
          <ul className="order-list">
            {done.map((order) => (
              <li key={order.id}>
                <span>
                  {order.memberName}: {describeOrder(order)}
                </span>
                <span className="order-status">{STATUS_LABELS[order.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

interface MenuProps {
  menu: MenuItem[] | null;
  loadError: string | null;
  store: HalfwayStore;
}

/** Staff keep the menu up to date: add, rename, reprice, hide what's run out, or remove. */
export function HalfwayMenuPage({ menu, loadError, store }: MenuProps) {
  const { error, saving, run } = useSave();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<MenuCategory>("food");
  const [picture, setPicture] = useState<MenuPictureName>("plate");
  const [choices, setChoices] = useState<OptionGroupDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (menu === null) {
    return (
      <p className="card" role="status">
        Loading the menu…
      </p>
    );
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const formatted = formatName(name);
    const cents = parsePrice(price);
    if (!formatted) {
      setFormError("Type the item's name.");
      return;
    }
    if (cents === null) {
      setFormError("Type a price like 4.50.");
      return;
    }
    const checked = optionsFromDraft(choices);
    if (checked.problem !== undefined) {
      setFormError(checked.problem);
      return;
    }
    setFormError(null);
    if (
      await run(() => store.addMenuItem({ name: formatted, price: cents, category, picture, options: checked.options }))
    ) {
      // Clear only what was just saved: on the live database the new item can show before the save is confirmed, and
      // staff may already be typing the next one.
      setName((current) => (current === name ? "" : current));
      setPrice((current) => (current === price ? "" : current));
      setChoices((current) => (current === choices ? [] : current));
    }
  }

  return (
    <section className="card halfway-menu" aria-labelledby="menu-heading">
      <h2 id="menu-heading">Menu</h2>
      <form className="menu-add" onSubmit={add} noValidate>
        <div>
          <label htmlFor="menu-name">New item</label>
          <input
            id="menu-name"
            value={name}
            maxLength={MAX_ITEM_NAME_LENGTH}
            placeholder="Like: Hot dog"
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="menu-price">Price</label>
          <input
            id="menu-price"
            value={price}
            inputMode="decimal"
            placeholder="4.50"
            autoComplete="off"
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="menu-category">Category</label>
          <CategorySelect id="menu-category" value={category} onChange={setCategory} />
        </div>
        <div>
          <label htmlFor="menu-picture">Picture</label>
          <PictureSelect id="menu-picture" pictures={MENU_PICTURES} value={picture} onChange={setPicture} />
        </div>
        <ChoiceEditor itemName="New item" value={choices} onChange={setChoices} />
        <button type="submit" className="save-account" disabled={saving}>
          Add item
        </button>
      </form>
      <ErrorLine error={formError ?? error} />
      {menu.length === 0 ? (
        <p className="hint">No items. Members see "The menu isn't up yet" until you add some.</p>
      ) : (
        MENU_CATEGORIES.map((section) => {
          const items = menu.filter((item) => categoryOf(item) === section);
          return (
            items.length > 0 && (
              <section key={section} className="menu-category" aria-labelledby={`staff-menu-${section}`}>
                <h3 id={`staff-menu-${section}`}>{CATEGORY_LABELS[section]}</h3>
                <ul className="menu-list staff">
                  {items
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((item) => (
                      <MenuRow key={item.id} item={item} store={store} />
                    ))}
                </ul>
              </section>
            )
          );
        })
      )}
    </section>
  );
}

function MenuRow({ item, store }: { item: MenuItem; store: HalfwayStore }) {
  const { error, saving, run } = useSave();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState((item.price / 100).toFixed(2));
  const [category, setCategory] = useState<MenuCategory>(categoryOf(item));
  const [picture, setPicture] = useState<MenuPictureName>(pictureOf(item));
  const [choices, setChoices] = useState<OptionGroupDraft[]>(draftFrom(item.options));
  const [rowError, setRowError] = useState<string | null>(null);

  /** Starts from the item as it is now, in case another staff phone changed it. */
  function startEditing() {
    setName(item.name);
    setPrice((item.price / 100).toFixed(2));
    setCategory(categoryOf(item));
    setPicture(pictureOf(item));
    setChoices(draftFrom(item.options));
    setRowError(null);
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const formatted = formatName(name);
    const cents = parsePrice(price);
    if (!formatted || cents === null) {
      setRowError(!formatted ? "Type the item's name." : "Type a price like 4.50.");
      return;
    }
    const checked = optionsFromDraft(choices);
    if (checked.problem !== undefined) {
      setRowError(checked.problem);
      return;
    }
    setRowError(null);
    if (
      await run(() =>
        store.updateMenuItem(item.id, {
          name: formatted,
          price: cents,
          category,
          picture,
          options: checked.options,
        }),
      )
    ) {
      setEditing(false);
    }
  }

  if (editing) {
    return (
      <li>
        <form className="menu-add" onSubmit={save} noValidate>
          <input aria-label={`Name for ${item.name}`} value={name} onChange={(event) => setName(event.target.value)} />
          <input
            aria-label={`Price for ${item.name}`}
            value={price}
            inputMode="decimal"
            onChange={(event) => setPrice(event.target.value)}
          />
          <CategorySelect label={`Category for ${item.name}`} value={category} onChange={setCategory} />
          <PictureSelect
            label={`Picture for ${item.name}`}
            pictures={MENU_PICTURES}
            value={picture}
            onChange={setPicture}
          />
          <ChoiceEditor itemName={item.name} value={choices} onChange={setChoices} />
          <button type="submit" className="save-account" disabled={saving}>
            Save
          </button>
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
        <ErrorLine error={rowError ?? error} />
      </li>
    );
  }
  return (
    <li className={item.available ? "" : "menu-item-hidden"}>
      <MenuPicture name={pictureOf(item)} />
      <span className="menu-item-name">
        {item.name}
        <span className="hint">
          {formatPrice(item.price)}
          {!item.available && " · hidden from members"}
        </span>
        {item.options?.length ? <span className="hint">{describeOptions(item)}</span> : null}
      </span>
      <span className="menu-item-actions">
        <button type="button" className="link-button" onClick={startEditing} aria-label={`Edit ${item.name}`}>
          Edit
        </button>
        <button
          type="button"
          className="link-button"
          disabled={saving}
          aria-label={`${item.available ? "Hide" : "Show"} ${item.name}`}
          onClick={() => run(() => store.updateMenuItem(item.id, { available: !item.available }))}
        >
          {item.available ? "Hide (sold out)" : "Show"}
        </button>
        <button
          type="button"
          className="link-button danger"
          disabled={saving}
          aria-label={`Remove ${item.name}`}
          onClick={() => run(() => store.removeMenuItem(item.id))}
        >
          Remove
        </button>
      </span>
      <ErrorLine error={error} />
    </li>
  );
}

function CategorySelect({
  id,
  label,
  value,
  onChange,
}: {
  id?: string;
  label?: string;
  value: MenuCategory;
  onChange: (category: MenuCategory) => void;
}) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value as MenuCategory)}>
      {MENU_CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {CATEGORY_LABELS[category]}
        </option>
      ))}
    </select>
  );
}
