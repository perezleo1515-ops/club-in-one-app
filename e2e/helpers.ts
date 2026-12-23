// Helpers for the browser tests: empty the local test services, sign in as a made-up person, and set up data
// directly (as the database owner) when a test needs a starting point rather than testing how it's made.
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

const PROJECT = "demo-caddie-ratings"; // matches .env.emulator; "demo-" projects only exist locally
const FIRESTORE = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
// The local database accepts this as its owner, which skips the rules. Only for setting up tests.
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };

/** Deletes every account and every record, so each test starts from nothing. */
export async function resetLocalServices() {
  const responses = await Promise.all([
    fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" }),
    fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" }),
  ]);
  for (const response of responses) {
    expect(response.ok, `resetting the local test services: ${response.status}`).toBe(true);
  }
}

type FieldValue = string | number | boolean | string[];

function toValue(value: FieldValue): object {
  return Array.isArray(value)
    ? { arrayValue: { values: value.map(toValue) } }
    : typeof value === "string"
      ? { stringValue: value }
      : typeof value === "boolean"
        ? { booleanValue: value }
        : { integerValue: String(value) };
}

function toFields(data: Record<string, FieldValue>) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toValue(value)]));
}

/** Sets fields on a record directly, as the database owner. */
export async function setRecord(path: string, data: Record<string, FieldValue>) {
  const mask = Object.keys(data)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join("&");
  const response = await fetch(`${FIRESTORE}/${path}?${mask}`, {
    method: "PATCH",
    headers: OWNER,
    body: JSON.stringify({ fields: toFields(data) }),
  });
  expect(response.ok, `setting ${path}: ${await response.text()}`).toBe(true);
}

/** The account id of the person who signed in with this email. */
export async function uidForEmail(email: string): Promise<string> {
  const response = await fetch(`${FIRESTORE}:runQuery`, {
    method: "POST",
    headers: OWNER,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "users" }],
        where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } },
      },
    }),
  });
  const results = (await response.json()) as { document?: { name: string } }[];
  const found = results.find((result) => result.document);
  expect(found, `no account for ${email}`).toBeTruthy();
  return found!.document!.name.split("/").pop()!;
}

/**
 * Gives an existing account a role (and Club staff their duties) directly, for tests about something other than
 * approving accounts. Approving through the screens is tested in offices.e2e.ts and everyScreen.e2e.ts.
 */
export async function giveRole(email: string, role: string, duties?: string[]) {
  await setAccount(email, { role, ...(duties && { duties }) });
}

/** Sets fields on an existing account directly, as the database owner. */
export async function setAccount(email: string, fields: Record<string, FieldValue>) {
  await setRecord(`users/${await uidForEmail(email)}`, fields);
}

/** Makes an existing account the caddie master, as the club does once when the app is set up. */
export async function makeCaddieMaster(email: string) {
  await setRecord(`users/${await uidForEmail(email)}`, { role: "master" });
}

// Every window a test opens, so they're all closed before the next test empties the database. A window left open
// keeps its app running and reacting while the next test starts.
const openWindows: BrowserContext[] = [];

export async function closeAllWindows() {
  await Promise.all(openWindows.splice(0).map((context) => context.close()));
}

/**
 * Opens the app in its own browser window (like a separate phone) and signs in with Google as a made-up person,
 * through the local test sign-in window.
 */
export async function signIn(browser: Browser, person: { name: string; email: string }): Promise<Page> {
  const context = await browser.newContext();
  openWindows.push(context);
  // The test sign-in window loads its look from other websites; when they're slow it never finishes loading. It
  // works without them, so skip them. (The app's own fonts are bundled, so nothing it uses comes from these.)
  await context.route(/unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/");
  // Club in One's first page: pick the club, which leads to its sign-in.
  await page.getByRole("button", { name: /Butterfield Country Club/ }).click();
  // On its first load, the test app can be slow to get ready, so wait for the button, then allow the sign-in
  // window extra time. Click only once: a second click opens a second window and cancels the first sign-in.
  const button = page.getByRole("button", { name: "Sign in with Google" });
  await button.waitFor();
  const [popup] = await Promise.all([page.waitForEvent("popup", { timeout: 30_000 }), button.click()]);
  // Clicking before the sign-in window's page is ready does nothing.
  await popup.waitForLoadState("load");
  await popup.locator("#add-account-button").click();
  await popup.locator("#email-input").fill(person.email);
  await popup.locator("#display-name-input").fill(person.name);
  await popup.locator("#sign-in").click();
  // Every new account starts out waiting for the caddie master.
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible();
  return page;
}

/** As a member, opens a section from the home screen (going home first if needed). */
export async function openMemberSection(
  page: Page,
  label: "Course" | "Caddie Shack" | "Clubhouse" | "Pool House" | "Pro Shop",
) {
  const home = page.getByRole("button", { name: "‹ Home" });
  if (await home.isVisible()) {
    await home.click();
  }
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

/** A date as "YYYY-MM-DD", days from today. */
export function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Answers "No, I'm a member" while waiting for approval, and waits for it to save. */
export async function signUpAsMember(page: Page) {
  await page.getByLabel("No, I'm a member").check();
  await expect(page.getByRole("status")).toContainText("Saved.");
}

/** Opens every closed section of the menu on screen, like a member tapping each row (they all start closed). */
export async function openAllMenuSections(page: Page) {
  await page.locator(".menu-section-toggle").first().waitFor();
  const closed = page.locator('.menu-section-toggle[aria-expanded="false"]');
  while ((await closed.count()) > 0) {
    await closed.first().click();
  }
}
