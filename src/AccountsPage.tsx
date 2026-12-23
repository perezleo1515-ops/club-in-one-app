import { useEffect, useState } from "react";
import {
  DUTIES,
  DUTY_LABELS,
  dutiesOf,
  officeFor,
  ROLE_LABELS,
  type Account,
  type AccountChanges,
  type AccountService,
  type Duty,
  type Office,
  type Role,
} from "./accounts";
import { CaddieLookup } from "./CaddieLookup";
import { useRoster } from "./RosterContext";
import { gradeFor, isRatNow } from "./schoolYear";

interface AccountsPageProps {
  accounts: AccountService;
  currentUid: string; // the signed-in account, which they can't change here
  /** Whose accounts these are: caddies (the caddie master), members (the membership office), or staff (the manager). */
  office: Office;
}

// Roles each office can give under "Change role", for the rare cases sign-up doesn't cover. Members are only ever
// members, so the membership office approves, declines, or removes access.
const ASSIGNABLE_ROLES: Record<Office, Role[]> = {
  caddies: ["caddie", "rat", "shack"],
  members: [],
  staff: ["staff", "pro", "master", "manager", "shack"],
};

const OFFICE_INTROS: Record<Office, string> = {
  caddies:
    "Caddies and Rats wait here until you approve them. Each one shows what they said when signing up. College " +
    "caddies are Rats: they get no number and no ratings.",
  members: "New members wait here until you approve them.",
  staff:
    "Club staff, golf pros, and caddie masters wait here until you approve them. Club staff can have several " +
    "duties: tick each one they do.",
};

/** One office approves or declines its new accounts, and can remove access later. */
export function AccountsPage({ accounts, currentUid, office }: AccountsPageProps) {
  const [allAccounts, setAllAccounts] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => accounts.subscribeToAllAccounts(setAllAccounts, setLoadError), [accounts]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (allAccounts === null) {
    return (
      <p className="card" role="status">
        Loading accounts…
      </p>
    );
  }

  const byName = (a: Account, b: Account) => a.name.localeCompare(b.name);
  // Each caddie number belongs to at most one account, across every account.
  const numberOwners: NumberOwners = new Map(
    allAccounts
      .filter((account) => account.role === "caddie" && account.caddieNumber)
      .map((account) => [account.caddieNumber!, account]),
  );
  const mine = allAccounts.filter((account) => officeFor(account) === office);
  const waiting = mine.filter((account) => account.role === "pending").sort(byName);
  const declined = mine.filter((account) => account.role === "declined").sort(byName);
  const approved = mine.filter((account) => account.role !== "pending" && account.role !== "declined").sort(byName);

  return (
    <section className="card">
      <h2>{office === "caddies" ? "Accounts" : office === "members" ? "Members" : "Staff"}</h2>
      <p className="hint">{OFFICE_INTROS[office]}</p>

      <section className="roster-group" aria-labelledby="waiting-heading">
        <h3 id="waiting-heading">
          Waiting for approval <span className="hint">({waiting.length})</span>
        </h3>
        {waiting.length === 0 ? (
          <p className="empty">Nobody is waiting.</p>
        ) : (
          <ul className="accounts-list">
            {waiting.map((account) => (
              <DecisionRow
                key={account.uid}
                account={account}
                accounts={accounts}
                numberOwners={numberOwners}
                office={office}
                canDecline
              />
            ))}
          </ul>
        )}
      </section>

      <section className="roster-group" aria-labelledby="approved-heading">
        <h3 id="approved-heading">
          Approved <span className="hint">({approved.length})</span>
        </h3>
        <ul className="accounts-list">
          {approved.map((account) =>
            account.uid === currentUid ? (
              <li key={account.uid}>
                <AccountName account={account} />
                <span className="hint">{describeRole(account)} (you)</span>
              </li>
            ) : (
              <ApprovedRow
                key={account.uid}
                account={account}
                accounts={accounts}
                numberOwners={numberOwners}
                office={office}
              />
            ),
          )}
        </ul>
      </section>

      {declined.length > 0 && (
        <section className="roster-group" aria-labelledby="declined-heading">
          <h3 id="declined-heading">
            Declined <span className="hint">({declined.length})</span>
          </h3>
          <ul className="accounts-list">
            {declined.map((account) => (
              <DecisionRow
                key={account.uid}
                account={account}
                accounts={accounts}
                numberOwners={numberOwners}
                office={office}
                canDecline={false}
              />
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

/** True if they said they caddie. Accounts from before the member-or-caddie question only saved a grade. */
function signedUpAsCaddie(account: Account): boolean {
  return account.signedUpAs === "caddie" || (account.signedUpAs === undefined && account.graduationYear !== undefined);
}

/** What someone said at sign-up, in words: "member", or their grade (with a Rat badge for college caddies). */
function SignUpDescription({ account }: { account: Account }) {
  const now = new Date();
  if (account.signedUpAs === "member") {
    return <span className="hint school-year">Signed up as a member</span>;
  }
  if (account.signedUpAs === "staff") {
    return <span className="hint school-year">Signed up as club staff</span>;
  }
  if (signedUpAsCaddie(account) && account.graduationYear !== undefined) {
    return (
      <span className="hint school-year">
        Caddie · {gradeFor(account.graduationYear, now)}
        {account.returningCaddie === false && " · New caddie"}
        {account.returningCaddie === true && " · Returning caddie"}
        {account.returningCaddie === true && account.previousNumber && ` · Says they were ${account.previousNumber}`}
        {isRatNow(account.graduationYear, now) && <span className="rat-badge">Rat (college)</span>}
      </span>
    );
  }
  return <span className="hint school-year">Hasn't said whether they caddie yet</span>;
}

function AccountName({ account }: { account: Account }) {
  return (
    <span className="account-name">
      <strong>{account.name}</strong>
      <span className="hint">{account.email}</span>
      <SignUpDescription account={account} />
    </span>
  );
}

/** "Club staff: Halfway House, Pro Shop", or the role's name. */
function describeRole(account: Account): string {
  const duties = dutiesOf(account);
  return account.role === "staff"
    ? `${ROLE_LABELS.staff}: ${duties.length > 0 ? duties.map((duty) => DUTY_LABELS[duty]).join(", ") : "no duties yet"}`
    : ROLE_LABELS[account.role];
}

/** The role an approval gives, from what they said at sign-up. Anyone who didn't say counts as a member. */
function roleFromSignUp(account: Account): Role {
  if (account.signedUpAs === "staff") {
    return "staff";
  }
  if (!signedUpAsCaddie(account)) {
    return "member";
  }
  return isRatNow(account.graduationYear, new Date()) ? "rat" : "caddie";
}

/** Saves a change to one account and reports how it went. Shared by every row's buttons. */
function useAccountSaver(accounts: AccountService, uid: string) {
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Pass `numberOwners` when linking a caddie number, so a number that belongs to another account is refused. */
  async function save(changes: AccountChanges, doneMessage: string, numberOwners?: NumberOwners): Promise<boolean> {
    if (changes.role === "caddie" && !changes.caddieNumber) {
      setStatus("Pick which caddie this account belongs to first.");
      return false;
    }
    const taken =
      numberOwners && changes.role === "caddie" && changes.caddieNumber
        ? numberTakenMessage(uid, changes.caddieNumber, numberOwners)
        : null;
    if (taken) {
      setStatus(taken);
      return false;
    }
    setSaving(true);
    setStatus(null);
    try {
      await accounts.updateAccount(uid, changes);
      setStatus(doneMessage);
      return true;
    } catch {
      setStatus("Couldn't save. Check your internet connection and try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { status, saving, save };
}

interface CaddieSearchProps {
  id: string;
  name: string;
  initialNumber: string; // filled in to start with: their number, or the one they gave at sign-up
  onChange: (caddieNumber: string) => void; // "" until the typed text names one caddie
}

/** Find a returning caddie on the roster by typing their name or number, then tapping them. */
function CaddieSearch({ id, name, initialNumber, onChange }: CaddieSearchProps) {
  const roster = useRoster();
  const [typedText, setTypedText] = useState(initialNumber);

  function type(text: string) {
    setTypedText(text);
    onChange(roster.find(text)?.number ?? "");
  }

  return (
    <div className="field caddie-search">
      <label htmlFor={id}>Which caddie is {name}?</label>
      <input
        id={id}
        value={typedText}
        onChange={(event) => type(event.target.value)}
        placeholder="Type their name or number"
        autoComplete="off"
      />
      <CaddieLookup typedText={typedText} favorites={[]} onPick={(caddie) => type(caddie.number)} />
    </div>
  );
}

function StatusLine({ status }: { status: string | null }) {
  if (!status) {
    return null;
  }
  return (
    <span className="hint" role="status">
      {status}
    </span>
  );
}

/** Caddie number -> the approved account linked to it. */
type NumberOwners = Map<string, Account>;

interface RowProps {
  account: Account;
  accounts: AccountService;
  numberOwners: NumberOwners;
  office: Office;
}

/**
 * The Club manager picks a staff account's role, and for Club staff, ticks each duty they do (Leo, 2026-12-06: a
 * club staff member can do several, like the halfway house, the clubhouse, and the pro shop).
 */
function StaffRolePicker({
  account,
  role,
  duties,
  onRole,
  onDuties,
}: {
  account: Account;
  role: Role;
  duties: Duty[];
  onRole: (role: Role) => void;
  onDuties: (duties: Duty[]) => void;
}) {
  const roleId = `staff-role-${account.uid}`;
  return (
    <div className="account-controls staff-role">
      <label htmlFor={roleId}>Role for {account.name}</label>
      <select id={roleId} value={role} onChange={(event) => onRole(event.target.value as Role)}>
        {ASSIGNABLE_ROLES.staff.map((option) => (
          <option key={option} value={option}>
            {ROLE_LABELS[option]}
          </option>
        ))}
      </select>
      {role === "staff" && (
        <fieldset className="duty-choices">
          <legend>What does {account.name} do?</legend>
          {DUTIES.map((duty) => (
            <label key={duty} className="checkbox">
              <input
                type="checkbox"
                checked={duties.includes(duty)}
                onChange={() =>
                  onDuties(duties.includes(duty) ? duties.filter((other) => other !== duty) : [...duties, duty])
                }
              />
              {DUTY_LABELS[duty]}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

/** A Club staff account needs at least one duty. */
function staffProblem(role: Role, duties: Duty[]): string | null {
  return role === "staff" && duties.length === 0 ? "Tick at least one thing they do." : null;
}

/** Why `caddieNumber` can't go to the account `uid`, or null if it can: another account already has it. */
function numberTakenMessage(uid: string, caddieNumber: string, numberOwners: NumberOwners): string | null {
  const owner = numberOwners.get(caddieNumber);
  return owner && owner.uid !== uid
    ? `${caddieNumber} already belongs to ${owner.name}'s account. Pick a different caddie.`
    : null;
}

/**
 * Checks the picked number against what the caddie said at sign-up and against the roster, so a caddie who typed a
 * friend's number stands out. The caddie master can still approve after a warning (a nickname, or a typo).
 */
function NumberCheck({
  account,
  caddieNumber,
  numberOwners,
}: { account: Account; caddieNumber: string } & Pick<RowProps, "numberOwners">) {
  const roster = useRoster();
  const taken = caddieNumber ? numberTakenMessage(account.uid, caddieNumber, numberOwners) : null;
  if (taken) {
    return (
      <span className="number-check warning" role="alert">
        ⚠ {taken}
      </span>
    );
  }
  const said = account.previousNumber;
  if (said && !roster.find(said)) {
    return (
      <span className="number-check warning">⚠ They said {said}, but it isn't on the roster. Find them by name.</span>
    );
  }
  if (!caddieNumber) {
    return null;
  }
  const caddie = roster.find(caddieNumber);
  // Their own name (or a nickname for it) finds the same caddie.
  const nameMatches = roster.find(account.name)?.number === caddieNumber;
  return (
    <>
      {said && said !== caddieNumber && (
        <span className="number-check">
          They said {said}; you picked {caddieNumber}.
        </span>
      )}
      {caddie &&
        (nameMatches ? (
          <span className="number-check match">
            ✓ {caddieNumber} is {caddie.name}, matching their name.
          </span>
        ) : (
          <span className="number-check warning">
            ⚠ The roster has {caddieNumber} as {caddie.name}, not {account.name}. Check with them before approving.
          </span>
        ))}
    </>
  );
}

/**
 * A waiting (or declined) account. Approve gives the role they signed up for. A new caddie joins the end of the B
 * list; a returning caddie is found on the roster first. (Anyone who didn't say counts as returning, so a number is
 * never handed out by mistake.)
 */
function DecisionRow({ account, accounts, numberOwners, office, canDecline }: RowProps & { canDecline: boolean }) {
  const roster = useRoster();
  const [staffRole, setStaffRole] = useState<Role>("staff");
  const [duties, setDuties] = useState<Duty[]>(dutiesOf(account));
  const role = office === "staff" ? staffRole : roleFromSignUp(account);
  const isNewCaddie = role === "caddie" && account.returningCaddie === false;
  // Starts with the number they gave at sign-up, if it's on the roster.
  const [returningNumber, setReturningNumber] = useState(roster.find(account.previousNumber ?? "")?.number ?? "");
  const { status, saving, save } = useAccountSaver(accounts, account.uid);
  const [staffStatus, setStaffStatus] = useState<string | null>(null);
  const newNumber = roster.nextNewCaddieNumber();
  // Approving gives the role they signed up for, so it waits until they've said whether they caddie (otherwise a
  // caddie approved too quickly would become a member).
  const hasAnswered = account.signedUpAs !== undefined || account.graduationYear !== undefined;

  function approve() {
    if (office === "staff") {
      const problem = staffProblem(role, duties);
      if (problem) {
        setStaffStatus(problem);
        return;
      }
      setStaffStatus(null);
      save({ role, duties: role === "staff" ? duties : undefined }, "Approved.");
    } else if (isNewCaddie) {
      save(
        {
          role,
          caddieNumber: newNumber,
          newCaddie: { name: account.name, graduationYear: account.graduationYear },
        },
        `Approved as ${newNumber}.`,
      );
    } else {
      save({ role, caddieNumber: role === "caddie" ? returningNumber : undefined }, "Approved.", numberOwners);
    }
  }

  return (
    <li>
      <AccountName account={account} />
      {isNewCaddie && <span className="hint">Approving makes them {newNumber}, at the end of the B list.</span>}
      {role === "caddie" && !isNewCaddie && (
        <>
          <CaddieSearch
            id={`caddie-${account.uid}`}
            name={account.name}
            initialNumber={account.previousNumber ?? ""}
            onChange={setReturningNumber}
          />
          <NumberCheck account={account} caddieNumber={returningNumber} numberOwners={numberOwners} />
        </>
      )}
      {office === "staff" && (
        <StaffRolePicker account={account} role={role} duties={duties} onRole={setStaffRole} onDuties={setDuties} />
      )}
      {!hasAnswered && (
        <span className="hint">Waiting for them to say whether they caddie. You can approve once they do.</span>
      )}
      <div className="account-controls">
        <button type="button" className="save-account" onClick={approve} disabled={saving || !hasAnswered}>
          Approve {account.name}
        </button>
        {canDecline && (
          <button
            type="button"
            className="decline-account"
            onClick={() => save({ role: "declined" }, "Declined.")}
            disabled={saving}
          >
            Decline {account.name}
          </button>
        )}
        <StatusLine status={staffStatus ?? status} />
      </div>
    </li>
  );
}

/** An approved account: its role in words, Remove access, and a tucked-away Change role for rare cases. */
function ApprovedRow({ account, accounts, numberOwners, office }: RowProps) {
  const [changingRole, setChangingRole] = useState(false);
  // An older one-job staff role (like Halfway house staff) shows as Club staff with that one duty.
  const [role, setRole] = useState<Role>(dutiesOf(account).length > 0 ? "staff" : account.role);
  const [duties, setDuties] = useState<Duty[]>(dutiesOf(account));
  const [problem, setProblem] = useState<string | null>(null);
  const [caddieNumber, setCaddieNumber] = useState(account.caddieNumber ?? "");
  const { status, saving, save } = useAccountSaver(accounts, account.uid);
  const roster = useRoster();
  const linkedCaddie = account.caddieNumber ? roster.find(account.caddieNumber) : undefined;

  async function saveRole() {
    const staffIssue = staffProblem(role, duties);
    setProblem(staffIssue);
    if (staffIssue) {
      return;
    }
    const saved = await save(
      {
        role,
        caddieNumber: role === "caddie" ? caddieNumber : undefined,
        duties: role === "staff" ? duties : undefined,
      },
      "Saved.",
      numberOwners,
    );
    if (saved) {
      setChangingRole(false);
    }
  }

  const roleId = `role-${account.uid}`;
  return (
    <li>
      <AccountName account={account} />
      <span className="hint">
        Now: {describeRole(account)}
        {linkedCaddie && ` (${linkedCaddie.number} ${linkedCaddie.name})`}
      </span>
      <div className="account-controls">
        <button
          type="button"
          className="decline-account"
          onClick={() => save({ role: "declined" }, "Access removed.")}
          disabled={saving}
        >
          Remove access for {account.name}
        </button>
        {!changingRole && ASSIGNABLE_ROLES[office].length > 0 && (
          <button type="button" className="link-button" onClick={() => setChangingRole(true)}>
            {office === "staff" ? "Change role or duties" : "Change role"}
          </button>
        )}
        <StatusLine status={problem ?? status} />
      </div>
      {changingRole && office === "staff" && (
        <div className="account-controls">
          <StaffRolePicker account={account} role={role} duties={duties} onRole={setRole} onDuties={setDuties} />
          <button type="button" className="save-account" onClick={saveRole} disabled={saving}>
            Save role for {account.name}
          </button>
          <button type="button" className="link-button" onClick={() => setChangingRole(false)}>
            Cancel
          </button>
        </div>
      )}
      {changingRole && office === "caddies" && (
        <div className="account-controls">
          <label htmlFor={roleId}>Role for {account.name}</label>
          <select id={roleId} value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ASSIGNABLE_ROLES.caddies.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </select>
          {role === "caddie" && (
            <CaddieSearch
              id={`caddie-${account.uid}`}
              name={account.name}
              initialNumber={account.caddieNumber ?? ""}
              onChange={setCaddieNumber}
            />
          )}
          {role === "caddie" && (
            <NumberCheck account={account} caddieNumber={caddieNumber} numberOwners={numberOwners} />
          )}
          <button type="button" className="save-account" onClick={saveRole} disabled={saving}>
            Save role for {account.name}
          </button>
          <button type="button" className="link-button" onClick={() => setChangingRole(false)}>
            Cancel
          </button>
        </div>
      )}
    </li>
  );
}
