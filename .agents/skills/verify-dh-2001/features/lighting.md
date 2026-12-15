# Weather and lighting

Try every public page with the default simulated forecast. Repeat W1 with `{ offline: true }`. Report the real API and Berkeley calendar separately.

## W1. Forecast

Click `button(/Berkeley weather/)`. Compare the readout to the [fixture](../drive.mjs). Close and inspect the desk and pet screen, including the fallback after a failed request.

## W2. Preview

Use `role("combobox", "Weather").selectOption("fog")`. Set Light to Day and Season to Spring. Compare the desk and LCD for each sky. Set snow and Night, close, click Open projects and restore Live. Recheck Home.

## W3. Projection and recovery

Compare clear, rain and snow in both lights. Watch foliage and window shadows. Inspect pane edges, embroidery and LCD particles with and without reduced motion.

Run the following inside `drive`. While the context is lost, try the controls and inspect the underlying desk.

```js
const canvas = page.locator(".optical-light canvas[data-ready]");
await canvas.waitFor();
const ext = await canvas.evaluateHandle(c =>
  c.getContext("webgl2").getExtension("WEBGL_lose_context"));
await ext.evaluate(e => e.loseContext());
await canvas.waitFor({ state: "hidden" });
await record("CSS fallback");
await ext.evaluate(e => e.restoreContext());
await canvas.waitFor();
await record("Restored projection");
```

Run `npm run test:motion` against the current build.
