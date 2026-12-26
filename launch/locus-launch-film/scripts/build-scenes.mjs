// Generates index.html and compositions/*.html for "Into the Slice" (SPEC.md).
//
// Every file path, source line and number on screen is read here from the
// copy of shadcn-ui/taxonomy bundled with Locus (public/repos/taxonomy.json)
// and the recorded run (src/lib/landing-slice.ts), so nothing is retyped.
// Re-running it overwrites the scene files: make timing or copy changes here.
//
//   node scripts/build-scenes.mjs

import { readFileSync, writeFileSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const repo = JSON.parse(readFileSync(here("../../../public/repos/taxonomy.json"), "utf8"));
const record = readFileSync(here("../../../src/lib/landing-slice.ts"), "utf8");

const slice = [...record.matchAll(/\{ path: "([^"]+)", dist: (\d)[^}]*\}/g)].map(([, path, dist]) => ({ path, dist: Number(dist) }));
const anchors = JSON.parse(record.match(/anchors: (\[.*\]),\n/)[1]);
const sliceTokens = Number(record.match(/sliceTokens: (\d+)/)[1]);
const totalTokens = Number(record.match(/totalTokens: (\d+)/)[1]);
const task = record.match(/task: "([^"]+)"/)[1];
const files = Object.keys(repo.files).sort();
const inSlice = new Set(slice.map(({ path }) => path));
if (files.length !== 125 || slice.length !== 14) throw new Error("the recorded run changed; review SPEC.md");

const fmt = (n) => n.toLocaleString("en-US");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------------------------------------------------------------- palette

const C = {
  paper: "#F4F3EF", surface: "#FBFAF7", surface2: "#EBE9E3", ink: "#14233B", ink2: "#3E4F63",
  muted: "#5C6A78", teal: "#087864", excluded: "#D3D0C8", cover: "#6E7984",
};

const BASE_CSS = `
  @font-face { font-family: "Geist"; src: url("assets/fonts/Geist-Variable.woff2") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Geist Mono"; src: url("assets/fonts/GeistMono-Variable.woff2") format("woff2"); font-weight: 100 900; }
  #root { position: absolute; inset: 0; overflow: hidden; background: ${C.paper}; color: ${C.ink}; font-family: "Geist", sans-serif; }
  .abs { position: absolute; }
  .mono { font-family: "Geist Mono", monospace; }`;

// ---------------------------------------------------------------- the field

const PITCH = 60;
const MARK = 50;
const COL_GAP = 72;
const FIELD_TOP = 330;
const prefixes = ["app/", "components/", "lib/"];
const columns = [...prefixes.map((p) => p.slice(0, -1)), "other"].map((label) => ({
  label,
  files: files.filter((f) => (label === "other" ? !prefixes.some((p) => f.startsWith(p)) : f.startsWith(`${label}/`))),
}));
for (const column of columns) column.perRow = column.files.length > 40 ? 10 : 5;
const fieldWidth = columns.reduce((w, c) => w + c.perRow * PITCH - (PITCH - MARK), 0) + COL_GAP * (columns.length - 1);
const FIELD_LEFT = Math.round((1920 - fieldWidth) / 2);

const marks = [];
{
  let x = FIELD_LEFT;
  for (const column of columns) {
    column.x = x;
    column.files.forEach((path, i) => {
      const kind = anchors.includes(path) ? "anchor" : inSlice.has(path) ? "included" : "excluded";
      marks.push({ path, kind, x: x + (i % column.perRow) * PITCH, y: FIELD_TOP + Math.floor(i / column.perRow) * PITCH });
    });
    x += column.perRow * PITCH - (PITCH - MARK) + COL_GAP;
  }
}
const markOf = (path) => {
  const index = marks.findIndex((m) => m.path === path);
  if (index < 0) throw new Error(`no mark for ${path}`);
  return { ...marks[index], index, cx: marks[index].x + MARK / 2, cy: marks[index].y + MARK / 2 };
};
const FIELD_BOTTOM = Math.max(...marks.map((m) => m.y)) + MARK;

const FIELD_CSS = `
  .mark { position: absolute; width: ${MARK}px; height: ${MARK}px; border-radius: 3px; background: ${C.excluded}; }
  .mark.k-included, .mark.k-anchor { background: ${C.teal}; }
  .mark .hole { position: absolute; inset: 30%; border-radius: 2px; background: ${C.surface}; }
  .mark .cover { position: absolute; inset: 0; border-radius: 3px; background: ${C.cover}; }
  .flabel { position: absolute; top: ${FIELD_BOTTOM + 26}px; font: 400 28px/1 "Geist Mono", monospace; color: ${C.muted}; }`;

function fieldMarkup(p, { covered }) {
  const markHtml = marks.map((m, i) =>
    `<span id="${p}-m${i}" class="mark k-${m.kind}" style="left:${m.x}px;top:${m.y}px">${m.kind === "anchor" ? `<span id="${p}-h${i}" class="hole"></span>` : ""}<span id="${p}-c${i}" class="cover" style="opacity:${covered ? 1 : 0}"></span></span>`,
  ).join("");
  const labels = columns.map((c, i) => `<span id="${p}-fl${i}" class="flabel" style="left:${c.x}px">${c.label}</span>`).join("");
  return `${markHtml}${labels}`;
}

// ---------------------------------------------------------------- code pages

const LH = 42;
const PAGE = { x: 80, y: 90, w: 1360, header: 120, pad: 24 };
const lineCenter = (line, cam = 0) => PAGE.y + PAGE.header + PAGE.pad + (line - 1) * LH + LH / 2 + cam;
const camFor = (line) => 540 - lineCenter(line);

function highlight(text) {
  const out = [];
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push(esc(text.slice(last, m.index)));
    out.push(`<span class="${m[1] ? "cm" : "st"}">${esc(m[0])}</span>`);
    last = m.index + m[0].length;
  }
  out.push(esc(text.slice(last)));
  return out.join("");
}

const PAGE_CSS = `
  .frame { position: absolute; left: ${PAGE.x}px; top: ${PAGE.y}px; width: ${PAGE.w}px; height: 1080px; background: ${C.surface};
    border: 1px solid rgba(20,35,59,.1); border-left: 6px solid ${C.teal}; border-radius: 10px 10px 0 0; overflow: hidden;
    box-shadow: 0 18px 48px -24px rgba(20,35,59,.22); }
  .frame.out { background: ${C.surface2}; border-left-color: ${C.excluded}; }
  .head { position: absolute; left: 0; right: 0; top: 0; height: ${PAGE.header}px; display: flex; align-items: center; justify-content: space-between;
    padding: 0 40px; border-bottom: 1px solid rgba(20,35,59,.1); background: inherit; z-index: 2; }
  .path { font: 600 40px/1 "Geist", sans-serif; letter-spacing: -0.02em; color: ${C.ink}; }
  .role { font: 500 30px/1 "Geist", sans-serif; color: ${C.muted}; }
  .role b { color: ${C.teal}; font-weight: 600; }
  .scroll { position: absolute; left: 0; right: 0; top: ${PAGE.header}px; padding-top: ${PAGE.pad}px; }
  .ln { position: relative; height: ${LH}px; display: flex; align-items: center; white-space: pre; font: 400 28px/${LH}px "Geist Mono", monospace; color: ${C.ink}; }
  .no { width: 64px; padding-left: 22px; flex: none; color: ${C.muted}; opacity: .7; font-size: 24px; }
  .tx { position: relative; z-index: 1; }
  .st { color: ${C.ink2}; }
  .cm { color: ${C.muted}; }
  .frame.out .ln { color: ${C.muted}; }
  .band { position: absolute; left: 64px; right: 24px; top: 4px; bottom: 4px; border-radius: 4px; background: rgba(8,120,100,.13); transform-origin: 0 50%; }
  .note { position: absolute; left: 1488px; width: 392px; font: 500 44px/1.15 "Geist", sans-serif; letter-spacing: -0.01em; color: ${C.ink}; }
  .note small { display: block; margin-bottom: 14px; font: 400 28px/1.2 "Geist Mono", monospace; color: ${C.muted}; letter-spacing: 0; }
  .zoom { position: absolute; left: ${PAGE.x}px; top: ${540 - LH / 2}px; width: ${PAGE.w}px; height: ${LH}px; background: ${C.teal}; transform-origin: 50% 50%; }
  .flood { position: absolute; inset: 0; background: ${C.teal}; transform-origin: ${PAGE.x}px 50%; }`;

function codePage(p, { path, role, from = 1, to, out = false, bands = [], tags = {} }) {
  const lines = repo.files[path].split("\n").slice(from - 1, to);
  const rows = lines.map((text, i) => {
    const n = from + i;
    const band = bands.includes(n) ? `<span id="${p}-b${n}" class="band"></span>` : "";
    const tag = tags[n] ? `<span id="${p}-tag${n}" class="mono" style="margin-left:28px;color:${C.muted};font-size:28px">${esc(tags[n])}</span>` : "";
    return `<div id="${p}-l${n}" class="ln">${band}<span class="no" aria-hidden="true" data-layout-ignore>${n}</span><span id="${p}-tx${n}" class="tx">${highlight(text) || " "}</span>${tag}</div>`;
  }).join("\n        ");
  return `<div id="${p}-frame" class="frame${out ? " out" : ""}" data-layout-allow-overflow>
      <div id="${p}-head" class="head" data-layout-allow-overlap data-layout-allow-occlusion><span class="path">${esc(path)}</span><span class="role">${role}</span></div>
      <div id="${p}-scroll" class="scroll">
        ${rows}
      </div>
    </div>`;
}

// ---------------------------------------------------------------- scenes

const scenes = [];
const scene = (id, duration, { css = "", html, js }) => scenes.push({ id, duration, css, html, js });

const editor = markOf("components/editor.tsx");
const useToast = markOf("components/ui/use-toast.ts");
const toastMark = markOf("components/ui/toast.tsx");
const detourPath = "app/api/webhooks/stripe/route.ts";
const detour = markOf(detourPath);
if (detour.kind !== "excluded") throw new Error("the detour file must be outside the Slice");

const words = (p, text, cls = "") => text.split(" ").map((w, i) => `<span id="${p}${i}" class="w ${cls}">${esc(w)}</span>`).join(" ");

// 1. The field, and the dive into the Anchor.
scene("field", 3.0, {
  css: `${FIELD_CSS}
  .task { position: absolute; left: ${FIELD_LEFT}px; top: 170px; font: 500 44px/1.2 "Geist", sans-serif; letter-spacing: -0.015em; color: ${C.ink2}; }
  .term { position: relative; color: ${C.ink}; }
  .term i { position: absolute; left: 0; right: 0; bottom: -6px; height: 3px; background: ${C.ink}; transform-origin: 0 50%; }`,
  html: `<div id="field-cam" class="abs" style="inset:0">
      <p id="field-task" class="task">${esc(task).replace("post", `<span class="term">post<i id="field-u1"></i></span>`).replace("editor", `<span class="term">editor<i id="field-u2"></i></span>`)}</p>
      ${fieldMarkup("field", { covered: true })}
    </div>`,
  js: `
    tl.fromTo(["#field-u1", "#field-u2"], { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: "power2.out", stagger: 0.08 }, 0.5);
    tl.fromTo("#field-c${editor.index}", { opacity: 1 }, { opacity: 0, duration: 0.3, ease: "power2.out" }, 0.62);
    tl.fromTo("#field-cam", { x: 0, y: 0, scale: 1, transformOrigin: "${editor.cx}px ${editor.cy}px" },
      { x: ${960 - editor.cx}, y: ${540 - editor.cy}, scale: 3, duration: 1.3, ease: "power2.inOut" }, 1.1);
    tl.to("#field-h${editor.index}", { opacity: 0, duration: 0.15, ease: "power1.out" }, 2.4);
    tl.to("#field-cam", { scale: 48, duration: 0.45, ease: "power3.in" }, 2.4);`,
});

// 2-4. The code pages: each opens out of the teal it was entered through.
function pageScene(id, duration, { path, role, to, bands, tags, steps }) {
  scene(id, duration, {
    css: PAGE_CSS,
    html: `${codePage(id, { path, role, to, bands, tags })}
    ${steps.notes.map((n) => `<div id="${id}-${n.id}" class="note" style="top:${n.top ?? 470}px"><small>${esc(n.label)}</small>${words(`${id}-${n.id}w`, n.text)}</div>`).join("\n    ")}
    ${steps.zoom ? `<div id="${id}-zoom" class="zoom" style="top:${steps.zoom - LH / 2}px"></div>` : ""}
    <div id="${id}-flood" class="flood"></div>`,
    js: `
    tl.fromTo("#${id}-flood", { scaleX: 1 }, { scaleX: ${6 / 1920}, duration: 0.55, ease: "power3.out" }, 0);
    tl.fromTo("#${id}-flood", { opacity: 1 }, { opacity: 0, duration: 0.12 }, 0.5);
    tl.fromTo("#${id}-frame", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power2.out" }, 0.12);
    ${steps.js}`,
  });
}

const noteIn = (sel, at, mode = "blur") =>
  mode === "blur"
    ? `tl.fromTo("${sel}", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.18, ease: "power2.out" }, ${at});`
    : `tl.fromTo("${sel}", { opacity: 0 }, { opacity: 1, duration: 0.01 }, ${at});
    tl.fromTo("${sel} small", { opacity: 0 }, { opacity: 1, duration: 0.2 }, ${at});
    tl.fromTo("${sel} .w", { color: "${C.excluded}" }, { color: "${C.ink}", duration: 0.25, ease: "power1.out", stagger: 0.09 }, ${at + 0.1});`;
const noteOut = (sel, at) => `tl.to("${sel}", { opacity: 0, filter: "blur(6px)", duration: 0.15, ease: "power2.in" }, ${at});`;
const sweep = (sels, at) => `tl.fromTo([${sels.map((s) => `"${s}"`).join(", ")}], { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: "power2.out", stagger: 0.06 }, ${at});`;
const zoomThrough = (id, at) => `
    tl.fromTo("#${id}-zoom", { opacity: 0 }, { opacity: 1, duration: 0.1 }, ${at});
    tl.fromTo("#${id}-zoom", { scaleX: 1, scaleY: 1 }, { scaleX: 1.9, scaleY: 28, duration: 0.45, ease: "power3.in" }, ${at + 0.05});`;

pageScene("editor", 8.0, {
  path: "components/editor.tsx",
  role: `<b>Anchor</b> · matches “editor”`,
  to: 118,
  bands: [17, 104, 105, 106, 107, 108, 109],
  steps: {
    notes: [
      { id: "n1", label: "lines 104 to 109", text: "Where the save fails" },
      { id: "n2", label: "line 17", text: "Locus follows the import" },
    ],
    zoom: 540,
    js: `
    tl.fromTo("#editor-scroll", { y: 0 }, { y: ${camFor(106.5)}, duration: 0.9, ease: "power2.inOut" }, 1.0);
    ${sweep([104, 105, 106, 107, 108, 109].map((n) => `#editor-b${n}`), 1.9)}
    ${noteIn("#editor-n1", 2.1)}
    ${noteOut("#editor-n1", 3.85)}
    tl.to("#editor-scroll", { y: ${camFor(17)}, duration: 0.9, ease: "power2.inOut" }, 4.0);
    ${sweep(["#editor-b17"], 4.9)}
    tl.to("#editor-tx17 .st", { color: "${C.teal}", duration: 0.3 }, 5.0);
    ${noteIn("#editor-n2", 5.1, "words")}
    ${noteOut("#editor-n2", 7.15)}
    ${zoomThrough("editor", 7.2)}`,
  },
});

pageScene("usetoast", 4.6, {
  path: "components/ui/use-toast.ts",
  role: `<b>1 hop</b> · imported by editor.tsx`,
  to: 32,
  bands: [4],
  steps: {
    notes: [{ id: "n1", label: "line 4", text: "And the next one", top: lineCenter(4) - 70 }],
    zoom: lineCenter(4),
    js: `
    ${sweep(["#usetoast-b4"], 1.6)}
    tl.to("#usetoast-tx4 .st", { color: "${C.teal}", duration: 0.3 }, 1.7);
    ${noteIn("#usetoast-n1", 1.8)}
    ${noteOut("#usetoast-n1", 3.85)}
    ${zoomThrough("usetoast", 3.9)}`,
  },
});

pageScene("toast", 3.8, {
  path: "components/ui/toast.tsx",
  role: `<b>2 hops</b> · imported by use-toast.ts`,
  to: 32,
  bands: [],
  tags: { 6: "already in the Slice" },
  steps: {
    notes: [{ id: "n1", label: "line 6", text: "The path ends here", top: lineCenter(6) - 70 }],
    zoom: false,
    js: `
    tl.fromTo("#toast-tag6", { opacity: 0 }, { opacity: 1, duration: 0.25 }, 1.3);
    tl.fromTo("#toast-n1 .w", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.067 }, 1.45);
    tl.fromTo("#toast-n1 small", { opacity: 0 }, { opacity: 1, duration: 0.2 }, 1.4);
    tl.to(["#toast-frame", "#toast-n1"], { x: -900, opacity: 0, filter: "blur(16px)", duration: 0.3, ease: "power3.in" }, 3.45);`,
  },
});

// 5. The detour: a file the task never reaches.
scene("detour", 4.4, {
  css: `${PAGE_CSS}
  .drain { position: absolute; left: ${PAGE.x}px; top: ${PAGE.y}px; width: ${PAGE.w}px; height: ${1080 - PAGE.y}px; background: ${C.cover}; border-radius: 10px 10px 0 0; transform-origin: 50% 50%; }`,
  html: `${codePage("detour", { path: detourPath, role: "Excluded · no Slice file imports it", to: 26, out: true })}
    <div id="detour-n1" class="note" style="top:470px"><small>${fmt(totalTokens)} tokens in the whole Repo</small>The whole Repo sends this too</div>
    <div id="detour-drain" class="drain"></div>`,
  js: `
    tl.fromTo("#detour-frame", { x: 900, filter: "blur(16px)" }, { x: 0, filter: "blur(0px)", duration: 0.35, ease: "power3.out" }, 0);
    ${noteIn("#detour-n1", 0.6)}
    ${noteOut("#detour-n1", 3.1)}
    tl.fromTo("#detour-drain", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power2.inOut" }, 3.15);
    tl.fromTo("#detour-drain", { scale: 1 }, { scale: 2.3, duration: 0.45, ease: "power3.in" }, 3.6);`,
});

// 6. The payoff: pull all the way back out to the whole field, which closes on the Slice.
const pathPoints = [editor, useToast, toastMark].map((m) => `${m.cx},${m.cy}`).join(" ");
const COUNT_CSS = `
  .count { position: absolute; left: ${FIELD_LEFT}px; top: 116px; font: 600 72px/1 "Geist", sans-serif; letter-spacing: -0.035em; color: ${C.ink}; }
  .tokens { position: absolute; left: ${FIELD_LEFT}px; top: 214px; font: 500 34px/1 "Geist", sans-serif; color: ${C.muted}; }
  .walk { position: absolute; inset: 0; overflow: visible; }`;
const countHtml = (p) => `<p id="${p}-count" class="count">${words(`${p}-cw`, `${slice.length} of ${files.length} files`)}</p>
      <p id="${p}-tokens" class="tokens">${words(`${p}-tw`, `${fmt(sliceTokens)} of ${fmt(totalTokens)} tokens, estimated`)}</p>`;
const walkHtml = (p, drawn) => `<svg id="${p}-walk" class="walk" width="1920" height="1080"><polyline id="${p}-path" points="${pathPoints}" fill="none" stroke="${C.teal}" stroke-width="4" stroke-linecap="butt" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${drawn ? 0 : 1}" /></svg>`;

scene("payoff", 7.2, {
  css: `${FIELD_CSS}${COUNT_CSS}`,
  html: `<div id="payoff-cam" class="abs" style="inset:0">
      ${fieldMarkup("payoff", { covered: true })}
      ${walkHtml("payoff", false)}
    </div>
    ${countHtml("payoff")}`,
  js: `
    tl.fromTo("#payoff-cam", { x: ${960 - detour.cx}, y: ${540 - detour.cy}, scale: 48, transformOrigin: "${detour.cx}px ${detour.cy}px" },
      { x: 0, y: 0, scale: 1, duration: 1.4, ease: "power3.out" }, 0);
    tl.fromTo(".payoff-cover", { opacity: 1 }, { opacity: 0, duration: 0.5, ease: "power2.out", stagger: { each: 0.004, from: ${editor.index} } }, 1.5);
    tl.fromTo("#payoff-path", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut" }, 2.4);
    tl.fromTo("#payoff-count .w", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.067 }, 3.2);
    tl.fromTo("#payoff-tokens", { opacity: 0 }, { opacity: 1, duration: 0.01 }, 3.9);
    tl.fromTo("#payoff-tokens .w", { color: "${C.excluded}" }, { color: "${C.muted}", duration: 0.25, stagger: 0.08 }, 3.9);`,
});

// 7. The claim, then the end card carried out of the field.
scene("claim", 7.4, {
  css: `${FIELD_CSS}${COUNT_CSS}
  .claim { position: absolute; left: ${FIELD_LEFT}px; top: 330px; font: 600 132px/1.02 "Geist", sans-serif; letter-spacing: -0.04em; color: ${C.ink}; }
  .claim .l2 { display: block; color: ${C.muted}; }
  .carry { position: absolute; left: ${editor.x}px; top: ${editor.y}px; width: ${MARK}px; height: ${MARK}px; border-radius: 3px; background: ${C.teal}; transform-origin: 0 0; }
  .lockup-mark { position: absolute; left: 660px; top: 330px; width: 180px; height: 180px; }
  .wordmark { position: absolute; left: 884px; top: 330px; height: 180px; display: flex; align-items: center; font: 600 156px/1 "Geist", sans-serif; letter-spacing: -0.045em; color: ${C.ink}; }
  .cta { position: absolute; left: 0; right: 0; text-align: center; }`,
  html: `<div id="claim-stage" class="abs" style="inset:0">
      ${fieldMarkup("claim", { covered: false })}
      ${walkHtml("claim", true)}
      ${countHtml("claim")}
    </div>
    <h1 id="claim-line" class="claim">${words("claim-a", "Ship the task.")}<span class="l2">${words("claim-b", "Not the repo.")}</span></h1>
    <div id="claim-carry" class="carry"></div>
    <img id="claim-mark" class="lockup-mark" src="assets/locus-mark.svg" alt="Locus" />
    <div id="claim-word" class="wordmark">Locus</div>
    <p id="claim-cta1" class="cta" style="top:610px;font:500 40px/1 Geist, sans-serif;color:${C.ink2}">Try it on a public Repo</p>
    <p id="claim-cta2" class="cta mono" style="top:684px;font-size:36px;color:${C.ink}">locus-five-iota.vercel.app</p>`,
  js: `
    tl.fromTo("#claim-stage", { opacity: 1, filter: "blur(0px)" }, { opacity: 0.3, filter: "blur(15px)", duration: 0.6, ease: "power2.inOut" }, 0.2);
    tl.fromTo("#claim-line .w", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.13, stagger: 0.07 }, 0.7);
    tl.to("#claim-line", { opacity: 0, filter: "blur(8px)", duration: 0.2, ease: "power2.in" }, 3.3);
    tl.fromTo("#claim-carry", { opacity: 0 }, { opacity: 1, duration: 0.1 }, 3.35);
    tl.fromTo("#claim-carry", { x: 0, y: 0, scale: 1 }, { x: ${660 - editor.x}, y: ${330 - editor.y}, scale: ${180 / MARK}, duration: 0.6, ease: "power2.inOut" }, 3.45);
    tl.to("#claim-carry", { borderRadius: "11px", duration: 0.6, ease: "power2.inOut" }, 3.45);
    tl.to("#claim-stage", { opacity: 0, duration: 0.4, ease: "power2.inOut" }, 3.5);
    tl.fromTo("#claim-mark", { opacity: 0 }, { opacity: 1, duration: 0.2 }, 3.95);
    tl.to("#claim-carry", { opacity: 0, duration: 0.2 }, 4.05);
    tl.fromTo("#claim-word", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.45, ease: "power3.out" }, 4.2);
    tl.fromTo("#claim-cta1", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.18 }, 4.75);
    tl.fromTo("#claim-cta2", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.18 }, 5.0);`,
});

// ---------------------------------------------------------------- write

// GSAP selects by class for the payoff's cover lift, so give those spans a class.
for (const s of scenes) s.html = s.html.replaceAll(`class="cover" `, `class="cover ${s.id}-cover" `);

for (const { id, css, html, js } of scenes) {
  writeFileSync(here(`../compositions/${id}.html`), `<!-- Generated by scripts/build-scenes.mjs from the real Repo and recorded run. -->
<template>
  <style>${BASE_CSS}${css}
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    ${html}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });${js}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`);
}

let start = 0;
const hosts = scenes.map(({ id, duration }, i) => {
  const host = `      <div id="${id}" class="clip" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${start.toFixed(1)}" data-duration="${duration}" data-track-index="${i + 1}" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`;
  start += duration;
  return host;
}).join("\n");
const total = Number(start.toFixed(1));

// Sound: each clip starts so its measured peak lands one frame after its picture
// (npx hyperframes audio <file> --json gives the peak). Gains bring every hit to
// about -22 LUFS and the one impact to about -16; impact.mp3 is clipped at
// source, so it is turned well down rather than trusted.
const sceneStart = Object.fromEntries((() => { let t = 0; return scenes.map(({ id, duration }) => { const at = t; t += duration; return [id, at]; }); })());
const frame = 1 / 30;
const sfx = [
  { id: "sfx-dive", src: "whoosh", peak: 0.162, at: sceneStart.field + 2.75, dur: 0.575, vol: 0.46 },
  { id: "sfx-hop1", src: "whoosh", peak: 0.162, at: sceneStart.editor + 7.6, dur: 0.575, vol: 0.4 },
  { id: "sfx-hop2", src: "whoosh", peak: 0.162, at: sceneStart.usetoast + 4.3, dur: 0.575, vol: 0.4 },
  { id: "sfx-whip", src: "glitch", peak: 0.242, at: sceneStart.toast + 3.5, dur: 1.0, vol: 1.0, fade: 0.3 },
  { id: "sfx-close", src: "impact", peak: 1.986, at: sceneStart.payoff + 1.5, dur: 2.592, vol: 0.27 },
  { id: "sfx-count", src: "pop", peak: 0.12, at: sceneStart.payoff + 3.2, dur: 0.72, vol: 0.92 },
  { id: "sfx-mark", src: "pop", peak: 0.12, at: sceneStart.claim + 3.95, dur: 0.72, vol: 0.92 },
];
const audioHtml = sfx.map(({ id, src, peak, at, dur, vol, fade }, i) =>
  `      <audio id="${id}" class="clip" src="assets/sfx/${src}.mp3" data-start="${(at + frame - peak).toFixed(3)}" data-duration="${dur}" data-track-index="${20 + i}" data-volume="${vol}"${fade ? ` data-fade-out="${fade}"` : ""}></audio>`).join("\n");

writeFileSync(here("../index.html"), `<!doctype html>
<!-- Generated by scripts/build-scenes.mjs. -->
<html lang="en" data-resolution="landscape">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: ${C.paper}; }
      #root { position: relative; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080" data-motion-blur="on">
${hosts}
${audioHtml}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`);

console.log(`wrote ${scenes.length} scenes, ${total} s; field left ${FIELD_LEFT}px, anchor mark ${editor.cx},${editor.cy}`);
