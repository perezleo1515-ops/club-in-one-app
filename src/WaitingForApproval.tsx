import { useState } from "react";
import type { Account, AccountService, SignUpAnswer, SignUpChoice } from "./accounts";
import { normalizeCaddieNumber } from "./ratings";
import { GRADE_OPTIONS, gradeFor, graduationYearFor, isRatNow, type GradeLabel } from "./schoolYear";

interface WaitingForApprovalProps {
  account: Account;
  accounts: AccountService;
}

/**
 * Shown until the account is approved. New accounts say who they are (a caddie with their grade, a member, or someone
 * who works at the club), which decides who approves them.
 */
export function WaitingForApproval({ account, accounts }: WaitingForApprovalProps) {
  return (
    <section className="card">
      <h2>Waiting for approval</h2>
      <p>
        Thanks for signing up, {account.name}. Your account needs to be approved before you can use the app: by the
        caddie master for caddies, the membership office for members, or the Club manager for club staff. This page will
        update by itself once you're approved.
      </p>
      <YearInSchool account={account} accounts={accounts} />
    </section>
  );
}

/** Shown when the account was declined or its access removed. They can ask again. */
export function NoAccess({ accounts }: { accounts: AccountService }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askAgain() {
    setAsking(true);
    setError(null);
    try {
      // Once it's saved, the account is waiting again and the waiting screen replaces this one.
      await accounts.requestAccessAgain();
    } catch {
      setError("Couldn't send your request. Check your internet connection and try again.");
      setAsking(false);
    }
  }

  return (
    <section className="card">
      <h2>No access</h2>
      <p>This account wasn't approved, or its access was removed. If you think that's a mistake, you can ask again.</p>
      <button type="button" className="save-account" onClick={askAgain} disabled={asking}>
        {asking ? "Sending…" : "Request access again"}
      </button>
      {error && (
        <p className="load-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function YearInSchool({ account, accounts }: WaitingForApprovalProps) {
  const savedGrade = account.graduationYear !== undefined ? gradeFor(account.graduationYear, new Date()) : null;
  // Who they are decides who approves them: the caddie master, the membership office, or the Club manager.
  const [choice, setChoice] = useState<SignUpChoice | null>(account.signedUpAs ?? null);
  const isCaddie = choice === "caddie";
  const [grade, setGrade] = useState<GradeLabel | "">(savedGrade ?? "");
  const [returning, setReturning] = useState<boolean | null>(account.returningCaddie ?? null);
  const [typedNumber, setTypedNumber] = useState(account.previousNumber ?? "");
  // Rats (college caddies) have no number, so only a returning high school caddie is asked for one.
  const asksForNumber =
    returning === true && grade !== "" && !isRatNow(graduationYearFor(grade, new Date()), new Date());
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveAnswer(answer: SignUpAnswer, savedMessage: string) {
    setSaving(true);
    setStatus(null);
    try {
      await accounts.saveSignUpAnswer(answer);
      setStatus(savedMessage);
    } catch {
      setStatus("Couldn't save. Check your internet connection and try again.");
    }
    setSaving(false);
  }

  function saveCaddieAnswers() {
    if (!grade || returning === null) {
      setStatus(!grade ? "Pick your grade first." : "Say whether you're new this year or returning.");
      return;
    }
    const previousNumber = asksForNumber ? normalizeCaddieNumber(typedNumber) : null;
    if (asksForNumber && !previousNumber) {
      setStatus("Type your caddie number from last summer, like A-60.");
      return;
    }
    saveAnswer(
      {
        signedUpAs: "caddie",
        graduationYear: graduationYearFor(grade, new Date()),
        returningCaddie: returning,
        ...(previousNumber && { previousNumber }),
      },
      `Saved: ${grade}, ${returning ? "returning" : "new this year"}${previousNumber ? `, last summer ${previousNumber}` : ""}. ` +
        "The caddie master will see it when approving you.",
    );
  }

  function chooseMember() {
    setChoice("member");
    saveAnswer({ signedUpAs: "member" }, "Saved. Nothing else to fill in. The membership office will approve you.");
  }

  function chooseStaff() {
    setChoice("staff");
    saveAnswer(
      { signedUpAs: "staff" },
      "Saved. Nothing else to fill in. The Club manager will approve you and set what you do.",
    );
  }

  function chooseCaddie() {
    setChoice("caddie");
    setStatus(null);
  }

  return (
    <fieldset className="year-in-school">
      <legend>Are you a caddie?</legend>
      <div className="choice-row">
        <label className="checkbox">
          <input type="radio" name="is-caddie" checked={choice === "caddie"} onChange={chooseCaddie} />
          Yes, I caddie
        </label>
        <label className="checkbox">
          <input type="radio" name="is-caddie" checked={choice === "member"} onChange={chooseMember} />
          No, I'm a member
        </label>
        <label className="checkbox">
          <input type="radio" name="is-caddie" checked={choice === "staff"} onChange={chooseStaff} />
          No, I work at the club
        </label>
      </div>
      {isCaddie && (
        <div className="field">
          <label htmlFor="grade">What grade are you in? (In summer, pick the grade you're going into.)</label>
          <select
            id="grade"
            value={grade}
            onChange={(event) => {
              setGrade(event.target.value as GradeLabel);
              setStatus(null);
            }}
          >
            <option value="">Pick your grade…</option>
            {GRADE_OPTIONS.map((option) => (
              <option key={option.label} value={option.label}>
                {option.label}
              </option>
            ))}
          </select>
          <fieldset className="new-or-returning">
            <legend>Have you caddied here before?</legend>
            <div className="choice-row">
              <label className="checkbox">
                <input
                  type="radio"
                  name="returning"
                  checked={returning === false}
                  onChange={() => {
                    setReturning(false);
                    setStatus(null);
                  }}
                />
                No, I'm new this year
              </label>
              <label className="checkbox">
                <input
                  type="radio"
                  name="returning"
                  checked={returning === true}
                  onChange={() => {
                    setReturning(true);
                    setStatus(null);
                  }}
                />
                Yes, I'm returning
              </label>
            </div>
          </fieldset>
          {asksForNumber && (
            <>
              <label htmlFor="previous-number">What was your caddie number last summer?</label>
              <input
                id="previous-number"
                value={typedNumber}
                onChange={(event) => {
                  setTypedNumber(event.target.value);
                  setStatus(null);
                }}
                placeholder="Like A-60"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </>
          )}
          <button type="button" className="save-account" onClick={saveCaddieAnswers} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      )}
      {status && (
        <p className="hint" role="status">
          {status}
        </p>
      )}
    </fieldset>
  );
}
