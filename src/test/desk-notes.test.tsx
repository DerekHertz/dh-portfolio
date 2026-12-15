// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { DeskNotes } from "../scenes/DeskNotes";

const play = vi.fn();
vi.mock("../system/sound", () => ({ useSound: () => ({ play }) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("rotates silently, restarts after a click and pauses for hover, focus or reduced motion", () => {
  vi.useFakeTimers();
  const motion = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", () => motion);
  function reduce(matches: boolean) {
    motion.matches = matches;
    act(() => {
      motion.dispatchEvent(new Event("change"));
    });
  }
  const { unmount } = render(<DeskNotes />);
  const note = screen.getByRole("button", { name: "Next desk note" });
  function check(ms: number, index: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
    expect(note).toHaveTextContent(index + " / 9 →");
  }
  check(13000, 1);
  reduce(false);
  expect(note.querySelector(".sheet")).toHaveAttribute("aria-live", "off");
  for (let i = 1; i <= 9; i++) check(6500, (i % 9) + 1);
  expect(play).not.toHaveBeenCalled();
  check(6000, 1);
  fireEvent.click(note);
  expect(play).toHaveBeenCalledOnce();
  check(6499, 2);
  check(1, 3);
  fireEvent.pointerEnter(note);
  check(6500, 3);
  fireEvent.focus(note);
  fireEvent.pointerLeave(note);
  check(6500, 3);
  fireEvent.blur(note);
  check(6500, 4);
  reduce(true);
  check(13000, 4);
  fireEvent.click(note);
  check(6500, 5);
  expect(play).toHaveBeenCalledTimes(2);
  reduce(false);
  check(6500, 6);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
