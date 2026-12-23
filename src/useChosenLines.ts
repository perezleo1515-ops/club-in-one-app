import { useState } from "react";
import type { OrderLine } from "./halfway";

/** Lines built from choices, kept apart from − and + items. Adding the same choices again adds one more. */
export function useChosenLines(maxQuantity: number) {
  const [chosenLines, setChosenLines] = useState<OrderLine[]>([]);
  function addChosen(line: OrderLine) {
    setChosenLines((current) => {
      const same = (other: OrderLine) =>
        other.itemId === line.itemId &&
        Boolean(other.forCaddie) === Boolean(line.forCaddie) &&
        (other.choices ?? []).join("|") === (line.choices ?? []).join("|");
      return current.some(same)
        ? current.map((other) =>
            same(other) ? { ...other, quantity: Math.min(maxQuantity, other.quantity + 1) } : other,
          )
        : [...current, line];
    });
  }
  return {
    chosenLines,
    addChosen,
    removeChosen: (line: OrderLine) => setChosenLines((current) => current.filter((other) => other !== line)),
    clearChosen: () => setChosenLines([]),
  };
}
