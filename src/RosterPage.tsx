import { useEffect, useState, type FormEvent } from "react";
import type { AccountService } from "./accounts";
import { useRoster } from "./RosterContext";
import { formatName, ROSTER_RAT_NAMES, SAMPLE_ROSTER, type Caddie, type Rat } from "./roster";

interface RosterPageProps {
  accounts: AccountService;
  /**
   * The caddie master can rename and remove caddies and Rats. Everyone else only looks. New caddies and Rats join by
   * signing up and being approved, never by being typed in, so every caddie on the roster can have an account.
   */
  canEdit: boolean;
}

const MAX_NAME_LENGTH = 80;

/** Runs a roster change and reports how it went. */
function useRosterChange() {
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function run(change: () => Promise<void>, doneMessage: string): Promise<boolean> {
    setSaving(true);
    setStatus(null);
    try {
      await change();
      setStatus(doneMessage);
      return true;
    } catch {
      setStatus("Couldn't save. Check your internet connection and try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { status, setStatus, saving, run };
}

function Status({ status }: { status: string | null }) {
  return status ? (
    <p className="hint" role="status">
      {status}
    </p>
  ) : null;
}

export function RosterPage({ accounts, canEdit }: RosterPageProps) {
  const roster = useRoster();
  const [rats, setRats] = useState<Rat[] | null>(null);
  const [ratsError, setRatsError] = useState<string | null>(null);

  useEffect(() => accounts.subscribeToRats(setRats, setRatsError), [accounts]);

  // Until the club's real roster arrives, the caddie master starts from the sample.
  const hasUpperClasses = roster.allCaddies.some((caddie) => !caddie.number.startsWith("B-"));

  return (
    <section className="card">
      <h2>Caddie roster</h2>
      <p className="hint">
        Honor caddies first, then A, then B, each in number order. Rats (college caddies) are last.
      </p>

      {canEdit && !hasUpperClasses && rats !== null && <LoadSampleRoster accounts={accounts} rats={rats} />}

      {roster.byClass().map(({ title, caddies }) => (
        <section key={title} className="roster-group">
          <h3>
            {title} <span className="hint">({caddies.length})</span>
          </h3>
          <table className="roster">
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Name</th>
              </tr>
            </thead>
            <tbody>
              {caddies.map((caddie) =>
                canEdit ? (
                  <EditableCaddieRow key={caddie.number} caddie={caddie} accounts={accounts} />
                ) : (
                  <tr key={caddie.number}>
                    <td className="caddie-number">{caddie.number}</td>
                    <td>{caddie.name}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </section>
      ))}

      <section className="roster-group" aria-labelledby="rats-heading">
        <h3 id="rats-heading">
          Rats <span className="hint">({rats?.length ?? 0})</span>
        </h3>
        <p className="hint">College caddies. No number and no ratings. The caddie master sends them out.</p>
        {ratsError ? (
          <p className="load-error" role="alert">
            {ratsError}
          </p>
        ) : rats === null ? (
          <p role="status">Loading Rats…</p>
        ) : rats.length === 0 ? (
          <p className="empty">No Rats yet.</p>
        ) : (
          <ul className="rat-list">
            {[...rats]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((rat) =>
                canEdit ? <EditableRat key={rat.id} rat={rat} accounts={accounts} /> : <li key={rat.id}>{rat.name}</li>,
              )}
          </ul>
        )}
      </section>
    </section>
  );
}

/** One-time setup: copies the sample roster into the database, skipping numbers and Rats already there. */
function LoadSampleRoster({ accounts, rats }: { accounts: AccountService; rats: Rat[] }) {
  const roster = useRoster();
  const { status, saving, run } = useRosterChange();
  const takenNumbers = new Set(roster.allCaddies.map((caddie) => caddie.number));
  const newCaddies = SAMPLE_ROSTER.filter((caddie) => !takenNumbers.has(caddie.number));
  const ratNames = new Set(rats.map((rat) => rat.name));
  const newRatNames = ROSTER_RAT_NAMES.filter((name) => !ratNames.has(name));

  return (
    <div className="roster-setup">
      <p>
        The roster is nearly empty. Load the sample roster ({newCaddies.length} caddies and {newRatNames.length} Rats)
        to start, until the club's real roster is ready.
      </p>
      <button
        type="button"
        className="save-account"
        disabled={saving}
        onClick={() => run(() => accounts.loadRoster(newCaddies, newRatNames), "Sample roster loaded.")}
      >
        {saving ? "Loading…" : "Load the sample roster"}
      </button>
      <Status status={status} />
    </div>
  );
}

/** A roster row with Rename and Remove. Removing keeps the number from being reused this season. */
function EditableCaddieRow({ caddie, accounts }: { caddie: Caddie; accounts: AccountService }) {
  const [mode, setMode] = useState<"view" | "rename" | "remove">("view");
  const [newName, setNewName] = useState(caddie.name);
  const { status, setStatus, saving, run } = useRosterChange();

  async function rename(event: FormEvent) {
    event.preventDefault();
    const formatted = formatName(newName);
    if (!formatted) {
      setStatus("The name can't be empty.");
      return;
    }
    if (await run(() => accounts.renameCaddie(caddie.number, formatted), "Renamed.")) {
      setMode("view");
    }
  }

  return (
    <tr>
      <td className="caddie-number">{caddie.number}</td>
      <td>
        {mode === "rename" ? (
          <form className="roster-inline" onSubmit={rename} noValidate>
            <label htmlFor={`rename-${caddie.number}`} className="visually-hidden">
              New name for {caddie.number}
            </label>
            <input
              id={`rename-${caddie.number}`}
              value={newName}
              maxLength={MAX_NAME_LENGTH}
              onChange={(event) => setNewName(event.target.value)}
              autoCapitalize="words"
            />
            <button type="submit" className="save-account" disabled={saving}>
              Save name
            </button>
            <button type="button" className="link-button" onClick={() => setMode("view")}>
              Cancel
            </button>
          </form>
        ) : (
          <span className="roster-name">{caddie.name}</span>
        )}
        {mode === "remove" && (
          <div className="roster-inline">
            <span>
              Remove {caddie.name}? No one else gets {caddie.number} this season, and their ratings stop counting.
            </span>
            <button
              type="button"
              className="decline-account"
              disabled={saving}
              onClick={() => run(() => accounts.removeCaddie(caddie.number), "Removed.")}
            >
              Remove {caddie.number}
            </button>
            <button type="button" className="link-button" onClick={() => setMode("view")}>
              Cancel
            </button>
          </div>
        )}
        {mode === "view" && (
          <span className="roster-actions">
            <button type="button" className="link-button" onClick={() => setMode("rename")}>
              <span className="visually-hidden">Rename {caddie.name}</span>
              <span aria-hidden="true">Rename</span>
            </button>
            <button type="button" className="link-button danger" onClick={() => setMode("remove")}>
              <span className="visually-hidden">Remove {caddie.name}</span>
              <span aria-hidden="true">Remove</span>
            </button>
          </span>
        )}
        <Status status={status} />
      </td>
    </tr>
  );
}

function EditableRat({ rat, accounts }: { rat: Rat; accounts: AccountService }) {
  const { status, saving, run } = useRosterChange();
  return (
    <li>
      <span className="roster-name">{rat.name}</span>
      <button
        type="button"
        className="link-button danger"
        disabled={saving}
        onClick={() => run(() => accounts.removeRat(rat.id), "Removed.")}
      >
        <span className="visually-hidden">Remove {rat.name}</span>
        <span aria-hidden="true">Remove</span>
      </button>
      <Status status={status} />
    </li>
  );
}
