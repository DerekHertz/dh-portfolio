import { expect, it } from "vitest";
import { stepCharmSpring } from "../scenes/useCharmPhysics";

it("swings through rest, damps out and tracks elapsed time across refresh rates", () => {
  const start = { angle: 0, velocity: 100 };
  const run = (hz: number, seconds: number) => {
    let s = start;
    for (let i = 0; i < hz * seconds; i++) s = stepCharmSpring(s, 1 / hz);
    return s;
  };
  expect(run(60, 0.1).angle).toBeGreaterThan(0);
  expect(run(60, 0.4).angle).toBeLessThan(0);
  expect(run(30, 0.4).angle).toBeCloseTo(run(120, 0.4).angle, 5);
  expect(run(60, 4).angle).toBeCloseTo(0, 4);
  expect(run(60, 4).velocity).toBeCloseTo(0, 3);
});
