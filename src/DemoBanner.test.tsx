import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoBanner } from "./DemoBanner";

describe("DemoBanner", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("says nothing in the real app", () => {
    render(<DemoBanner />);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("tells demo visitors the caddies are made up and their data stays in the browser", () => {
    vi.stubEnv("VITE_DEMO", "true");
    render(<DemoBanner />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Demo. The caddies are made up, and nothing you enter leaves this browser.",
    );
  });
});
