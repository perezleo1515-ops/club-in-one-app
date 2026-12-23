import { useEffect, useRef, useState } from "react";
import { CLUB } from "./club";

export interface Alert {
  key: string; // changes whenever there's something new to say (the request and its status)
  message: string;
}

const BANNER_SECONDS = 10;

/**
 * Watches the notifications and announces each new one with a banner (and a browser pop-up when allowed).
 * The first list is what was already there when the app opened, so it isn't announced.
 */
export function useNewAlerts(alerts: Alert[] | null): { banner: string | null; dismiss: () => void } {
  const known = useRef<Set<string> | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (alerts === null) {
      return;
    }
    if (known.current === null) {
      known.current = new Set(alerts.map((alert) => alert.key));
      return;
    }
    const fresh = alerts.filter((alert) => !known.current!.has(alert.key));
    fresh.forEach((alert) => known.current!.add(alert.key));
    if (fresh.length === 0) {
      return;
    }
    const message = fresh.length === 1 ? fresh[0].message : `${fresh.length} new notifications.`;
    setBanner(message);
    showBrowserPopup(message);
  }, [alerts]);

  useEffect(() => {
    if (!banner) {
      return;
    }
    const timer = setTimeout(() => setBanner(null), BANNER_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [banner]);

  return { banner, dismiss: () => setBanner(null) };
}

function showBrowserPopup(message: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }
  try {
    new Notification(CLUB.name, { body: message });
  } catch {
    // Some phone browsers only allow pop-ups from an installed app. The banner still shows.
  }
}
