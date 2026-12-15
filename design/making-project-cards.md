# Making project cards

## Register the project

Add the project to [the deck data](../src/content.ts). Keep the three featured products first, followed by GIOS and AOS. Use a stable ID for the illustration. [Deck](../src/scenes/Deck.tsx) derives the serial from the position in the full deck before hiding distant cards. Product badges show DH-001 through DH-003. Course badges show CS 6200 or CS 6210.

Keep `stack` for the technology or course. Give the wave strip exactly two short, uppercase labels that describe a behavior or a measured result. For example, the Rewind Rumble entry in `projects` includes these fields.

```ts
tags: ["RUST PHYSICS", "LOCAL WI-FI"] as const,
capture: {
  src: "/art/cards/rewind-rumble.webp",
  alt: "Hot Seat results and the players on the TV stage",
},
```

Keep the product destination in `page` and the GitHub repository in `repo`. Add a `walkthrough` when the demo requires an invitation. Link each regression to its public issue or PR in `spec.proof`.

Use a short `name` for the deck and `fullTitle` for the dialog. The front and back share a `pitch`. Add a `hook` that gives readers a reason to open the sheet. Keep the sheet under 150 words across `spec.problem`, `decision`, `checked` and `tradeoff`. Scope measurements to the cases tested.

For a deck-only addition, append to `projectDeck` and leave the featured list alone. Course cards link only to the public course overview. Spread `gios` or `aos` to include the course number, group and private evidence note. Keep coursework free of captures, source code, assignment solutions and private links.

## Draw the front

1. Add an illustration in [cardScenes.tsx](../src/scenes/cardScenes.tsx) and register it in `illustrations` under the project ID. Draw in the 445 × 492 window. Keep important shapes away from the rounded corners and the wave at the bottom. Use conceptual diagrams for coursework.
2. Add the ID to `designs` in [CardFront.tsx](../src/scenes/CardFront.tsx). Select the finish and set one font size per `artLines` row. Write one or two complete lines in the deck data. Keep the solid ivory lettering and dark outline clear of the mark and badge at natural glyph widths.
3. Reuse the 529 × 816 acrylic lip, seeded prism pattern, orbit and wave strip. Leave space below the lower title row for its shadow and the orbit. Keep the serial and both tags readable on the smallest card. Use [deck.css](../src/scenes/deck.css) for pointer reflections and reduced motion.

When product fronts change, render the SVGs with their fonts loaded and regenerate the Home and catalog plates in `public/art/` as metadata-free 529 × 816 lossless WebPs with transparent corners. The Projects fronts use native SVG at every pixel density.

## Fit the reverse

Both sides use the same `CardFrame` from [CardFront.tsx](../src/scenes/CardFront.tsx). Pass the same project ID to both sides so the acrylic lip, glass bevel, cracked-diamond foil and glints match. Keep `.card-back` transparent. Position the HTML `.card-face` inside the recessed edge at (42, 53) through (487, 747) in the 529 × 816 frame. Leave the flip button clear of the title and keep every action at least 44 × 44 CSS pixels.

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

Inspect Daylight and Night at 390 × 844, 1440 × 900 and 2858 × 1800. Check transparent corners over `#151634`, title clearance, complete reverse text, decoded images and 44 px actions. Flip a side card, swipe, use Enter and Escape, and page repeatedly without moving the pointer. Check reduced motion and confirm the Home fan and catalog images still load.
