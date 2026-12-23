import { useState } from "react";

// Notifications work while the app is open (in any tab): a bell with a count in the header, a banner on screen, and,
// if the person allows it, a pop-up from the browser. Alerts with the app closed would need a paid Firebase server.

interface NotificationBellProps {
  count: number;
  onOpen: () => void;
}

/** The bell in the header. It counts what's waiting on this person (requests, orders) plus news they haven't opened. */
export function NotificationBell({ count, onOpen }: NotificationBellProps) {
  const label = count === 0 ? "Notifications, nothing new" : `Notifications, ${count} new`;
  return (
    <button type="button" className="notification-bell" aria-label={label} onClick={onOpen}>
      <span aria-hidden="true">🔔</span>
      {count > 0 && (
        <span className="bell-count" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}

/** Lets someone allow browser pop-ups for new requests, or says where things stand. */
export function RequestAlertsToggle() {
  const supported = "Notification" in window;
  const [permission, setPermission] = useState(supported ? Notification.permission : "denied");
  if (!supported) {
    return null;
  }
  if (permission === "granted") {
    return <p className="hint">Pop-up alerts are on in this browser while the app is open.</p>;
  }
  if (permission === "denied") {
    return <p className="hint">Pop-up alerts are blocked. You can allow them in your browser's site settings.</p>;
  }
  return (
    <button
      type="button"
      className="link-button alerts-button"
      onClick={async () => setPermission(await Notification.requestPermission())}
    >
      Turn on pop-up alerts
    </button>
  );
}
