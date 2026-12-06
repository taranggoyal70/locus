import { describe, expect, it } from "vitest";

import {
  CLAUDE_CODE_COMMAND,
  cursorInstallUrl,
  MCP_COMMAND,
  vscodeInstallUrl,
} from "@/lib/install-links";

describe("editor install links", () => {
  it("gives Cursor the server name and its config as base64 JSON", () => {
    const url = new URL(cursorInstallUrl());

    expect(url.protocol).toBe("cursor:");
    expect(url.host).toBe("anysphere.cursor-deeplink");
    expect(url.pathname).toBe("/mcp/install");
    expect(url.searchParams.get("name")).toBe("locus");
    const config = JSON.parse(Buffer.from(url.searchParams.get("config") ?? "", "base64").toString("utf8"));
    expect(config).toEqual({ command: "npx", args: ["-y", "locus-context", "mcp"] });
  });

  it("encodes the base64 characters a query string would otherwise mangle", () => {
    // A raw "+" in a query string decodes to a space.
    const config = /config=([^&]*)/.exec(cursorInstallUrl())?.[1] ?? "";
    expect(config).not.toMatch(/[+/=]/);
  });

  it("gives VS Code the named server configuration as JSON", () => {
    const url = vscodeInstallUrl();
    const prefix = "vscode:mcp/install?";

    expect(url.startsWith(prefix)).toBe(true);
    expect(JSON.parse(decodeURIComponent(url.slice(prefix.length)))).toEqual({ name: "locus", ...MCP_COMMAND });
    expect(vscodeInstallUrl({ insiders: true }).startsWith("vscode-insiders:mcp/install?")).toBe(true);
  });

  it("adds the same server to Claude Code for every project", () => {
    expect(CLAUDE_CODE_COMMAND).toBe("claude mcp add --scope user locus -- npx -y locus-context mcp");
  });
});
