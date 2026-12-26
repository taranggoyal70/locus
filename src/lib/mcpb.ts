import { crc32, deflateRawSync } from "node:zlib";

/**
 * The Claude Desktop extension for Locus: an MCP Bundle (.mcpb), which is a zip
 * holding a manifest.json and the server it describes. Claude Desktop installs
 * it with one click and runs the server on its own bundled Node.js, so nobody
 * needs a terminal, npm, or an account.
 *
 * The server files are the published `cli/` package, byte for byte. There is
 * no privacy_policies entry: the spec asks for one when an extension sends data
 * to a service, and this one sends nothing anywhere.
 */

export type BundleFile = { path: string; content: Uint8Array | string };

export type CliPackage = {
  version: string;
  description: string;
  homepage: string;
  license: string;
};

/** The extension's manifest, following MCPB manifest spec 0.3. */
export function locusManifest(cli: CliPackage) {
  return {
    manifest_version: "0.3",
    name: "locus",
    display_name: "Locus",
    version: cli.version,
    description: "Show Claude only the code a task needs, read from your own folders on this computer.",
    long_description:
      "Locus maps a coding task to the files it actually touches: a dependency Slice, plus a clear list of what " +
      "it left out. It reads JavaScript, TypeScript, and Python projects. Everything runs on this computer: " +
      "no account, no API key, and your source is never sent anywhere. Locus reads only the folders you choose.",
    author: { name: "Tarang Goyal", url: cli.homepage },
    homepage: cli.homepage,
    documentation: `${cli.homepage}/install`,
    support: "https://github.com/taranggoyal70/locus-support/issues",
    license: cli.license,
    keywords: ["code", "context", "repository", "dependencies", "typescript", "python"],
    server: {
      type: "node",
      entry_point: "server/mcp.mjs",
      mcp_config: {
        command: "node",
        // A multiple-choice directory setting expands to one argument per
        // folder, which the server takes as its allowed roots.
        args: ["${__dirname}/server/mcp.mjs", "${user_config.project_folders}"],
      },
    },
    tools: [
      {
        name: "locate",
        description: "Find the files a coding task touches in one of your project folders, and what was left out.",
      },
    ],
    user_config: {
      project_folders: {
        type: "directory",
        title: "Project folders",
        description: "The code folders Locus may read. It reads nothing outside them.",
        multiple: true,
        required: true,
      },
    },
    compatibility: {
      platforms: ["darwin", "win32", "linux"],
      runtimes: { node: ">=18.0.0" },
    },
  };
}

// --- A minimal, deterministic zip writer (deflate, UTF-8 names) ---

// Every entry gets the same timestamp, 1980-01-01 00:00, so the same files
// always produce the same bytes and the download can be cached indefinitely.
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
const UTF8_NAMES = 1 << 11;
const DEFLATE = 8;

export function zip(files: BundleFile[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(encoder.encode(file.path));
    const data = typeof file.content === "string" ? Buffer.from(encoder.encode(file.content)) : Buffer.from(file.content);
    const compressed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(UTF8_NAMES, 6);
    header.writeUInt16LE(DEFLATE, 8);
    header.writeUInt16LE(DOS_TIME, 10);
    header.writeUInt16LE(DOS_DATE, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    local.push(header, name, compressed);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(UTF8_NAMES, 8);
    entry.writeUInt16LE(DEFLATE, 10);
    entry.writeUInt16LE(DOS_TIME, 12);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(compressed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);

    offset += header.length + name.length + compressed.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  const archive = Buffer.concat([...local, directory, end]);
  // A copy on its own ArrayBuffer, which is what a Response body accepts.
  const bytes = new Uint8Array(archive.length);
  bytes.set(archive);
  return bytes;
}

/** The files the server needs at run time, under server/ inside the bundle. */
export const SERVER_FILES = ["mcp.mjs", "core.mjs", "package.json"] as const;

export function buildLocusBundle(cli: CliPackage, serverFiles: Record<(typeof SERVER_FILES)[number], string>, license: string) {
  return zip([
    { path: "manifest.json", content: JSON.stringify(locusManifest(cli), null, 2) + "\n" },
    { path: "LICENSE", content: license },
    ...SERVER_FILES.map((name) => ({ path: `server/${name}`, content: serverFiles[name] })),
  ]);
}
