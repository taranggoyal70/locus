import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OnboardingSteps } from "@/components/OnboardingBanner";

describe("workspace onboarding", () => {
  it("makes the copy workflow clear without making a Run mandatory", () => {
    const html = renderToStaticMarkup(<OnboardingSteps tier="free" />);

    expect(html).toContain("a public GitHub repo");
    expect(html).toContain("Copy context for your coding agent");
    expect(html).toContain("Optional: start an Agent Run");
  });

  it("tells an admitted account to start a Run, not to wait for an invitation", () => {
    // Step three read "Start an invited Run" for everyone. The banner exists to
    // teach the workflow, so a step that misdescribes what the reader can
    // actually do is worse than showing no banner at all.
    for (const tier of ["free", "partner", "pro"] as const) {
      const html = renderToStaticMarkup(<OnboardingSteps tier={tier} />);
      expect(html, tier).toContain("start an Agent Run");
      expect(html, tier).not.toContain("invited");
    }
  });

  it("points a visitor at access rather than at a step they cannot take", () => {
    const html = renderToStaticMarkup(<OnboardingSteps tier="visitor" />);
    expect(html).toContain("request Agent Run access");
  });

  it("keeps the three steps in order", () => {
    const html = renderToStaticMarkup(<OnboardingSteps tier="free" />);
    const positions = ["1. Pick", "2. Describe", "3. Copy"].map((step) =>
      html.indexOf(step),
    );
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});
