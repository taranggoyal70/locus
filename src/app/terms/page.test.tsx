import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import TermsPage from "@/app/terms/page";

describe("public early-access terms", () => {
  it("states the service, license and external-write boundaries", () => {
    const html = renderToStaticMarkup(<TermsPage />);

    expect(html).toContain("Effective August 30, 2026");
    expect(html).toContain("public early access");
    expect(html).toContain("limited free beta");
    expect(html).toContain("connect their own Cloudflare Workers AI account");
    expect(html).toContain("External repository writes and Locus billing are disabled");
    expect(html).toContain("operated by Tarang Goyal");
    expect(html).toContain("Functional Source License 1.1, Apache 2.0 Future License");
    expect(html).toContain("except offering a competing commercial product or service");
    expect(html).not.toContain("proprietary");
    expect(html).toContain("locus-support/issues/new");
    expect(html).not.toContain("taranggoyal70/locus/issues/new");
    expect(html).not.toContain("MIT License");
    expect(html).not.toContain("open-source agent workspace");
    expect(html).toContain("The Locus source code is public");
    expect(html).not.toContain("not published");
  });
});
