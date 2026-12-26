# SPEC: Into the Slice

GOAL:    a developer ends the film knowing Locus walks only the files a task
         reaches, and wanting to try it on their own Repo.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps.
TIME:    38.4 s x 30 = 1152 frames. No voiceover. Sound: effects on visible actions;
         the music bed is pending (no music source on this machine, see REVIEW.md).

LOOK:    the Locus site's own medium, a technical sheet.
         ground: paper #F4F3EF, flat, no grain, no vignette.
         surface (code pages): #FBFAF7 with a 1 px #14233B1A hairline.
         ink: #14233B for every word and line to read; ink-2 #3E4F63;
         muted #5C6A78 for line numbers, paths and captions.
         accent: teal #087864, only on files in the Slice (marks, the active
         import, the walked path). Excluded marks #D3D0C8. Amber, red and any
         other colour never appear.
         display: Geist 600, tracking -0.04em, 96 to 132 px for the claim.
         body and captions: Geist 500, 34 px. code: Geist Mono 400, 30 px,
         line height 1.5, line numbers in muted.
         depth: one shadow on the code page, 0 18px 48px -24px #14233B38.
OBJECTS: the file mark: a 2 px-radius square, one per file of
         shadcn-ui/taxonomy (125), in columns app 35, components 67, lib 12,
         other 11. Anchor marks carry a hollow surface-coloured centre.
         a code page: a real file at reading size, its path as the title
         ("components/editor.tsx"), a role line ("Anchor", "1 hop",
         "2 hops", "Excluded"), line numbers.
         the import line: the real import statement, its band turning teal
         when Locus follows it.
         the Locus mark: public/locus-mark.svg, the brand's own file.
MOTION:  enter expo.out 0.9 s; camera moves power2.inOut 0.6 to 0.9 s; zoom
         through power3.in 0.45 s into the next world and power3.out 0.5 s
         out of it; exits 40% of their entrance. No springs. Line highlights
         sweep left to right over 0.35 s. Words of the claim: blur 6 px to 0
         and opacity 0 to 1, 0.13 s each, 0.07 s apart, no translate.
         Motion blur on for the composition.

SHOTS:
  1  0.0-3.0   field. Frame 0: all 125 marks at full frame on paper, with the
               task as one line above: "the post editor loses changes on save".
               0.5 s: "post" and "editor" underline in ink; the editor.tsx mark
               turns teal (Anchor). 1.1 s: the camera pushes into that mark
               (power2.inOut), 2.4 s: zoom through (power3.in) as the mark
               fills the frame. Read: the task line (until 2.4). Sound: soft
               key tick on the underline; whoosh on the zoom through.
               Hands off: the teal square becomes the next world.
  2  3.0-11.0  editor.tsx. The teal square shrinks into the code page's left
               rule; the page settles (power3.out). Title "components/
               editor.tsx", role "Anchor". 4.0 s: camera slides to lines
               104-109; the toast lines sweep teal-underlined; caption "Where
               the save fails". 7.0 s: camera rises to line 17, `import { toast }
               from "@/components/ui/use-toast"`, its band fills teal; caption
               "Locus follows the import". 10.2 s: zoom through the band.
  3  11.0-15.6 use-toast.ts. The page stays at its top; line 4 is already on screen. Role "1 hop · imported by editor.tsx". Line 4,
               `import { ToastActionElement, type ToastProps } from
               "@/components/ui/toast"`, fills teal at 12.6; zoom through at
               14.9.
  4  15.6-19.4 toast.tsx. Role "2 hops". Its only local import, lib/utils,
               is already in the Slice: the line marks "already in the Slice"
               in muted. Caption "The path ends here". Hold still 1.2 s.
  5  19.4-23.8 the detour. A sideways whip (0.25 s) to
               app/api/webhooks/stripe/route.ts on a page drawn in excluded
               grey: role "Excluded · no Slice file imports it". Caption
               "The whole Repo sends this too" (held 2.5 s). 22.55: the page drains
               to the excluded grey and shrinks into its mark.
  6  23.8-31.0 payoff. One continuous pull back from that mark to the whole
               field at normal speed. 25.3: covers lift; 111 marks settle to
               excluded, 14 stay teal. 26.2: the walked path draws between
               marks (editor.tsx to use-toast.ts to toast.tsx) in teal 4 px.
               27.0: the count reads "14 of 125 files"; 27.7: "6,448 of 56,404
               tokens, estimated". Hold 2.2 s. Sound: riser into the cover
               lift, once.
  7  31.0-34.3 claim. The field blurs 15 px and falls to 30% while "Ship the
               task." types in by word, then "Not the repo." in muted. Dead
               still for 1.6 s.
  8  34.3-38.4 end card (same scene file as the claim, so the carried mark is continuous). The Locus mark is carried in from the field's last
               teal mark (it scales and morphs into the mark, 0.6 s), the
               wordmark wipes in beside it, then "locus-five-iota.vercel.app"
               and "Try it on a public Repo" land. Hold 2.6 s.

BANNED:  a dark navy void as the ground; glow, bloom, particles; gradients;
         glass; corner labels and HUD readouts; three cards in a row; the logo
         docked in a corner; titles that move after they land; every element
         fading and sliding up; floating or breathing loops; any colour but
         ink, paper, excluded grey and teal (the mark keeps its own colours);
         any number not in the recorded run; any claim that an agent fixed the
         bug.
QA:      0.0 (thumbnail: field and task readable), 2.7 (zoom through), 6.0
         (toast lines readable), 9.4 (import band teal), 13.6, 17.6, 22.0
         (detour grey), 28.5 (field closed, path drawn, count), 33.0 (claim
         still), 38.0 (end card).

SOURCES: every file, path, line and number comes from the copy of
         shadcn-ui/taxonomy bundled in public/repos/taxonomy.json and the
         recorded run in src/lib/landing-slice.ts (locate "the post editor
         loses changes on save": 14 of 125 files, 6,448 of 56,404 tokens).
         scripts/build-scenes.mjs generates the code and field markup from
         those files, so nothing is retyped by hand.
