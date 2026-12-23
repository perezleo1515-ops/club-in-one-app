import { useState, type FormEvent } from "react";
import { ChoiceEditor } from "./ChoiceEditor";
import { ErrorLine } from "./ErrorLine";
import {
  describeLines,
  describeOptions,
  draftFrom,
  formatPrice,
  optionsFromDraft,
  orderTotal,
  parsePrice,
  type OptionGroupDraft,
} from "./halfway";
import { MenuPicture } from "./MenuPicture";
import { PictureSelect } from "./PictureSelect";
import {
  deliveryLabel,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_SHOP_ITEM_NAME_LENGTH,
  shopPictureOf,
  shopPriceLabel,
  shopStatusLabel,
  type ShopCategory,
  type ShopItem,
  type ShopOrder,
  type ShopOrderStatus,
} from "./proShop";
import type { PictureName } from "./pictures";
import { wordsFor, type Storefront } from "./storefronts";
import type { StorefrontStore } from "./storefrontStore";
import { formatName } from "./roster";
import { useSave } from "./useSave";

// What a storefront's staff see (see storefronts.ts): orders to fill, the items for sale or on the menu, and its
// categories or sections (Leo, 2026-12-06).

function LoadState({ loadError, what }: { loadError: string | null; what: string }) {
  return loadError ? (
    <p className="card load-error" role="alert">
      {loadError}
    </p>
  ) : (
    <p className="card" role="status">
      Loading {what}…
    </p>
  );
}

const byPosition = (a: ShopCategory, b: ShopCategory) => a.position - b.position;

/** The next step staff take on an order, which depends on how the member gets it. */
function nextStep(order: ShopOrder): { status: ShopOrderStatus; label: string } | undefined {
  if (order.status === "placed") {
    return order.delivery === "locker"
      ? { status: "delivered", label: `Delivered to locker ${order.locker}` }
      : { status: "ready", label: "Ready for pickup" };
  }
  return order.status === "ready" ? { status: "pickedUp", label: "Picked up" } : undefined;
}

/** The last week's orders: waiting ones first, oldest first, then what's done. */
export function ProShopOrdersPage({
  storefront,
  orders,
  loadError,
  store,
}: {
  storefront: Storefront;
  orders: ShopOrder[] | null;
  loadError: string | null;
  store: StorefrontStore;
}) {
  const { error, saving, run } = useSave();
  if (loadError || orders === null) {
    return <LoadState loadError={loadError} what="orders" />;
  }
  const byTime = (a: ShopOrder, b: ShopOrder) => a.createdAt.localeCompare(b.createdAt);
  const open = orders.filter((order) => order.status === "placed" || order.status === "ready").sort(byTime);
  const done = orders.filter((order) => !open.includes(order)).sort((a, b) => byTime(b, a));
  const when = (order: ShopOrder) =>
    new Date(order.createdAt).toLocaleString("en-US", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  return (
    <>
      <section className="card" aria-labelledby="shop-open-heading">
        <h2 id="shop-open-heading">Orders to fill</h2>
        <p className="hint">Every order is charged to the member's club account.</p>
        <ErrorLine error={error} />
        {open.length === 0 ? (
          <p className="hint">No orders waiting.</p>
        ) : (
          <ul className="order-list">
            {open.map((order) => {
              const next = nextStep(order)!;
              return (
                <li key={order.id} className={`order-status-${order.status}`}>
                  <strong>{order.memberName}</strong>
                  <span className="window-line">{describeLines(order.lines)}</span>
                  <span className="window-line">
                    <span className="window-label">
                      {order.delivery === "locker"
                        ? `Deliver to locker ${order.locker}`
                        : deliveryLabel(storefront, "pickup")}
                    </span>
                  </span>
                  {order.note && <span className="hint window-line">Note: {order.note}</span>}
                  <span className="order-status">
                    {shopStatusLabel(order, storefront)} · {formatPrice(orderTotal(order.lines))} · {when(order)}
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
      <section className="card" aria-labelledby="shop-done-heading">
        <h2 id="shop-done-heading">Done this week</h2>
        {done.length === 0 ? (
          <p className="hint">None yet.</p>
        ) : (
          <ul className="order-list">
            {done.map((order) => (
              <li key={order.id}>
                <span>
                  {order.memberName}: {describeLines(order.lines)}
                </span>
                <span className="order-status">
                  {shopStatusLabel(order, storefront)} · {when(order)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function CategorySelect({
  id,
  label,
  categories,
  value,
  onChange,
}: {
  id?: string;
  label?: string;
  categories: ShopCategory[];
  value: string;
  onChange: (categoryId: string) => void;
}) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      {[...categories].sort(byPosition).map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
        </option>
      ))}
    </select>
  );
}

/** What staff typed for an item, checked: the item's fields, or what's wrong in words. */
function checkItem(name: string, price: string, choices: OptionGroupDraft[]) {
  const formatted = formatName(name);
  const cents = parsePrice(price);
  if (!formatted) {
    return { problem: "Type the item's name." };
  }
  if (cents === null) {
    return { problem: "Type a price like 45 or 45.00." };
  }
  const checked = optionsFromDraft(choices);
  if (checked.problem !== undefined) {
    return { problem: checked.problem };
  }
  return { name: formatted, price: cents, options: checked.options };
}

/** Staff add items, change them, mark sizes sold out, hide them, or remove them. */
export function ProShopItemsPage({
  storefront,
  categories,
  items,
  loadError,
  store,
}: {
  storefront: Storefront;
  categories: ShopCategory[] | null;
  items: ShopItem[] | null;
  loadError: string | null;
  store: StorefrontStore;
}) {
  const words = wordsFor(storefront);
  const { error, saving, run } = useSave();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [picture, setPicture] = useState<PictureName | null>(null);
  const [choices, setChoices] = useState<OptionGroupDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  if (loadError || categories === null || items === null) {
    return <LoadState loadError={loadError} what={storefront.place} />;
  }
  const ordered = [...categories].sort(byPosition);
  if (ordered.length === 0) {
    return (
      <p className="card hint">
        Add a {words.category.toLowerCase()} on the {words.categories} tab first, then add items to it here.
      </p>
    );
  }
  // The category picked, or the first one; the picture follows the category until staff pick one.
  const category = ordered.find((entry) => entry.id === categoryId) ?? ordered[0];
  const shownPicture = picture ?? category.picture;

  async function add(event: FormEvent) {
    event.preventDefault();
    const checked = checkItem(name, price, choices);
    if (checked.problem !== undefined) {
      setFormError(checked.problem);
      return;
    }
    setFormError(null);
    const added = await run(() =>
      store.addItem({
        name: checked.name,
        price: checked.price,
        categoryId: category.id,
        options: checked.options,
        ...(picture && { picture }),
      }),
    );
    if (added) {
      // Clear only what was just saved: on the live database the new item can show before the save is confirmed, and
      // staff may already be typing the next one.
      setName((current) => (current === name ? "" : current));
      setPrice((current) => (current === price ? "" : current));
      setPicture((current) => (current === picture ? null : current));
      setChoices((current) => (current === choices ? [] : current));
    }
  }

  const known = new Set(ordered.map((entry) => entry.id));
  const loose = items.filter((item) => !known.has(item.categoryId));
  return (
    <section className="card halfway-menu" aria-labelledby="shop-items-heading">
      <h2 id="shop-items-heading">{words.items}</h2>
      <form className="menu-add" onSubmit={add} noValidate>
        <div>
          <label htmlFor="shop-item-name">New item</label>
          <input
            id="shop-item-name"
            value={name}
            maxLength={MAX_SHOP_ITEM_NAME_LENGTH}
            placeholder={`Like: ${storefront.itemExample}`}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="shop-item-price">Price</label>
          <input
            id="shop-item-price"
            value={price}
            inputMode="decimal"
            placeholder={storefront.priceExample}
            autoComplete="off"
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="shop-item-category">{words.category}</label>
          <CategorySelect id="shop-item-category" categories={ordered} value={category.id} onChange={setCategoryId} />
        </div>
        <div>
          <label htmlFor="shop-item-picture">Picture</label>
          <PictureSelect
            id="shop-item-picture"
            pictures={storefront.pictures}
            value={shownPicture}
            onChange={setPicture}
          />
        </div>
        <ChoiceEditor itemName="New item" value={choices} onChange={setChoices} />
        <p className="hint">{storefront.choicesHint}</p>
        <button type="submit" className="save-account" disabled={saving}>
          Add item
        </button>
      </form>
      <ErrorLine error={formError ?? error} />
      {items.length === 0 && <p className="hint">No items yet. Members see "{words.empty}" until you add some.</p>}
      {[
        ...ordered,
        ...(loose.length > 0
          ? [{ id: "", name: `No ${words.category.toLowerCase()}`, position: 0, picture: "plate" as const }]
          : []),
      ].map((section) => {
        const inSection = section.id === "" ? loose : items.filter((item) => item.categoryId === section.id);
        return (
          inSection.length > 0 && (
            <section
              key={section.id || "none"}
              className="menu-category"
              aria-labelledby={`shop-${section.id || "none"}`}
            >
              <h3 id={`shop-${section.id || "none"}`}>{section.name}</h3>
              <ul className="menu-list staff">
                {inSection
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((item) => (
                    <ShopItemRow key={item.id} storefront={storefront} item={item} categories={ordered} store={store} />
                  ))}
              </ul>
            </section>
          )
        );
      })}
    </section>
  );
}

function ShopItemRow({
  storefront,
  item,
  categories,
  store,
}: {
  storefront: Storefront;
  item: ShopItem;
  categories: ShopCategory[];
  store: StorefrontStore;
}) {
  const { error, saving, run } = useSave();
  const [mode, setMode] = useState<"view" | "edit" | "stock">("view");
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [picture, setPicture] = useState<PictureName>("plate");
  const [choices, setChoices] = useState<OptionGroupDraft[]>([]);
  const [rowError, setRowError] = useState<string | null>(null);
  const category = categories.find((entry) => entry.id === item.categoryId);
  const soldOut = item.soldOut ?? [];

  /** Starts from the item as it is now, in case another staff phone changed it. */
  function startEditing() {
    setName(item.name);
    setPrice((item.price / 100).toFixed(2));
    setCategoryId(category ? item.categoryId : (categories[0]?.id ?? ""));
    setPicture(shopPictureOf(item, category));
    setChoices(draftFrom(item.options));
    setRowError(null);
    setMode("edit");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const checked = checkItem(name, price, choices);
    if (checked.problem !== undefined) {
      setRowError(checked.problem);
      return;
    }
    setRowError(null);
    // Sold-out marks only stay on choices the item still has.
    const remaining = checked.options.flatMap((group) => group.choices.map((choice) => choice.name));
    const saved = await run(() =>
      store.updateItem(item.id, {
        name: checked.name,
        price: checked.price,
        categoryId,
        picture,
        options: checked.options,
        ...(checked.options.length > 0 && { soldOut: soldOut.filter((choice) => remaining.includes(choice)) }),
      }),
    );
    if (saved) {
      setMode("view");
    }
  }

  if (mode === "edit") {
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
          <CategorySelect
            label={`Category for ${item.name}`}
            categories={categories}
            value={categoryId}
            onChange={setCategoryId}
          />
          <PictureSelect
            label={`Picture for ${item.name}`}
            pictures={storefront.pictures}
            value={picture}
            onChange={setPicture}
          />
          <ChoiceEditor itemName={item.name} value={choices} onChange={setChoices} />
          <button type="submit" className="save-account" disabled={saving}>
            Save
          </button>
          <button type="button" className="link-button" onClick={() => setMode("view")}>
            Cancel
          </button>
        </form>
        <ErrorLine error={rowError ?? error} />
      </li>
    );
  }

  const allChoices = (item.options ?? []).flatMap((group) => group.choices.map((choice) => choice.name));
  return (
    <li className={item.available ? "" : "menu-item-hidden"}>
      <MenuPicture name={shopPictureOf(item, category)} />
      <span className="menu-item-name">
        {item.name}
        <span className="hint">
          {shopPriceLabel(item)}
          {!item.available && " · hidden from members"}
        </span>
        {item.options?.length ? <span className="hint">{describeOptions(item)}</span> : null}
        {soldOut.length > 0 && <span className="hint sold-out-note">Sold out: {soldOut.join(", ")}</span>}
      </span>
      <span className="menu-item-actions">
        <button type="button" className="link-button" onClick={startEditing} aria-label={`Edit ${item.name}`}>
          Edit
        </button>
        {allChoices.length > 0 && (
          <button
            type="button"
            className="link-button"
            aria-expanded={mode === "stock"}
            aria-label={`Sold out choices for ${item.name}`}
            onClick={() => setMode(mode === "stock" ? "view" : "stock")}
          >
            Sold out…
          </button>
        )}
        <button
          type="button"
          className="link-button"
          disabled={saving}
          aria-label={`${item.available ? "Hide" : "Show"} ${item.name}`}
          onClick={() => run(() => store.updateItem(item.id, { available: !item.available }))}
        >
          {item.available ? "Hide" : "Show"}
        </button>
        <button
          type="button"
          className="link-button danger"
          disabled={saving}
          aria-label={`Remove ${item.name}`}
          onClick={() => run(() => store.removeItem(item.id))}
        >
          Remove
        </button>
      </span>
      {mode === "stock" && (
        <fieldset className="stock-panel">
          <legend>Tick what's sold out. Members can't pick it until you untick it.</legend>
          {allChoices.map((choice) => (
            <label key={choice}>
              <input
                type="checkbox"
                checked={soldOut.includes(choice)}
                disabled={saving}
                onChange={() =>
                  run(() =>
                    store.updateItem(item.id, {
                      soldOut: soldOut.includes(choice)
                        ? soldOut.filter((other) => other !== choice)
                        : [...soldOut, choice],
                    }),
                  )
                }
              />
              {choice}
            </label>
          ))}
        </fieldset>
      )}
      <ErrorLine error={error} />
    </li>
  );
}

/** Staff rename, reorder, add, and remove the storefront's categories (a menu's sections). */
export function ProShopCategoriesPage({
  storefront,
  categories,
  items,
  loadError,
  store,
}: {
  storefront: Storefront;
  categories: ShopCategory[] | null;
  items: ShopItem[] | null;
  loadError: string | null;
  store: StorefrontStore;
}) {
  const words = wordsFor(storefront);
  const { error, saving, run } = useSave();
  const [name, setName] = useState("");
  const [picture, setPicture] = useState<PictureName>(storefront.pictures[0]);
  const [formError, setFormError] = useState<string | null>(null);
  if (loadError || categories === null || items === null) {
    return <LoadState loadError={loadError} what={storefront.place} />;
  }
  const ordered = [...categories].sort(byPosition);

  async function add(event: FormEvent) {
    event.preventDefault();
    const formatted = formatName(name);
    if (!formatted) {
      setFormError(`Type the ${words.category.toLowerCase()}'s name.`);
      return;
    }
    if (ordered.some((category) => category.name.toLowerCase() === formatted.toLowerCase())) {
      setFormError(`There's already a ${formatted} ${words.category.toLowerCase()}.`);
      return;
    }
    setFormError(null);
    const position = ordered.length > 0 ? ordered[ordered.length - 1].position + 1 : 0;
    if (await run(() => store.addCategory({ name: formatted, picture, position }))) {
      setName((current) => (current === name ? "" : current));
    }
  }

  return (
    <section className="card halfway-menu" aria-labelledby="shop-categories-heading">
      <h2 id="shop-categories-heading">{words.categories}</h2>
      <p className="hint">Members see {storefront.isMenu ? "the menu" : "the shop"} in this order.</p>
      <ErrorLine error={error} />
      <ul className="menu-list staff">
        {ordered.map((category, index) => (
          <CategoryRow
            key={category.id}
            category={category}
            itemCount={items.filter((item) => item.categoryId === category.id).length}
            above={ordered[index - 1]}
            below={ordered[index + 1]}
            saving={saving}
            run={run}
            store={store}
          />
        ))}
      </ul>
      <form className="menu-add" onSubmit={add} noValidate>
        <div>
          <label htmlFor="shop-category-name">New {words.category.toLowerCase()}</label>
          <input
            id="shop-category-name"
            value={name}
            maxLength={MAX_CATEGORY_NAME_LENGTH}
            placeholder={words.categoryExample}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="shop-category-picture">Picture</label>
          <PictureSelect
            id="shop-category-picture"
            pictures={storefront.pictures}
            value={picture}
            onChange={setPicture}
          />
        </div>
        <button type="submit" className="save-account" disabled={saving}>
          Add {words.category.toLowerCase()}
        </button>
      </form>
      <ErrorLine error={formError} />
    </section>
  );
}

function CategoryRow({
  category,
  itemCount,
  above,
  below,
  saving,
  run,
  store,
}: {
  category: ShopCategory;
  itemCount: number;
  above?: ShopCategory;
  below?: ShopCategory;
  saving: boolean;
  run: (action: () => Promise<void>) => Promise<boolean>;
  store: StorefrontStore;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(category.name);
  const [rowError, setRowError] = useState<string | null>(null);

  async function rename(event: FormEvent) {
    event.preventDefault();
    const formatted = formatName(name);
    if (!formatted) {
      setRowError("Type the category's name.");
      return;
    }
    setRowError(null);
    if (await run(() => store.updateCategory(category.id, { name: formatted }))) {
      setRenaming(false);
    }
  }

  if (renaming) {
    return (
      <li>
        <form className="menu-add" onSubmit={rename} noValidate>
          <input
            aria-label={`New name for ${category.name}`}
            value={name}
            maxLength={MAX_CATEGORY_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="save-account" disabled={saving}>
            Save
          </button>
          <button type="button" className="link-button" onClick={() => setRenaming(false)}>
            Cancel
          </button>
        </form>
        <ErrorLine error={rowError} />
      </li>
    );
  }
  return (
    <li>
      <MenuPicture name={category.picture} />
      <span className="menu-item-name">
        {category.name}
        <span className="hint">{itemCount === 1 ? "1 item" : `${itemCount} items`}</span>
      </span>
      <span className="menu-item-actions">
        <button
          type="button"
          className="link-button"
          disabled={saving || !above}
          aria-label={`Move ${category.name} up`}
          onClick={() => above && run(() => store.swapCategories(category, above))}
        >
          ▲ Up
        </button>
        <button
          type="button"
          className="link-button"
          disabled={saving || !below}
          aria-label={`Move ${category.name} down`}
          onClick={() => below && run(() => store.swapCategories(category, below))}
        >
          ▼ Down
        </button>
        <button
          type="button"
          className="link-button"
          aria-label={`Rename ${category.name}`}
          onClick={() => {
            setName(category.name);
            setRenaming(true);
          }}
        >
          Rename
        </button>
        {itemCount === 0 ? (
          <button
            type="button"
            className="link-button danger"
            disabled={saving}
            aria-label={`Remove ${category.name}`}
            onClick={() => run(() => store.removeCategory(category.id))}
          >
            Remove
          </button>
        ) : (
          <span className="hint">Move its items to remove it</span>
        )}
      </span>
    </li>
  );
}
