# Pocket verification map

Start with [Launch and Doctor](../SKILL.md). Use default desktop settings, then `{ mobile: true, reduced: true }` for touch at 390 × 844. Pass `{ offline: true }` to abort the forecast.

[Home and Pocket](home.md) · [Projects](projects.md) · [About](about.md) · [Résumé](resume.md) · [Contact](contact.md) · [Weather](lighting.md) · [Design system](system.md)

## Driving a journey

Run every listed entry for the feature you claim. Await each action inside `drive`. Use exact names or regular expressions with `button`, `link` and `role`. Scope duplicates, for example `role("navigation", "Main").getByRole("link", { name: "About" })`. Use `link("Derek Hertzell home")` for the logo. Reset with `page.reload()`.

Call `record("Next photo → From lab to laptop")` or equivalent after each result. Report skipped paths and unmet preconditions. Inspect external hrefs without opening them.

## Shared checks

Inspect navigation in Day and Night across all pages at 390 × 844, 701 × 900, 1440 × 900 and 2858 × 1800. Watch the labels as the camera moves.

Compare plush, Under the Hood, Visitors Log, weather and Spec Sheet dialogs with the [materials guide](../../../../design/README.md). Check background blur, edges, focus clearance and Close access. Press End inside an overflowing panel, inspect the fade, click near the top of the spine and drag down. Switch tabs and resize to 390 × 480. Check the thumb on long and short content. Close and inspect focus.
