import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Account } from "./accounts";
import { CaddieLookup } from "./CaddieLookup";
import { RequestAlertsToggle } from "./NotificationBell";
import {
  addDays,
  dateKey,
  formatRequestDate,
  formatRequestTime,
  isActive,
  isUnseenBy,
  MAX_DAYS_AHEAD,
  needsAnswerFrom,
  parseTypedTime,
  partyFor,
  requestProblems,
  type CaddieRequest,
  type NewCaddieRequest,
  type RequestAnswer,
  type RequestStatus,
} from "./requests";
import { caddieLabel, createRoster, ratKey, type Rat } from "./roster";
import { RosterContext, useRoster } from "./RosterContext";

interface RequestsPageProps {
  account: Account;
  requests: CaddieRequest[] | null; // null while loading
  loadError: string | null;
  favorites: string[];
  rats: Rat[]; // Rats members can request (empty for everyone else)
  now: Date;
  /** Each resolves to an error message, or null if it worked. */
  onAdd: (request: NewCaddieRequest) => Promise<string | null>;
  onAnswer: (request: CaddieRequest, answer: RequestAnswer) => Promise<string | null>;
  onSeen: (request: CaddieRequest) => void;
  /** A tee time the member just booked: the form starts on its day and time. */
  startWith?: { date: string; time: string };
}

const STATUS_LABELS: Record<RequestStatus, string> = {
  waitingForCaddie: "Waiting for the caddie",
  waitingForMaster: "Waiting for the caddie master",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
};

const DECLINED_BY: Record<NonNullable<CaddieRequest["declinedBy"]>, string> = {
  caddie: " by the caddie",
  master: " by the caddie master",
  booked: ": booked by someone else that day",
};

/** Soonest first, then by time. */
function byDateAndTime(a: CaddieRequest, b: CaddieRequest) {
  return a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
}

/** Caddie requests: members ask, the caddie answers first, then the caddie master approves. */
export function RequestsPage(props: RequestsPageProps) {
  const { account, requests, loadError, onSeen } = props;
  // Requests that were new when this page opened keep their "New" label while it's open, even once they're seen.
  const [newIds, setNewIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unseen = (requests ?? []).filter((request) => isUnseenBy(account, request));
    if (unseen.length === 0) {
      return;
    }
    setNewIds((current) => new Set([...current, ...unseen.map((request) => request.id)]));
    unseen.forEach(onSeen);
  }, [requests, account, onSeen]);

  if (loadError) {
    return (
      <p className="card load-error" role="alert">
        {loadError}
      </p>
    );
  }
  if (requests === null) {
    return (
      <p className="card" role="status">
        Loading requests…
      </p>
    );
  }
  return account.role === "member" ? (
    <MemberRequests {...props} requests={requests} newIds={newIds} />
  ) : (
    <AnswerRequests {...props} requests={requests} newIds={newIds} />
  );
}

type LoadedProps = RequestsPageProps & { requests: CaddieRequest[]; newIds: Set<string> };

function MemberRequests({ account, requests, favorites, rats, now, onAdd, onAnswer, newIds, startWith }: LoadedProps) {
  const roster = useRoster();
  // Only caddies and Rats with an approved account can be requested, since they answer first. Rats have no number,
  // so each is listed under "rat:" and their id.
  const everyone = useMemo(
    () => createRoster([...roster.caddies, ...rats.map((rat) => ({ ...rat, number: ratKey(rat.id) }))]),
    [roster, rats],
  );
  const requestable = useMemo(() => createRoster(everyone.caddies.filter((caddie) => caddie.hasAccount)), [everyone]);
  const [caddieInput, setCaddieInput] = useState("");
  const [date, setDate] = useState(startWith?.date ?? "");
  const [typedTime, setTypedTime] = useState(startWith ? formatRequestTime(startWith.time) : "");
  const time = parseTypedTime(typedTime) ?? "";
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [sending, setSending] = useState(false);

  function edited<T>(setValue: (value: T) => void) {
    return (value: T) => {
      setErrors([]);
      setConfirmation("");
      setValue(value);
    };
  }

  // Someone on the roster whose account was removed (or a sample caddie while testing), typed in full: say so,
  // rather than "no match".
  const inactive = requestable.find(caddieInput) ? undefined : everyone.find(caddieInput);
  const inactiveMessage = inactive && `${inactive.name} doesn't have an active account, so they can't be requested.`;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending) {
      return;
    }
    // The last "Sent!" is about the previous request, not this one.
    setConfirmation("");
    const caddie = requestable.find(caddieInput);
    const problems = [
      ...(caddie
        ? []
        : [
            inactiveMessage ??
              (caddieInput.trim()
                ? "Tap the caddie you mean in the list under the name box."
                : "Enter the caddie's name or number, like Ella Hilton or B-38."),
          ]),
      ...requestProblems({ caddieKey: caddie?.number ?? null, date, time }, now, requests),
    ];
    setErrors(problems);
    if (!caddie || problems.length > 0) {
      return;
    }
    setSending(true);
    const error = await onAdd({
      memberUid: account.uid,
      memberName: account.name,
      caddieKey: caddie.number,
      caddieName: caddie.name,
      date,
      time,
    });
    setSending(false);
    if (error) {
      setErrors([error]);
      return;
    }
    setConfirmation(
      `Sent! Your request for ${caddie.name} on ${formatRequestDate(date)} around ${formatRequestTime(time)} ` +
        "goes to them first, then the caddie master confirms it.",
    );
    setCaddieInput("");
    setDate("");
    setTypedTime("");
  }

  const upcoming = requests.filter((request) => request.date >= dateKey(now)).sort(byDateAndTime);

  return (
    <>
      <form className="card request-form" onSubmit={handleSubmit} noValidate>
        <h2>Request a caddie</h2>
        {startWith && !confirmation && (
          <p className="confirmation" role="status">
            Your tee time is booked for {formatRequestDate(startWith.date)} at {formatRequestTime(startWith.time)}. Now
            pick your caddie.
          </p>
        )}
        <p className="hint">
          The time is just a suggestion; the club still assigns tee times when you arrive. Your caddie answers first,
          then the caddie master confirms.
        </p>
        <label htmlFor="request-caddie">Caddie</label>
        <input
          id="request-caddie"
          value={caddieInput}
          onChange={(e) => edited(setCaddieInput)(e.target.value)}
          placeholder="Name or number, like B-38"
          autoCapitalize="words"
          autoComplete="off"
        />
        {inactiveMessage ? (
          <span className="caddie-no-match">{inactiveMessage}</span>
        ) : (
          <RosterContext.Provider value={requestable}>
            <CaddieLookup
              typedText={caddieInput}
              favorites={favorites}
              onPick={(caddie) => edited(setCaddieInput)(caddie.name)}
            />
          </RosterContext.Provider>
        )}
        <div className="request-when">
          <div>
            <label htmlFor="request-date">Day</label>
            <input
              id="request-date"
              type="date"
              value={date}
              min={dateKey(now)}
              max={dateKey(addDays(now, MAX_DAYS_AHEAD))}
              onChange={(e) => edited(setDate)(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="request-time">About what time?</label>
            <input
              id="request-time"
              value={typedTime}
              onChange={(e) => edited(setTypedTime)(e.target.value)}
              placeholder="8:45 or 2 pm"
              autoComplete="off"
              aria-describedby="request-time-reading"
            />
            {/* Shows how the typed time was read, so "1:30" meaning 1:30 PM is never a surprise. */}
            <span id="request-time-reading" className="hint time-reading">
              {typedTime.trim() && (time ? `✓ ${formatRequestTime(time)}` : "Not a time yet, like 8:45")}
            </span>
          </div>
        </div>
        {errors.length > 0 && (
          <ul className="errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        {confirmation && (
          <p className="confirmation" role="status">
            {confirmation}
          </p>
        )}
        <button type="submit" className="primary" disabled={sending}>
          {sending ? "Sending…" : "Send request"}
        </button>
      </form>

      <section className="card" aria-labelledby="my-requests-heading">
        <h2 id="my-requests-heading">Your requests</h2>
        <RequestAlertsToggle />
        {upcoming.length === 0 ? (
          <p className="hint">No upcoming requests.</p>
        ) : (
          <ul className="request-list">
            {upcoming.map((request) => (
              <RequestItem key={request.id} request={request} account={account} isNew={newIds.has(request.id)}>
                {isActive(request.status) && (
                  <AnswerButton
                    label="Cancel request"
                    request={request}
                    answer={{ by: "member", cancel: true }}
                    onAnswer={onAnswer}
                  />
                )}
              </RequestItem>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** The caddie's and the caddie master's lists: what needs an answer first, then everything else coming up. */
function AnswerRequests({ account, requests, now, onAnswer, newIds }: LoadedProps) {
  const isMaster = account.role === "master";
  const by = isMaster ? "master" : "caddie";
  const relevant = requests.filter((request) => partyFor(account, request) !== null);
  const needsAnswer = relevant.filter((request) => needsAnswerFrom(account, request, now)).sort(byDateAndTime);
  const upcoming = relevant
    .filter((request) => request.date >= dateKey(now) && !needsAnswerFrom(account, request, now))
    .sort(byDateAndTime);

  return (
    <>
      <section className="card" aria-labelledby="needs-answer-heading">
        <h2 id="needs-answer-heading">{isMaster ? "Needs your approval" : "Requests for you"}</h2>
        {isMaster && (
          <p className="hint">These caddies already said yes. Approve to confirm the request with the member.</p>
        )}
        <RequestAlertsToggle />
        {needsAnswer.length === 0 ? (
          <p className="hint">Nothing waiting on you.</p>
        ) : (
          <ul className="request-list">
            {needsAnswer.map((request) => (
              <RequestItem key={request.id} request={request} account={account} isNew={newIds.has(request.id)}>
                <AnswerButton
                  label={isMaster ? "Approve" : "Accept"}
                  request={request}
                  answer={{ by, accept: true }}
                  onAnswer={onAnswer}
                  primary
                />
                <AnswerButton label="Decline" request={request} answer={{ by, accept: false }} onAnswer={onAnswer} />
              </RequestItem>
            ))}
          </ul>
        )}
      </section>
      <section className="card" aria-labelledby="upcoming-requests-heading">
        <h2 id="upcoming-requests-heading">Coming up</h2>
        {upcoming.length === 0 ? (
          <p className="hint">No other upcoming requests.</p>
        ) : (
          <ul className="request-list">
            {upcoming.map((request) => (
              <RequestItem key={request.id} request={request} account={account} isNew={newIds.has(request.id)} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

interface RequestItemProps {
  request: CaddieRequest;
  account: Account;
  isNew: boolean;
  children?: React.ReactNode;
}

function RequestItem({ request, account, isNew, children }: RequestItemProps) {
  const caddie = `${request.caddieName} (${caddieLabel(request.caddieKey)})`;
  const party = partyFor(account, request);
  const declinedBy = request.declinedBy && request.status === "declined" ? DECLINED_BY[request.declinedBy] : "";
  return (
    <li className={`request-item status-${request.status}`}>
      <div className="request-summary">
        <strong>
          {formatRequestDate(request.date)} · around {formatRequestTime(request.time)}
        </strong>
        {isNew && <span className="new-badge">New</span>}
        <span>
          {party === "member"
            ? caddie
            : party === "caddie"
              ? `From ${request.memberName}`
              : `${request.memberName} → ${caddie}`}
        </span>
        <span className="request-status">
          {STATUS_LABELS[request.status]}
          {declinedBy}
        </span>
      </div>
      {children && <div className="request-actions">{children}</div>}
    </li>
  );
}

interface AnswerButtonProps {
  label: string;
  request: CaddieRequest;
  answer: RequestAnswer;
  onAnswer: (request: CaddieRequest, answer: RequestAnswer) => Promise<string | null>;
  primary?: boolean;
}

/** One answer to a request, with its own saving state and error. */
function AnswerButton({ label, request, answer, onAnswer, primary }: AnswerButtonProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = `${request.memberName}, ${formatRequestDate(request.date)}`;
  return (
    <>
      <button
        type="button"
        className={primary ? "primary" : undefined}
        disabled={saving}
        aria-label={`${label}: ${who}`}
        onClick={async () => {
          setSaving(true);
          setError(null);
          const problem = await onAnswer(request, answer);
          setSaving(false);
          setError(problem);
        }}
      >
        {saving ? "Saving…" : label}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
