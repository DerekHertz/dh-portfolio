// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, renderHook, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { useLighting } from "../scenes/Lighting";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetModules();
});

it.each([
  { when: "Fuji leads", gojo: 17, fuji: 100, momo: 25, text: "HI 0100" },
  { when: "Momo leads", gojo: 17, fuji: 0, momo: 25, text: "HI 0025" },
  { when: "all cats tie", gojo: 17, fuji: 17, momo: 17, text: "HI 0017" },
  { when: "no cat has scored", gojo: 0, fuji: 0, momo: 0, text: "HI 0000" },
])(
  "labels the shared footer score when $when",
  async ({ gojo, fuji, momo, text }) => {
    const { recordRunnerHi } = await import("../scenes/runnerEngine");
    const { DeskFooter } = await import("../scenes/Desk");
    recordRunnerHi(gojo, "runner");
    recordRunnerHi(fuji, "kneader");
    recordRunnerHi(momo, "guard");

    const { result } = renderHook(() => useLighting(false));
    render(<DeskFooter level={1} lighting={result.current} />);
    expect(screen.getByText(text)).toHaveAttribute(
      "title",
      "Pocket pet high score",
    );
  },
);
