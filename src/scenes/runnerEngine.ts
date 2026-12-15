import { readGameHi, saveGameHi, type Game } from "./catGames";

// Coordinates are hundredths of the LCD width, with y measured up from the track.
export const initialRun = {
  game: "runner" as const,
  elapsed: 0,
  distance: 0,
  score: 0,
  box: 112,
  cleared: 0,
  y: 0,
  velocity: 0,
  ducking: false,
  duckUntil: 0,
  over: false,
};
type Run = typeof initialRun;

export function runnerSpeed(elapsedMs: number) {
  return 48 + Math.min(48, elapsedMs / 1000);
}

export function runnerMilestones(score: number) {
  return Math.floor(score / 100);
}

export function obstacleGap(speed: number, cleared: number) {
  return 96 + speed * 0.4 + [0, 19, 6, 28, 12][cleared % 5];
}

export function jump(run: Run) {
  if (run.over) return initialRun;
  if (run.y || run.velocity) return run;
  return { ...run, velocity: 120, ducking: false, duckUntil: 0 };
}

export function duck(run: Run) {
  if (run.over) return run;
  return {
    ...run,
    velocity: -160,
    ducking: true,
    duckUntil: run.elapsed + 300,
  };
}

export function advance(run: Run, dtMs: number): Run {
  if (run.over) return run;
  const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
  const elapsed = run.elapsed + dt * 1000;
  const speed = runnerSpeed(elapsed);
  const distance = run.distance + speed * dt;
  const velocity = run.velocity - 288 * dt;
  const y = Math.max(0, run.y + ((velocity + run.velocity) * dt) / 2);
  let box = run.box - speed * dt;
  let cleared = run.cleared;
  if (box < -13) {
    box += obstacleGap(speed, cleared++);
  }
  // Ignore ears, tail and the two outer pixels of the cardboard box.
  const over = box + 2 < 27 && box + 11 > 15 && y < 10;
  return {
    ...run,
    elapsed,
    distance,
    score: Math.floor(distance * 0.75),
    box,
    cleared,
    y,
    velocity: y ? velocity : 0,
    ducking: elapsed < run.duckUntil,
    over,
  };
}

const listeners = new Set<() => void>();

export function readRunnerHi() {
  return Math.max(
    readGameHi("runner"),
    readGameHi("kneader"),
    readGameHi("guard"),
  );
}

export function subscribeRunnerHi(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function recordRunnerHi(score: number, game: Game = "runner") {
  if (saveGameHi(game, score)) listeners.forEach((listener) => listener());
}
