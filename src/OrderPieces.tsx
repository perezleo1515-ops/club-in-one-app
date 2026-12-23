import { useState, type ReactNode } from "react";
import { describeLines, extraFor, formatPrice, type MenuChoice, type MenuOptionGroup, type OrderLine } from "./halfway";

// Pieces shared by the halfway house and the pro shop order screens: − and + buttons, picking an item's choices, and
// the lines built from those choices.

/** − 0 + for one item. `label` names what's counted, like "Hot Dog" or "Hot Dog for your caddie". */
export function QuantityStepper({
  label,
  quantity,
  max,
  onChange,
}: {
  label: string;
  quantity: number;
  max: number;
  onChange: (quantity: number) => void;
}) {
  return (
    <span className="quantity" role="group" aria-label={`How many ${label}`}>
      <button
        type="button"
        aria-label={`One less ${label}`}
        onClick={() => onChange(quantity - 1)}
        disabled={quantity === 0}
      >
        −
      </button>
      <span aria-live="polite">{quantity}</span>
      <button
        type="button"
        aria-label={`One more ${label}`}
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= max}
      >
        +
      </button>
    </span>
  );
}

/** The lines already added for one item, each with a Remove button. */
export function ChosenLines({ lines, onRemove }: { lines: OrderLine[]; onRemove: (line: OrderLine) => void }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <ul className="chosen-lines">
      {lines.map((line) => (
        <li key={`${line.forCaddie}-${line.choices?.join("|")}`}>
          <span>
            {describeLines([line])} · {formatPrice(line.price * line.quantity)}
            {line.forCaddie && " · for your caddie"}
          </span>
          <button
            type="button"
            className="link-button danger"
            aria-label={`Remove ${describeLines([line])}`}
            onClick={() => onRemove(line)}
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

interface ChoosableItem {
  id: string;
  name: string;
  price: number;
  options?: MenuOptionGroup[];
  soldOut?: string[];
}

/**
 * Picks an item's choices (one cheese, any toppings; a size and a color), then adds it to the order. Sold-out choices
 * show but can't be picked. With `forCaddie`, the member can also send it to the caddie window.
 */
export function ChoicePanel({
  item,
  allowForCaddie = false,
  onAdd,
  onCancel,
}: {
  item: ChoosableItem;
  allowForCaddie?: boolean;
  onAdd: (line: OrderLine) => void;
  onCancel: () => void;
}) {
  const groups = item.options ?? [];
  const soldOut = item.soldOut ?? [];
  // Each pick-one group starts on its first choice that's in stock, like "No cheese" or "S".
  const [picked, setPicked] = useState<string[]>(() =>
    groups
      .filter((group) => group.pickOne)
      .map((group) => group.choices.find((choice) => !soldOut.includes(choice.name))?.name)
      .filter((name): name is string => name !== undefined),
  );
  const [forCaddie, setForCaddie] = useState(false);
  const price = item.price + extraFor(groups, picked);
  // A pick-one set with nothing in stock (every size gone) means the item can't be ordered right now.
  const nothingLeft = groups.find(
    (group) => group.pickOne && group.choices.every((choice) => soldOut.includes(choice.name)),
  );

  function pickOne(group: MenuOptionGroup, name: string) {
    const others = group.choices.map((choice) => choice.name);
    setPicked((current) => [...current.filter((choice) => !others.includes(choice)), name]);
  }
  function toggle(name: string) {
    setPicked((current) => (current.includes(name) ? current.filter((choice) => choice !== name) : [...current, name]));
  }
  // Keep the item's order, so the same burger always reads the same way.
  const inItemOrder = groups
    .flatMap((group) => group.choices.map((choice) => choice.name))
    .filter((name) => picked.includes(name));
  const describe = (choice: MenuChoice) =>
    `${choice.name}${choice.extra > 0 ? ` (+${formatPrice(choice.extra)})` : ""}${
      soldOut.includes(choice.name) ? " (sold out)" : ""
    }`;

  return (
    <div className="choice-panel" role="group" aria-label={`Choices for ${item.name}`}>
      {groups.map((group) => (
        <fieldset key={group.name}>
          <legend>{group.pickOne ? group.name : `${group.name} (any)`}</legend>
          {group.choices.map((choice) => (
            <label key={choice.name} className={soldOut.includes(choice.name) ? "sold-out" : undefined}>
              <input
                type={group.pickOne ? "radio" : "checkbox"}
                name={`${item.id}-${group.name}`}
                checked={picked.includes(choice.name)}
                disabled={soldOut.includes(choice.name)}
                onChange={() => (group.pickOne ? pickOne(group, choice.name) : toggle(choice.name))}
              />
              {describe(choice)}
            </label>
          ))}
        </fieldset>
      ))}
      {allowForCaddie && (
        <label className="for-caddie-choice">
          <input type="checkbox" checked={forCaddie} onChange={() => setForCaddie(!forCaddie)} />
          For my caddie
        </label>
      )}
      {nothingLeft && <p className="hint">Every {nothingLeft.name.toLowerCase()} is sold out right now.</p>}
      <div className="choice-actions">
        <button
          type="button"
          className="primary"
          disabled={nothingLeft !== undefined}
          onClick={() =>
            onAdd({
              itemId: item.id,
              name: item.name,
              price,
              quantity: 1,
              ...(allowForCaddie && { forCaddie }),
              choices: inItemOrder,
            })
          }
        >
          Add {item.name} · {formatPrice(price)}
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/**
 * One section of a member's menu as a dropdown (Leo, 2026-12-06: "it might be better to have drop down menus for each
 * section"): a row with the section's name and a summary, like "6 items" or "2 in your order", that opens to show
 * the items. Every section starts closed, so a long menu fits on one screen.
 */
export function MenuSection({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className={`menu-category dropdown${open ? " open" : ""}`} aria-labelledby={`${id}-title`}>
      <h3>
        <button
          type="button"
          className="menu-section-toggle"
          aria-expanded={open}
          aria-controls={`${id}-items`}
          onClick={onToggle}
        >
          <span id={`${id}-title`}>{title}</span>
          <span className="menu-section-summary">{summary}</span>
          <span className="menu-section-chevron" aria-hidden="true">
            ›
          </span>
        </button>
      </h3>
      {open && <div id={`${id}-items`}>{children}</div>}
    </section>
  );
}
