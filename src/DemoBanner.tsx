/**
 * The public demo (npm run build:demo, see .env.demo) runs with no shared database, so a visitor with no account can
 * try every caddie master screen on made-up caddies. This banner tells them so on every screen.
 */
export function DemoBanner() {
  if (import.meta.env.VITE_DEMO !== "true") {
    return null;
  }
  return (
    <p className="demo-banner" role="note">
      <strong>Demo.</strong> The caddies are made up, and nothing you enter leaves this browser.
    </p>
  );
}
