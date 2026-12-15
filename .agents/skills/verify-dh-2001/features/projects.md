# Projects

Enter through Open projects on Home, Projects in Main, See my projects on About, Project cards in catalog Objects, `go("projects")` and `go("arcade")`.

## P1. Browse

Click `button("Next project")`. Keep focus in the Project cards region for ArrowRight and ArrowLeft. Cycle through the deck and try Previous project. At phone width swipe left then right using Chromium touch input. Mouse dragging won’t exercise touch.

## P2. Flip

Click `button(/^flip card$/i)`. Tab through the links and inspect hrefs. Press Escape. On Rewind Rumble use `button("After Class").press("Enter")` or click its exposed edge. Try Flip back, the center card and Show front.

Inspect each back at phone width. Look for focus outlines touching the title or summary. With reduced motion, hold the pointer over the card and watch for movement.

## P3. Inspect

Open `button(/hardware spec sheet/i)` on the front. On the back use `role("region", name + " details").getByRole("button", { name: /hardware spec sheet/i })`.

Review each product’s evidence against its source. Select `role("tab", "Inspect Proof")`, inspect the cyan highlight, press ArrowLeft and close. Compare course copy with the public course overview. Try the [spine](README.md#shared-checks) on long and short panels.
