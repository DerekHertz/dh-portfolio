import sharp from "sharp";
import { expect, it } from "vitest";

it("lets the desk show between the Pocket shell, red braid and gold collar", async () => {
  const { data, info } = await sharp("public/art/pocket-shell.webp")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
  // Sample the opening from the knot to the narrow tip and inside the chain loop.
  for (const [x, y] of [
    [669, 298],
    [688, 332],
    [704, 356],
    [703, 382],
    [754, 402],
  ]) {
    expect(alpha(x, y), `at (${x}, ${y})`).toBe(0);
  }
  for (const [x, y] of [
    [656, 309],
    [706, 302],
    [727, 341],
  ]) {
    expect(alpha(x, y)).toBe(255);
  }
});
