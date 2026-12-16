/**
 * One-click ways to add the Locus MCP server to an editor or agent.
 *
 * Every editor install runs the published `locus-context` package through npx,
 * so the server and its localizer run on the user's machine and read only the
 * workspace the editor shares with it. No source is sent to Locus.
 */

export const MCP_SERVER_NAME = "locus";

/** How an editor starts the server: the same command for every client. */
export const MCP_COMMAND = { command: "npx", args: ["-y", "locus-context", "mcp"] } as const;

/** The command a terminal user runs to add the server to Claude Code. */
export const CLAUDE_CODE_COMMAND = `claude mcp add --scope user ${MCP_SERVER_NAME} -- ${MCP_COMMAND.command} ${MCP_COMMAND.args.join(" ")}`;

/** Where the site serves the Claude Desktop extension, built from `cli/`. */
export const CLAUDE_DESKTOP_EXTENSION_PATH = "/downloads/locus.mcpb";

function base64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

/**
 * Cursor's install link: the server name, and its mcp.json entry as base64
 * JSON, URL-encoded because base64 can contain `+`, `/` and `=`.
 */
export function cursorInstallUrl(): string {
  const config = encodeURIComponent(base64(JSON.stringify(MCP_COMMAND)));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(MCP_SERVER_NAME)}&config=${config}`;
}

/** VS Code's install link: the named server configuration as URL-encoded JSON. */
export function vscodeInstallUrl({ insiders = false }: { insiders?: boolean } = {}): string {
  const scheme = insiders ? "vscode-insiders" : "vscode";
  return `${scheme}:mcp/install?${encodeURIComponent(JSON.stringify({ name: MCP_SERVER_NAME, ...MCP_COMMAND }))}`;
}
