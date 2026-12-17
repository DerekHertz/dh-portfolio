// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import {
  advanceCatGame,
  initialDough,
  initialGuard,
  knead,
  swat,
  beatMs,
  guardTempo,
  stepMs,
  type Dough,
} from "../scenes/catGames";
import { App } from "../App";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const button = (name: string) => screen.getByRole("button", { name });
const press = (key: string) => fireEvent.keyDown(window, { key });
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));

function openGame(cat: string) {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("offline")));
  window.scrollTo = vi.fn();
  render(<App />);
  fireEvent.click(button("Meet " + cat));
  expect(document.querySelector(".lcd")).not.toHaveAttribute("data-game");
  fireEvent.click(button("Play"));
}

function play(cat: string) {
  openGame(cat);
  fireEvent.click(button("Start"));
}

it.each([
  ["Gojo", "Harbor Jump", "Jump on LCD", "ArrowUp"],
  ["Fuji", "Dough Kneader", "Left Paw on LCD", "a"],
  ["Momo", "Guard Main", "Lane 2 on LCD", "a"],
])(
  "pauses %s during both guides and remembers Start until unmount",
  (cat, title, field, key) => {
    vi.useFakeTimers();
    openGame(cat);
    expect(screen.getByText(title)).toBeVisible();
    expect(button("Start")).toHaveFocus();
    press(key);
    tick(16000);
    expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0000");
    expect(screen.queryByText("GAME OVER")).toBeNull();
    press("Escape");
    expect(button("Play")).toHaveFocus();
    fireEvent.click(button("Play"));
    expect(button("Start")).toHaveFocus();
    press("Enter");
    expect(button(field)).toHaveFocus();
    expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0000");
    tick(500);
    const score = screen.getByText("SCORE").textContent;
    fireEvent.click(button("How to play"));
    expect(button("Resume")).toHaveFocus();
    press(key);
    tick(16000);
    press("Escape");
    expect(button(field)).toHaveFocus();
    expect(screen.getByText("SCORE").textContent).toBe(score);
    expect(screen.queryByText("GAME OVER")).toBeNull();
    if (cat === "Gojo")
      expect(document.querySelector(".runner-cat")).toHaveAttribute(
        "data-pose",
        "run",
      );
    fireEvent.click(button("How to play"));
    press(" ");
    expect(button(field)).toHaveFocus();
    fireEvent.click(button("Exit"));
    fireEvent.click(button("Play"));
    expect(button(field)).toHaveFocus();
  },
);

it("kneads with shell, keys and touch, awards one level per loaf and restores Play", () => {
  vi.useFakeTimers();
  play("Fuji");
  expect(document.querySelector(".device .lcd")).toHaveAttribute(
    "data-game",
    "kneader",
  );
  fireEvent.click(button("Left Paw"));
  press("d");
  press("ArrowLeft");
  fireEvent.click(button("Right Paw"));
  fireEvent.click(button("Bake on LCD"));
  expect(screen.getByText("LV. 04")).toBeVisible();
  expect(screen.getByText("HI 0100")).toBeVisible();
  tick(300);
  expect(screen.getByText("LV. 04")).toBeVisible();
  fireEvent.click(button("Exit"));
  expect(button("Play")).toHaveFocus();
});

it("leaves Enter to the focused Projects link after game over", async () => {
  play("Fuji");
  const user = userEvent.setup();
  const bake = button("Bake");
  for (let i = 0; i < 3; i++) fireEvent.click(bake);
  expect(screen.getByText("GAME OVER")).toBeVisible();
  const projects = screen.getByRole("link", { name: "Projects" });
  const navigate = vi.fn((event: Event) => event.preventDefault());
  projects.addEventListener("click", navigate);
  projects.focus();
  await user.keyboard("{Enter}");
  expect(navigate).toHaveBeenCalledOnce();
  expect(screen.getByText("GAME OVER")).toBeVisible();
});

it("activates the focused Left Paw once with Space without baking", async () => {
  play("Fuji");
  const user = userEvent.setup();
  button("Left Paw").focus();
  await user.keyboard(" ");
  expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0005");
  expect(screen.getByLabelText("3 hearts")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(button("Play")).toHaveFocus();
});

it("follows Fuji's changing LCD prompt once per Space or Enter", async () => {
  play("Fuji");
  const user = userEvent.setup();
  expect(button("Left Paw on LCD")).toHaveFocus();
  await user.keyboard(" ");
  expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0005");
  expect(screen.getByLabelText("3 hearts")).toBeVisible();
  expect(button("Right Paw on LCD")).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0010");
  expect(screen.getByLabelText("3 hearts")).toBeVisible();
});

it.each([" ", "Enter"])("swats Momo's focused lane on %j keydown", (key) => {
  play("Momo");
  const first = button("Lane 1 on LCD");
  first.focus();
  fireEvent.keyDown(first, { key });
  expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0025");
  expect(screen.queryByLabelText("bug in lane 1")).toBeNull();
});

it.each(["Fuji", "Momo", "Gojo"])("retries %s from the blank desk", (cat) => {
  vi.useFakeTimers();
  play(cat);
  for (const key of ["Enter", " "]) {
    tick(15000);
    expect(screen.getByText("GAME OVER")).toBeVisible();
    button("Retry on LCD").blur();
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(document.body, { key });
    expect(screen.queryByText("GAME OVER")).toBeNull();
    expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0000");
  }
});

it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])(
  "ignores %s on shortcuts and shell and LCD clicks",
  (modifier) => {
    play("Fuji");
    const held = { [modifier]: true };
    const lcd = button("Left Paw on LCD");
    for (const control of [lcd, button("Left Paw")]) {
      for (const key of [" ", "Enter"])
        expect(fireEvent.keyDown(control, { key, ...held })).toBe(false);
    }
    fireEvent.click(button("Left Paw"), held);
    fireEvent.click(lcd, held);
    expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0000");
    expect(screen.getByLabelText("3 hearts")).toBeVisible();
    fireEvent.click(lcd);
    expect(screen.getByText("SCORE")).toHaveTextContent("SCORE0005");
  },
);

it("keeps Momo on the selected lane until the next swat", () => {
  vi.useFakeTimers();
  play("Momo");
  const patrol = document.querySelector<HTMLElement>(".patrol")!;
  const cat = patrol.querySelector(".pixel-cat");
  function expectLane(lane: number, facing: number, swat?: string) {
    expect(patrol).toHaveAttribute("data-lane", String(lane));
    expect(patrol.style.getPropertyValue("--lane-x")).toBe(
      [100 / 6, 50, 500 / 6][lane] + "%",
    );
    expect(patrol.style.getPropertyValue("--facing")).toBe(String(facing));
    expect(patrol.querySelector(".pixel-cat")).toBe(cat);
    expect(patrol.querySelector(".patrol-cat")?.getAttribute("data-swat")).toBe(
      swat ?? null,
    );
    const active = document.querySelectorAll(".guard-line span[data-active]");
    expect(active).toHaveLength(1);
    expect(active[0].textContent).toBe(["◀", "♥", "▶"][lane]);
  }
  expectLane(1, 1);
  tick(350);
  expectLane(1, 1);
  press("ArrowLeft");
  expectLane(0, 1, "a");
  press("a");
  expectLane(0, 1, "b");
  press("ArrowRight");
  expectLane(2, -1, "a");
  tick(200);
  fireEvent.click(button("How to play"));
  press("s");
  tick(5000);
  expectLane(2, -1, "a");
  fireEvent.click(button("Resume"));
  press("ArrowDown");
  expectLane(1, 1, "b");
  press("d");
  expectLane(2, -1, "a");
  press("s");
  expectLane(1, 1, "b");
  press(" ");
  expectLane(1, 1, "a");
  for (const [suffix, first, second] of [
    ["", "b", "a"],
    [" on LCD", "a", "b"],
  ]) {
    fireEvent.click(button("Lane 1" + suffix));
    expectLane(0, 1, first);
    fireEvent.click(button("Lane 3" + suffix));
    expectLane(2, -1, second);
    fireEvent.click(button("Lane 2" + suffix));
    expectLane(1, 1, first);
  }
});

it("guards lanes, pauses under dialogs, ignores editing and retries on Enter", () => {
  vi.useFakeTimers();
  play("Momo");
  expect(document.querySelector(".device .lcd")).toHaveAttribute(
    "data-game",
    "guard",
  );
  const dialog = document.body.appendChild(document.createElement("dialog"));
  dialog.open = true;
  tick(5000);
  expect(press("Escape")).toBe(true);
  dialog.remove();
  const input = document.body.appendChild(document.createElement("textarea"));
  input.focus();
  expect(press("a")).toBe(true);
  input.remove();
  fireEvent.click(button("Lane 1"));
  expect(document.querySelector(".runner-hud")).toHaveTextContent(
    "SCORE0025HI0025",
  );
  tick(1700);
  press("ArrowRight");
  expect(screen.getByText("GAME OVER")).toBeVisible();
  press("Enter");
  expect(screen.queryByText("GAME OVER")).toBeNull();
  tick(4000);
  fireEvent.click(button("Retry on LCD"));
  expect(screen.queryByText("GAME OVER")).toBeNull();
  fireEvent.click(button("Lane 1 on LCD"));
  tick(3100);
  press("s");
  expect(document.querySelector(".runner-hud")).toHaveTextContent("SCORE0050");
  press("Escape");
  expect(button("Play")).toHaveFocus();
});

function ready() {
  return ([0, 2, 0, 2] as const).reduce<Dough>(knead, initialDough);
}

it("rewards precise folds, shortens the beat and charges for missed timing", () => {
  const proof = ready();
  const timed = advanceCatGame(proof, 960 / stepMs) as Dough;
  const loaf = knead(timed, 1);
  expect(loaf).toMatchObject({ loaves: 1, score: 120, hearts: 3 });
  expect(beatMs(initialDough)).toBe(2400);
  expect(beatMs(loaf)).toBe(2340);
  expect(beatMs({ ...loaf, loaves: 30 })).toBe(1100);
  for (const elapsed of [480, 1440])
    expect(knead({ ...proof, elapsed }, 1).score).toBe(120);
  expect(knead({ ...proof, elapsed: 2040 }, 1).score).toBe(100);
  expect(knead(advanceCatGame(proof, 205) as Dough, 1)).toMatchObject({
    hearts: 2,
    loaves: 0,
  });
  for (const hearts of [3, 2, 1])
    expect(advanceCatGame({ ...proof, hearts }, 240)).toMatchObject({
      hearts: hearts - 1,
      over: hearts === 1,
      strokes: 0,
      elapsed: 0,
    });
  const missed = knead(knead(knead(initialDough, 1), 2), 2);
  expect(missed.over).toBe(true);
  expect(knead(missed, 1)).toEqual(initialDough);
  expect(advanceCatGame(initialDough, 1440).over).toBe(true);
});

it("moves and turns only on swats and resets on retry", () => {
  expect(initialGuard).toMatchObject({ lastLane: 1, facing: 1, swats: 0 });
  let guard = initialGuard;
  for (const [lane, facing, swats] of [
    [0, 1, 1],
    [2, -1, 2],
    [2, -1, 3],
    [1, 1, 4],
  ] as const) {
    guard = swat(guard, lane);
    const pose = { lastLane: lane, facing, swats };
    expect(guard).toMatchObject(pose);
    expect(advanceCatGame(guard, 150)).toMatchObject(pose);
  }
  const over = swat(advanceCatGame(guard, 150) as typeof guard, 2);
  expect(over).toMatchObject({ over: true, lastLane: 2, facing: -1, swats: 5 });
  expect(swat(over, 1)).toEqual(initialGuard);
});

it("resolves drops in fixed steps, protects checks and accelerates after scoring", () => {
  const advance = (steps: number) =>
    advanceCatGame(initialGuard, steps) as typeof initialGuard;
  expect(advance(350)).toEqual(advanceCatGame(advance(120), 230));
  expect(advance(359).over).toBe(false);
  expect(advance(360).over).toBe(true);
  expect(swat(advance(150), 2).over).toBe(true);
  expect(swat(advance(150), 1).score).toBe(0);
  const clear = swat(advance(150), 0);
  const passed = advanceCatGame(clear, 350);
  expect(passed).toMatchObject({ score: 35, over: false });
  expect(guardTempo(passed.score)).toBeGreaterThan(guardTempo(0));
  expect(swat(advance(360), 1)).toEqual(initialGuard);
});

it("restores separate game records and publishes the maximum with storage blocked", async () => {
  localStorage.clear();
  localStorage.setItem("dh-2001:guard-hi", "180");
  vi.resetModules();
  const engine = await import("../scenes/runnerEngine");
  engine.recordRunnerHi(75, "kneader");
  expect(localStorage.getItem("dh-2001:kneader-hi")).toBe("75");
  expect(engine.readRunnerHi()).toBe(180);
  vi.stubGlobal("localStorage", {
    getItem() {
      throw Error("blocked");
    },
    setItem() {
      throw Error("blocked");
    },
  });
  vi.resetModules();
  const blocked = await import("../scenes/runnerEngine");
  const { readGameHi } = await import("../scenes/catGames");
  const notify = vi.fn();
  const stop = blocked.subscribeRunnerHi(notify);
  blocked.recordRunnerHi(250, "guard");
  blocked.recordRunnerHi(40, "kneader");
  blocked.recordRunnerHi(10, "kneader");
  expect(notify).toHaveBeenCalledTimes(2);
  expect(blocked.readRunnerHi()).toBe(250);
  expect(readGameHi("kneader")).toBe(40);
  expect(readGameHi("runner")).toBe(0);
  stop();
});
