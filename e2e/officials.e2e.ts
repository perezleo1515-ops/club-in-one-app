// Today's official: the caddie master makes an account the golf pro, the pro sets the official, and a member's open
// app shows it without a reload; the same for the pro's hole descriptions. Runs against the real database rules
// (Leo's finish line, 2026-11-23).
import { expect, test } from "@playwright/test";
import {
  closeAllWindows,
  giveRole,
  makeCaddieMaster,
  openMemberSection,
  resetLocalServices,
  signIn,
  signUpAsMember,
} from "./helpers";

const master = { name: "Morgan Master", email: "master@example.com" };
const pro = { name: "Pat Pro", email: "pro@example.com" };
const member = { name: "Mia Member", email: "mia@example.com" };

test.afterEach(closeAllWindows);

test.beforeEach(resetLocalServices);

test("only the pro sets today's official, and everyone sees it live", async ({ browser }) => {
  const masterPage = await signIn(browser, master);
  await makeCaddieMaster(master.email);
  const proPage = await signIn(browser, pro);
  await signUpAsMember(proPage);
  const memberPage = await signIn(browser, member);
  await signUpAsMember(memberPage);

  // The caddie master approves both, then makes one the golf pro.
  await giveRole(pro.email, "pro");
  await giveRole(member.email, "member");

  // The caddie master can't set the official; neither can a member.
  await expect(masterPage.getByRole("heading", { name: "Set the official" })).toHaveCount(0);
  await expect(memberPage.getByText("Today's official: not set yet")).toBeVisible();
  await openMemberSection(memberPage, "Course");
  await expect(memberPage.getByRole("heading", { name: "Set the official" })).toHaveCount(0);

  await expect(proPage.getByRole("heading", { name: "Set the official" })).toBeVisible();
  await proPage.getByLabel("First nine").selectOption("Blue");
  await proPage.getByLabel("Second nine").selectOption("White");
  await proPage.getByRole("button", { name: "Save official" }).click();
  await expect(proPage.getByRole("status")).toContainText("Everyone's app shows it now.");

  // The member's open app changes without a reload, and the Course tab moves to the first nine.
  await expect(memberPage.getByRole("banner").getByText("Today's official: Blue → White")).toBeVisible();
  await expect(memberPage.getByRole("heading", { name: "Blue · Hole 1" })).toBeVisible();

  // The pro writes how to play the hole, and the member's open app shows it too (added 2026-11-30).
  await proPage.getByRole("button", { name: "Write a description for Blue hole 1" }).click();
  await proPage.getByLabel("How to play Blue hole 1").fill("Favor the right side of the fairway.");
  await proPage.getByRole("button", { name: "Save description" }).click();
  await expect(proPage.getByRole("status").filter({ hasText: "Members see it now." })).toBeVisible();
  await expect(memberPage.getByText("Favor the right side of the fairway.")).toBeVisible();
  await expect(memberPage.getByRole("button", { name: /description/ })).toHaveCount(0);
});
