// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import {
  initialRun,
  runnerSpeed,
  runnerMilestones,
  advance,
  jump,
  duck,
  obstacleGap,
  readRunnerHi,
  recordRunnerHi,
  subscribeRunnerHi,
} from "../scenes/runnerEngine";

it("ramps up to a playable cap and leaves a landing window at every speed", () => {
  expect(runnerSpeed(0)).toBeLessThan(runnerSpeed(15000));
  expect(runnerSpeed(15000)).toBeLessThan(runnerSpeed(30000));
  expect(runnerSpeed(60000)).toBe(runnerSpeed(120000));
  for (const elapsed of [0, 15000, 30000, 60000]) {
    const speed = runnerSpeed(elapsed);
    expect(obstacleGap(speed, 0) / speed).toBeGreaterThan(1);
    expect(obstacleGap(speed + 5, 0)).toBeGreaterThan(obstacleGap(speed, 0));
  }
});

it("clamps long frames, prevents double jumps and lands faster on duck", () => {
  const start = jump(initialRun);
  expect(advance(start, 3000)).toEqual(advance(start, 50));
  let air = start;
  for (let i = 0; i < 8; i++) air = advance(air, 50);
  expect(air.y).toBeGreaterThan(20);
  expect(jump(air)).toEqual(air);
  let drop = duck(air);
  expect(drop.ducking).toBe(true);
  for (let i = 0; i < 4; i++) {
    air = advance(air, 50);
    drop = advance(drop, 50);
  }
  expect(drop.y).toBe(0);
  expect(air.y).toBeGreaterThan(0);
  for (let i = 0; i < 7; i++) air = advance(air, 50);
  expect(air.y).toBe(0);
});

it("stops on impact and lets a timed jump clear every box through the cap", () => {
  let run = initialRun;
  for (let i = 0; i < 60; i++) run = advance(run, 50);
  expect(run.over).toBe(true);
  expect(advance(run, 50)).toEqual(run);
  run = initialRun;
  for (let i = 0; i < 1400; i++) {
    if (run.box > 25 && run.box < 15 + runnerSpeed(run.elapsed) * 0.42)
      run = jump(run);
    run = advance(run, 50);
  }
  expect(run.elapsed).toBe(70000);
  expect(run.over).toBe(false);
  expect(run.score).toBeGreaterThan(1000);
});

it("increments the level count only when crossing each hundred points", () => {
  expect([0, 99, 100, 101, 199, 200, 202].map(runnerMilestones)).toEqual([
    0, 0, 1, 1, 1, 2, 2,
  ]);
});

it("publishes records once, persists them and tolerates blocked storage", async () => {
  const notify = vi.fn();
  const stop = subscribeRunnerHi(notify);
  recordRunnerHi(78);
  recordRunnerHi(45);
  expect(notify).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem("dh-2001:runner-hi")).toBe("78");
  stop();
  vi.resetModules();
  expect((await import("../scenes/runnerEngine")).readRunnerHi()).toBe(78);
  vi.stubGlobal("localStorage", {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  });
  try {
    vi.resetModules();
    const blocked = await import("../scenes/runnerEngine");
    expect(blocked.readRunnerHi()).toBe(0);
    blocked.recordRunnerHi(97);
    expect(blocked.readRunnerHi()).toBe(97);
    expect(readRunnerHi()).toBe(78);
  } finally {
    vi.unstubAllGlobals();
  }
});
