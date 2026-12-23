import { useState } from "react";

/** Which of a menu's dropdown sections are open; every one starts closed (Leo, 2026-12-06). */
export function useOpenSections(): [string[], (section: string) => void] {
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (section: string) =>
    setOpen((current) =>
      current.includes(section) ? current.filter((other) => other !== section) : [...current, section],
    );
  return [open, toggle];
}
