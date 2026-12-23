// The banner for new notifications (2026-11-30 review): several at once aren't all caddie requests.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useNewAlerts, type Alert } from "./useNewAlerts";

function Banner({ alerts }: { alerts: Alert[] | null }) {
  const { banner } = useNewAlerts(alerts);
  return <p>{banner}</p>;
}

describe("new-notification banner", () => {
  it("says how many new notifications arrived, without calling them all caddie requests", () => {
    const { rerender } = render(<Banner alerts={[]} />);
    rerender(
      <Banner
        alerts={[
          { key: "a", message: "Your halfway house order is ready." },
          { key: "b", message: "Pat Golfer asked for you." },
        ]}
      />,
    );
    expect(screen.getByText("2 new notifications.")).toBeInTheDocument();
  });
});
