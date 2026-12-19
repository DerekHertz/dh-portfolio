# Making project cards

## Register the project

Add the project to [the deck data](../src/content.ts). Keep the three featured products first, followed by GIOS and AOS. Use a stable ID for the illustration. Give every card a unique three-digit `slotNo` in deck order, from 001 to 010. Set its `rank`, two `rankColors` and RGB `foil` tint. The rank is decorative. Keep `effectCopy` to four short lines drawn from the spec.

Keep `stack` for the technology or course. Give the graph-paper effect box exactly two short, uppercase labels that describe a behavior or a measured result. For example, the Rewind Rumble entry in `projects` includes these fields.

```ts
tags: ["RUST PHYSICS", "LOCAL WI-FI"] as const,
capture: {
  src: "/art/cards/rewind-rumble.webp",
  alt: "Hot Seat results and the players on the TV stage",
},
```

Keep the product destination in `page` and the GitHub repository in `repo`. Add a `walkthrough` when the demo requires an invitation. Link each regression to its public issue or PR in `spec.proof`.

Use a short `name` for the deck and `fullTitle` for the dialog. The front and back share a `pitch`. Add a `hook` that gives readers a reason to open the sheet. Keep the sheet under 150 words across `spec.overview`, `approach`, `verified` and `tradeoffs`. Scope measurements to the cases tested.

For a deck-only addition, append to `projectDeck` and leave the featured list alone. Course cards link only to the public course overview. Spread `gios` or `aos` to include the course number, group and private evidence note. Keep coursework free of captures, source code, assignment solutions and private links.

## Prepare the Greed Island front

Supply three aligned, metadata-free WebPs per card in `public/art/deck/`. Keep the original illustration in `<id>.webp`. Paint out the entire foreground subject in `<id>-distant.webp`, including any scenery it obscures. Put a whole-subject matte in the red channel of `<id>-zones.webp` and use blue for enamel highlights. Inspect hair, shoulders and props against the distant layer at both tilt extremes. The two planes translate rigidly. The mask only blends them.

[The frame](../src/scenes/greedFrame.ts) leaves a 524 by 556 window at (38, 120) on a 600 by 925 plate. Set `winCenterY` to the normalized vertical center of the crop. Match the slot, title, rank, description, tags and DH stamp in [CardFront](../src/scenes/CardFront.tsx).

[Deck3dStage](../src/scenes/Deck3dStage.tsx) renders one stack per collection. The meshes share world-space tilt so the ornate backs stay parallel to the stack after a flip. WebGPU retries once after device loss, then uses WebGL2. HTML supplies both faces during loading, when neither renderer works and under reduced motion.

For Home and the catalog, load the fonts in Chromium and composite the frame over the same centered crop at 93% of the source width. Clip the foil rim to rounded corners on a transparent 529 by 816 canvas. Save each product as `public/art/<id>.webp` with Sharp's `.webp({ lossless: true, effort: 6 })`. Check for VP8L, transparent corners, an opaque center and no metadata.

## Fit the reverse

Keep `.card-back` transparent. Clear the fallback background on `.card-face` only when the stack is ready. Put the readable copy and actions on the smoked-glass `.card-print` panel. Keep the flip button clear of the title and every action at least 44 × 44 CSS pixels.

## Prepare an optional product capture

Choose a public demo state. Keep the original outside the repo and record the source version and crop. The current captures came from the approved DER-144 study. These digests identify the exact source bytes embedded in that study.

| Demo | Source and crop in pixels | Source SHA-256 |
| --- | --- | --- |
| [Hot Seat](https://github.com/DerekHertz/RewindRumble/blob/HEAD/docs/screenshots/act3-hot-seat.png) | Full 1280 × 720 | `26fcfe805d30d161830ba51d7e384de44c4ff5cd67e708c49d43675165a23005` |
| [Study room](https://github.com/DerekHertz/after-class/blob/HEAD/docs/media/study-room-current.jpg) | Full 1440 × 900 | `784e9b11088f2c4229021ec1cf1ccb57c6fcdcf747735018ff7f7878842add3c` |
| [Member wishlist](https://github.com/DerekHertz/UnderWraps/blob/HEAD/docs/screenshots/member-list-390.png) | 780 × 616 at (0, 648) of 780 × 2310 | `11d57815dc210ee6b0c18744cfd1e8e940779768a71bb407634922917b096087` |

Run from the repo root in PowerShell. Change the two paths and omit the extraction for an uncropped image. Export just the demo. The deck supplies the frame, text and actions.

```powershell
@'
import sharp from "sharp";
const [source, output] = process.argv.slice(2);
await sharp(source)
  .extract({ left: 0, top: 648, width: 780, height: 616 })
  .webp({ quality: 87, effort: 6, smartSubsample: true })
  .toFile(output);
'@ | node --input-type=module - ./member-list-390.png public/art/cards/under-wraps.webp
```

## Check the deck

Extend [deck](../src/test/deck.test.tsx), [scene](../src/test/scenes.test.tsx) and [motion](../tests/motion.test.mjs) coverage for the new serial, tags, links, capture and wraparound. Run `npm run verify` followed by `npm run test:motion` on the latest build. Follow the [Projects recipe](../.agents/skills/verify-dh-2001/features/projects.md).

Inspect Daylight and Night at 390 × 844, 1440 × 900 and 2858 × 1800. Check transparent corners over `#151634`, title clearance, complete reverse text, decoded images and 44 px actions. Hold to inspect, drag to orbit, tap to exit, swipe, use Enter and Escape, and page repeatedly without moving the pointer. Check reduced motion and confirm the Home fan and catalog images still load.
