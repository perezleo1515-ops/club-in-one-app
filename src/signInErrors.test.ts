import { describe, expect, it } from "vitest";
import { signInErrorMessage } from "./firebaseAccountService";

describe("sign-in error messages", () => {
  it("says sign-in isn't set up, instead of blaming the internet, when Firebase sign-in is off", () => {
    // Leo saw "check your internet connection" on 2026-11-16 when Google sign-in wasn't turned on yet.
    expect(signInErrorMessage("auth/configuration-not-found")).toContain("isn't turned on");
    expect(signInErrorMessage("auth/configuration-not-found")).not.toContain("internet");
  });

  it("says nothing when the person closes the sign-in window", () => {
    expect(signInErrorMessage("auth/popup-closed-by-user")).toBeNull();
  });

  it("shows unfamiliar error codes so they can be looked up", () => {
    expect(signInErrorMessage("auth/something-new")).toContain("auth/something-new");
  });
});
