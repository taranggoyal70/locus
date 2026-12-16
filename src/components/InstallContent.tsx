"use client";

import Link from "next/link";
import { useState } from "react";

import { frame } from "@/components/Datasheet";
import { MarketingShell } from "@/components/MarketingShell";
import { inkLink, monoLabel, PageHeader } from "@/components/PageHeader";
import {
  CLAUDE_CODE_COMMAND,
  CLAUDE_DESKTOP_EXTENSION_PATH,
  cursorInstallUrl,
  MCP_COMMAND,
  vscodeInstallUrl,
} from "@/lib/install-links";

const primary =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-chip bg-ink px-5 text-[15px] font-medium text-canvas transition-[background-color,transform] duration-150 hover:bg-ink/88 active:scale-[0.97] sm:w-auto";

type Client = {
  name: string;
  how: string;
  needs: string;
  action: React.ReactNode;
};

function CopyCommand({ command }: { command: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2_200);
  }
  return (
    <div className="flex min-w-0 items-stretch overflow-hidden rounded-chip border border-line-2 bg-canvas">
      <code className="min-w-0 flex-1 break-words px-3.5 py-2.5 font-mono text-[13px] leading-6 text-ink">
        {command}
      </code>
      <button
        type="button"
        onClick={copy}
        className="shrink-0 border-l border-line-2 px-3.5 font-mono text-[12px] text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
      >
        {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}
      </button>
    </div>
  );
}

export function InstallContent({ selfServeOpen }: { selfServeOpen: boolean }) {
  const clients: Client[] = [
    {
      name: "Claude Desktop",
      how: "Download the extension and open it. Claude asks which project folders Locus may read.",
      needs: "Nothing else to install",
      action: (
        <a href={CLAUDE_DESKTOP_EXTENSION_PATH} download className={primary}>
          Download for Claude
        </a>
      ),
    },
    {
      name: "Cursor",
      how: "Opens Cursor and asks you to confirm. Locus reads the project you have open.",
      needs: "Needs Node.js 18 or newer",
      action: (
        <a href={cursorInstallUrl()} className={primary}>
          Add to Cursor
        </a>
      ),
    },
    {
      name: "VS Code",
      how: "Opens VS Code, where you review the server and choose Install. Works with Copilot agent mode.",
      needs: "Needs Node.js 18 or newer",
      action: (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <a href={vscodeInstallUrl()} className={primary}>
            Add to VS Code
          </a>
          <a href={vscodeInstallUrl({ insiders: true })} className={`${inkLink} text-[14px]`}>
            Insiders
          </a>
        </div>
      ),
    },
    {
      name: "Claude Code",
      how: "Run this once in a terminal. Locus is then available in every project you open.",
      needs: "Needs Node.js 18 or newer",
      action: <CopyCommand command={CLAUDE_CODE_COMMAND} />,
    },
  ];

  return (
    <MarketingShell selfServeOpen={selfServeOpen}>
      <main>
        <PageHeader label="Install" title="Add Locus to your editor." subtitle="It runs on your computer.">
          Your AI assistant asks Locus which files a task touches, and reads those instead of the whole
          project. Locus runs on your own machine, reads only the project you have open, and sends your code
          nowhere. No account or API key.
        </PageHeader>

        <section className={`${frame} pb-14 sm:pb-20`} aria-label="Install options">
          <ul className="grid gap-4 md:grid-cols-2">
            {clients.map((client) => (
              <li
                key={client.name}
                className="flex min-w-0 flex-col gap-5 rounded-card border border-line-2 bg-surface p-6 sm:p-7"
              >
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="font-display text-[28px] font-normal leading-none tracking-[-0.02em] text-ink">
                      {client.name}
                    </h2>
                    <p className={monoLabel}>{client.needs}</p>
                  </div>
                  <p className="mt-3 text-[15px] leading-6 text-ink-2">{client.how}</p>
                </div>
                <div className="mt-auto min-w-0">{client.action}</div>
              </li>
            ))}
          </ul>

          <div className="mt-10 grid gap-8 border-t border-line pt-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className={monoLabel}>No editor?</p>
              <p className="mt-3 text-[15px] leading-6 text-ink-2">
                Open a project folder in the{" "}
                <Link href="/workspace" className={inkLink}>
                  workspace
                </Link>
                . Locus reads it in your browser tab and nothing is uploaded. Copy the Slice into any chat.
              </p>
            </div>
            <div>
              <p className={monoLabel}>What gets installed</p>
              <p className="mt-3 text-[15px] leading-6 text-ink-2">
                The <code className="whitespace-nowrap font-mono text-[13px] text-ink">locus-context</code> package from npm, started
                as <code className="whitespace-nowrap font-mono text-[13px] text-ink">{[MCP_COMMAND.command, ...MCP_COMMAND.args].join(" ")}</code>.
                It has no dependencies, and its source is{" "}
                <a href="https://github.com/taranggoyal70/locus/tree/main/cli" className={inkLink}>
                  on GitHub
                </a>
                . Your editor asks before installing it.
              </p>
            </div>
          </div>
        </section>
      </main>
    </MarketingShell>
  );
}
