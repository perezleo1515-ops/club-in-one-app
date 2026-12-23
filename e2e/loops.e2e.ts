// Loop assignment in a real browser, against the real database rules: the caddie master checks a caddie in, adds a
// walk-up group, sends the suggested caddie out, and the caddie's phone shows it (Leo's finish line, 2026-11-30).
import { expect, test } from "@playwright/test";
import { closeAllWindows, makeCaddieMaster, resetLocalServices, setRecord, signIn } from "./helpers";

const master = { name: "Morgan Master", email: "master@example.com" };
const caddie = { name: "Ella Hilton", email: "ella@example.com" };

test.afterEach(closeAllWindows);
test.beforeEach(async () => {
  await resetLocalServices();
  await setRecord("caddies/B-38", { name: "Ella Hilton" });
});

test("the caddie master sends a caddie out, and the caddie's phone shows it", async ({ browser }) => {
  const masterPage = await signIn(browser, master);
  await makeCaddieMaster(master.email);
  const caddiePage = await signIn(browser, caddie);
  await caddiePage.getByLabel("Yes, I caddie").check();
  await caddiePage.getByLabel(/What grade are you in/).selectOption("Junior in high school");
  await caddiePage.getByLabel("Yes, I'm returning").check();
  await caddiePage.getByLabel("What was your caddie number last summer?").fill("B-38");
  await caddiePage.getByRole("button", { name: "Save" }).click();
  // Wait for her answers to save, or she'd be approved before saying she's a caddie.
  await expect(caddiePage.getByRole("status")).toContainText("last summer B-38");
  await masterPage.getByRole("navigation").getByRole("button", { name: "Accounts" }).click();
  await masterPage.getByRole("button", { name: "Approve Ella Hilton" }).click();

  // Roll call, then a walk-up group for 10:30.
  await masterPage.getByRole("navigation").getByRole("button", { name: "Today" }).click();
  await masterPage.getByLabel("Check in a caddie").fill("B-38");
  await masterPage.getByRole("button", { name: "Check in Ella Hilton" }).click();
  await expect(masterPage.getByRole("region", { name: "Up next" }).getByText("Next up")).toBeVisible();
  await caddiePage.getByRole("navigation").getByRole("button", { name: "Today" }).click();
  await expect(caddiePage.getByText("You're checked in: number 1 in line.")).toBeVisible();

  await masterPage.getByLabel("Whose group?").fill("Pat Golfer");
  await masterPage.getByLabel("About what time?").fill("10:30");
  await masterPage.getByRole("button", { name: "Add group" }).click();
  await masterPage.getByRole("button", { name: "Send Ella Hilton out with Pat Golfer at 10:30 AM" }).click();

  // Ella's phone tells her, without a reload.
  await expect(caddiePage.getByText("You're out with Pat Golfer, around 10:30 AM.").first()).toBeVisible();
  await expect(caddiePage.getByRole("button", { name: /^Notifications, / })).toHaveAccessibleName(
    "Notifications, 1 new",
  );

  // Back from the loop: she's in line again.
  await masterPage.getByRole("button", { name: "Ella Hilton is back" }).click();
  await expect(caddiePage.getByText("You're checked in: number 1 in line.")).toBeVisible();
});
