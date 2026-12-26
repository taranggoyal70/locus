# Locus launch film: three storylines

**The one thing:** Locus gives a coding agent the files a task needs, not the
whole Repo, and shows why each one is in.

**The spine (all three):** one real task, "the post editor loses changes on
save", on the real shadcn-ui/taxonomy Repo. Every number is recorded output:
125 files, 14 in the Slice, 3 Anchors, 12 one-hop imports, 6,448 of 56,404
tokens. The UI is the redesigned Locus site and the real `locus` CLI, never a
mockup. Token figures stay labelled as estimates; nothing claims the agent's
fix succeeded.

**Assumptions for every option:** 30 to 40 s, 1920×1080 (a 1080×1080 LinkedIn
cut can follow from the same scenes), a quiet music bed with a small sound on
each visible action, no voiceover. A narrated version is possible with the
free built-in macOS voice; ElevenLabs or a HeyGen voice would need a key you
don't have set yet.

---

## A. One task, 125 files (recommended: a stranger follows one task from need to result)

- **Device and form:** the result first, carried in one continuous take. The
  camera never cuts: it moves from the Repo, into the terminal, into Fig. 2, and
  back out to the closed field.
- **What the viewer sees and feels:** a whole Repo pouring into an agent's
  context, then the same Repo narrowing to the 14 files that matter, with every
  reason visible. Relief, and the sense that nothing was hidden to get there.
- **First two seconds:** frame 0 is the file field at full screen, all 125
  marks grey, with a token counter beside it already climbing past 40,000. By
  2.0 s it reads 56,404 and the caption says "the whole Repo, sent".
- **Beats:** whole Repo fills the context → the counter stalls on 56,404 →
  `locus locate "the post editor loses changes on save"` runs in the real
  terminal → its first output line becomes Fig. 2: words light in the Anchor
  paths, imports draw one hop, then two → the meter runs down to 6,448 → pull
  back to the field closing on 14 of 125 → "Ship the task. Not the repo." →
  end card.
- **Look:** the site itself: neutral paper, navy ink, teal only on Slice marks,
  Geist and Geist Mono. The file mark is the one material.
- **Sound:** a sparse, low piano and pulse bed; a dry tick per mark that leaves
  the Slice and a soft tone per import line that draws.

## B. Into the Slice (the bold one)

- **Device and form:** the object is the explanation, as an endless zoom.
- **What the viewer sees and feels:** the camera dives into one teal mark,
  which opens into `components/editor.tsx`; into one import line, which opens
  into the next file; and again, hop by hop, until it pulls all the way out to
  find it has walked the whole Slice. Curiosity, then a click of understanding.
- **First two seconds:** the Fig. 1 field at full frame with one mark already
  teal; the camera is moving into it by 0.4 s and the mark fills the frame by
  1.8 s, its edges turning into the first lines of `editor.tsx`.
- **Beats:** a mark becomes a file → an import line becomes the next file →
  a second hop → the camera loses its way in a file the task never touched
  (the old way, as a grey file) → pull out: Locus kept you on the path → the
  field closes on 14 of 125 → claim → end card.
- **Look:** the same paper and ink; real source code set in Geist Mono at
  reading size; the zoom carried by the marks' own grid.
- **Sound:** a rising, filtered texture that brightens at each zoom, and a
  short click as each file opens.

## C. Same task, two contexts

- **Device and form:** life before and after, as split screen to one.
- **What the viewer sees and feels:** two panes play the same task at once.
  On the left the whole Repo streams in, file after file, and the counter keeps
  churning; on the right Locus admits its Slice calmly and stops. The left pane
  slows and the frame collapses into the right one. Calm winning over noise.
- **First two seconds:** split frame at 0.0 s, the same task line across the
  top of both panes; the left pane already scrolling file paths fast, the right
  pane still, with its first Anchor lighting at 1.6 s.
- **Beats:** same task, two panes → left churns (56,404 tokens, 125 files) →
  right lights 3 Anchors, draws 12 imports → the split collapses into Locus →
  the field closes on 14 of 125 → claim → end card.
- **Look:** the left pane in the dark token band, the right in daylight paper,
  joined by a hairline that becomes the page's margin rail when they merge.
- **Sound:** two layers, a busy ticking on the left that fades out as the panes
  merge, leaving the calm bed of the right.

No other coding tool is named or shown in any option; the "before" is the
whole Repo itself.
