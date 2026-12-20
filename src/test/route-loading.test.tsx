// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import type { OutputChunk } from "rollup";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { App } from "../App";
import { Deck } from "../scenes/Deck";
import { Contact } from "../scenes/Contact";
import {
  decodeAsset,
  promoteRoute,
  routeIntent,
  scheduleIdle,
} from "../scenes/sceneAssets";

afterEach(() => {
  cleanup();
  promoteRoute("system", false);
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

function trackImages(decode = vi.fn(() => Promise.resolve())) {
  const started: [string, string][] = [];
  vi.stubGlobal(
    "Image",
    class {
      fetchPriority = "";
      set src(url: string) {
        started.push([new URL(url).pathname, this.fetchPriority]);
      }
      decode = decode;
    },
  );
  return started;
}

it("promotes the same absolute request and releases a failed decode for retry", async () => {
  const decode = vi
    .fn(() => Promise.resolve())
    .mockRejectedValueOnce(new Error("offline"));
  const started = trackImages(decode);
  const first = decodeAsset("/art/slider.webp", "low");
  expect(decodeAsset(location.origin + "/art/slider.webp", "high")).toBe(first);
  await first;
  routeIntent("contact").onFocus();
  routeIntent("contact").onPointerDown();
  expect(started).toEqual([
    ["/art/slider.webp", "low"],
    ["/art/slider.webp", "high"],
    ["/art/keyboard.webp", "high"],
  ]);
});

it("leaves responsive Home images to the browser", () => {
  const started = trackImages();
  promoteRoute("home", false);
  expect(started).toEqual([["/art/satin.webp", "high"]]);
});

it("waits for load and 2500 quiet milliseconds before requesting idle time", () => {
  vi.useFakeTimers();
  vi.spyOn(document, "readyState", "get").mockReturnValue("interactive");
  const idle = vi.fn(() => 7);
  vi.stubGlobal("requestIdleCallback", idle);
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  scheduleIdle("home");
  vi.advanceTimersByTime(3000);
  expect(idle).not.toHaveBeenCalled();
  window.dispatchEvent(new Event("load"));
  vi.advanceTimersByTime(2499);
  expect(idle).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(idle).toHaveBeenCalledOnce();
});

it("warms one idle plate at a time and ignores completion after another intent", async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  const started = trackImages(
    vi
      .fn(() => Promise.resolve())
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      ),
  );
  scheduleIdle("home");
  await vi.runAllTimersAsync();
  expect(started).toEqual([["/art/slider.webp", "low"]]);
  routeIntent("about").onPointerEnter();
  finish();
  await vi.runAllTimersAsync();
  expect(started).toEqual([
    ["/art/slider.webp", "low"],
    ["/art/camera.webp", "high"],
  ]);
});

it("cancels queued idle work and only requests the active desk light", async () => {
  vi.useFakeTimers();
  const started = trackImages();
  const cancel = vi.fn();
  vi.stubGlobal("requestIdleCallback", () => 7);
  vi.stubGlobal("cancelIdleCallback", cancel);
  scheduleIdle("home");
  await vi.runAllTimersAsync();
  promoteRoute("projects", true);
  expect(cancel).toHaveBeenCalledWith(7);
  expect(started).toEqual([["/art/night.webp", "high"]]);
});

it("pauses idle work in a hidden tab and resumes on visibility", async () => {
  vi.useFakeTimers();
  const started = trackImages();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  scheduleIdle("home");
  await vi.runAllTimersAsync();
  expect(started).toEqual([]);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.runAllTimersAsync();
  expect(started).toEqual([
    ["/art/slider.webp", "low"],
    ["/art/keyboard.webp", "low"],
  ]);
});

it.each([
  { saveData: true },
  { effectiveType: "slow-2g" },
  { effectiveType: "2g" },
])("does not speculate on %o", async (connection) => {
  vi.useFakeTimers();
  const started = trackImages();
  vi.stubGlobal("navigator", { connection });
  scheduleIdle("home");
  await vi.runAllTimersAsync();
  expect(started).toEqual([]);
});

it("warms only the first art, distant plane and mask on Projects intent", () => {
  const started = trackImages();
  routeIntent("projects").onFocus();
  expect(started).toEqual([
    ["/art/deck/RewindRumble.webp", "high"],
    ["/art/deck/RewindRumble-distant.webp", "high"],
    ["/art/deck/RewindRumble-zones.webp", "high"],
  ]);
});

it.each([
  ["Independent Projects", 3, 3],
  ["OMSCS Coursework", 7, 5],
] as const)(
  "keeps only visible %s plates through wraparound",
  (name, count, visible) => {
    const { container } = render(<Deck />);
    fireEvent.click(screen.getByRole("tab", { name }));
    const seen = new Set<string>();
    for (const direction of ["Next", "Previous"]) {
      const step = screen.getByRole("button", { name: direction + " project" });
      for (let i = 0; i < count; i++) {
        const fronts = container.querySelectorAll(
          ".card-front > img.card-plate",
        );
        expect(fronts).toHaveLength(visible);
        expect(container.querySelectorAll(".tagline span")).toHaveLength(10);
        expect(container.querySelectorAll(".front-hook span")).toHaveLength(10);
        for (const front of fronts) {
          const active = front.closest('[data-offset="0"]');
          expect(front).toHaveAttribute(
            "fetchpriority",
            active ? "high" : "low",
          );
          expect(front).toHaveAttribute("decoding", active ? "sync" : "async");
          expect(front.closest("[hidden]")).toBeNull();
          const id = front
            .closest(".trading-card")
            ?.getAttribute("data-project");
          expect(front).toHaveAttribute("src", "/art/deck/" + id + ".webp");
          expect(front).toHaveAttribute(
            "srcset",
            `/art/deck/${id}-360.webp 360w, /art/deck/${id}.webp 600w`,
          );
          expect(front.parentElement?.querySelector(".card-rim")).toBeTruthy();
        }
        seen.add(
          container
            .querySelector('[data-offset="0"]')!
            .getAttribute("data-project")!,
        );
        fireEvent.click(step);
      }
    }
    expect(seen.size).toBe(count);
  },
);

it("mounts only the flipped capture immediately and restores spec sheet focus", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const { container } = render(<Deck />);
  const captures = () => container.querySelectorAll('img[src^="/art/cards/"]');
  expect(captures()).toHaveLength(0);
  expect(container.querySelector(".card-back > svg")).toBeNull();
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "After Class" }));
  expect(captures()).toHaveLength(1);
  expect(captures()[0]).toHaveAttribute("width", "1440");
  expect(captures()[0]).toHaveAttribute("height", "900");
  const back = within(
    screen.getByRole("region", { name: "After Class details" }),
  );
  expect(back.getByRole("button", { name: "Flip back" })).toHaveFocus();
  const trigger = back.getByRole("button", { name: "Hardware Spec Sheet" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(await screen.findByRole("dialog")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(trigger).toHaveFocus();
});

it("reserves both open phone plates and requests the lock portrait only on close", () => {
  const { container } = render(<Contact />);
  for (const plate of ["slider", "keyboard"]) {
    const image = container.querySelector<HTMLImageElement>(
      'img[src="/art/' + plate + '.webp"]',
    );
    expect(image).toHaveAttribute("width", "1254");
    expect(image).toHaveAttribute("height", "627");
    // jsdom ignores the HTML height hint. Chromium needs an explicit override.
    expect(image?.style.height).toBe("auto");
  }
  expect(container.querySelector('img[src="/art/portrait.webp"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Close keyboard" }));
  expect(screen.getByAltText("Momo on the lock screen")).toBeVisible();
});

it("loads the catalog only on #system and focuses its heading once resolved", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.stubGlobal("scrollTo", vi.fn());
  const loaded = vi.fn();
  vi.doMock("../system/System", async (importOriginal) => {
    loaded();
    return importOriginal();
  });
  try {
    history.replaceState(null, "", "/#arcade");
    render(<App />);
    const stage = document.querySelector(".scene-stage");
    for (const hash of ["desktop", "resume", "contact", "home"]) {
      history.replaceState(null, "", "/#" + hash);
      fireEvent(window, new HashChangeEvent("hashchange"));
      await waitFor(() =>
        expect(document.querySelector(".scene-stage")).toHaveAttribute(
          "data-focus",
          hash === "desktop" ? "about" : hash,
        ),
      );
      expect(document.querySelector(".scene-stage")).toBe(stage);
      expect(document.querySelector("main h1")).toHaveFocus();
    }
    expect(loaded).not.toHaveBeenCalled();
    history.replaceState(null, "", "/#system");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(
      await screen.findByRole("heading", { name: "Design system" }),
    ).toHaveFocus();
    expect(loaded).toHaveBeenCalledTimes(1);
  } finally {
    vi.doUnmock("../system/System");
  }
});

it("discards a superseded transition before it can mount another route", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("no-preference"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const snapshots: Array<() => void> = [];
  const transition = vi.fn((update: () => void) => {
    snapshots.push(update);
    return { ready: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: transition,
  });
  try {
    render(<App />);
    for (const hash of ["projects", "contact"]) {
      history.replaceState(null, "", "/#" + hash);
      await act(async () => {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    }
    expect(snapshots).toHaveLength(2);
    act(snapshots[0]);
    expect(document.querySelector("main")).toHaveClass("home");
    act(snapshots[1]);
    expect(document.querySelector("main")).toHaveClass("contact");
    expect(document.querySelector("main h1")).toHaveFocus();
  } finally {
    Reflect.deleteProperty(document, "startViewTransition");
  }
});

it("builds System and DeskSample together outside the public entry", () => {
  // esbuild needs Node's typed arrays, outside the jsdom realm.
  const output = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import { build } from "vite";
    const { output } = await build({ build: { write: false }, logLevel: "silent" });
    const chunks = output.filter(item => item.type === "chunk");
    process.stdout.write(JSON.stringify(chunks, [
      "facadeModuleId", "fileName", "isDynamicEntry", "isEntry",
      "moduleIds", "imports", "dynamicImports"
    ]));
  `,
    ],
    { encoding: "utf8" },
  );
  const chunks: OutputChunk[] = JSON.parse(output);
  const catalog = chunks.find((chunk) =>
    chunk.facadeModuleId?.endsWith("/system/System.tsx"),
  );
  expect(catalog?.isDynamicEntry).toBe(true);
  expect(
    catalog?.moduleIds.some((id) => id.endsWith("/scenes/DeskSample.tsx")),
  ).toBe(true);
  const entry = chunks.find((chunk) => chunk.isEntry)!;
  const initial = new Set<string>();
  function visit(chunk: OutputChunk) {
    if (initial.has(chunk.fileName)) return;
    initial.add(chunk.fileName);
    for (const name of chunk.imports)
      visit(chunks.find((item) => item.fileName === name)!);
  }
  visit(entry);
  for (const scene of [
    "Pocket",
    "Deck",
    "Profile",
    "Contact",
    "Harbor",
    "CatPcb",
    "SpecSheet",
    "System",
  ]) {
    const chunk = chunks.find((c) =>
      c.moduleIds.some((id) => id.endsWith(`/${scene}.tsx`)),
    );
    expect(chunk?.isDynamicEntry, scene).toBe(true);
    expect(initial.has(chunk!.fileName)).toBe(false);
  }
  expect(entry.imports).not.toContain(catalog!.fileName);
  expect(entry.dynamicImports).toContain(catalog!.fileName);
}, 60000);
