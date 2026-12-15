import { expect, it } from "vitest";
import { resolveFidelityTier } from "../scenes/useFidelityTier";

const desktop = {
  width: 1440,
  dpr: 3,
  coarsePointer: false,
  reducedMotion: false,
  pageHidden: false,
};

it.each([
  [390, false, "mobile", 1.25],
  [700, false, "mobile", 1.25],
  [701, false, "desktop", 1.5],
  [1440, true, "desktop", 1.25],
  [1799, false, "desktop", 1.5],
  [1800, false, "ultrawide", 1.5],
] as const)(
  "adapts at %ipx with coarse pointer %s",
  (width, coarsePointer, tier, shaderDpr) => {
    expect(
      resolveFidelityTier({ ...desktop, width, coarsePointer }),
    ).toMatchObject({
      tier,
      shaderDpr,
      enablePointerTracking: false,
      enableAmbientShaders: true,
    });
  },
);

it.each(["reducedMotion", "pageHidden"] as const)(
  "pauses light and tracking for %s",
  (flag) => {
    expect(
      resolveFidelityTier({ ...desktop, dpr: 1, [flag]: true }),
    ).toMatchObject({
      [flag]: true,
      shaderDpr: 1,
      enableAmbientShaders: false,
      enablePointerTracking: false,
    });
  },
);
