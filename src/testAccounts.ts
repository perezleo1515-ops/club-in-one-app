// Accounts for tests: one of each role, signed in through the in-memory account service.
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createLocalAccountService, type Account, type Role } from "./accounts";

export function testAccount(role: Role, overrides: Partial<Account> = {}): Account {
  return { uid: `${role}-uid`, name: `Test ${role}`, email: `${role}@example.com`, role, ...overrides };
}

/** Signed in as the caddie master, who can see every screen, including the rating form. */
export function signedInAsMaster() {
  return createLocalAccountService(testAccount("master"));
}

/** As a member, opens a section from the home screen (going home first if needed), like "Caddie Shack". */
export async function openMemberSection(label: "Course" | "Caddie Shack" | "Clubhouse" | "Pool House" | "Pro Shop") {
  const home = screen.queryByRole("button", { name: "‹ Home" });
  if (home) {
    await userEvent.click(home);
  }
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}`) }));
}

/** Opens every closed section of the menu on screen, like a member tapping each row (they all start closed). */
export async function openAllMenuSections() {
  for (const toggle of document.querySelectorAll<HTMLButtonElement>('.menu-section-toggle[aria-expanded="false"]')) {
    await userEvent.click(toggle);
  }
}

/** The menu's section names, in order, as each row shows them. */
export function menuSectionNames(): string[] {
  return [...document.querySelectorAll(".menu-section-toggle > span:first-child")].map(
    (name) => name.textContent ?? "",
  );
}
