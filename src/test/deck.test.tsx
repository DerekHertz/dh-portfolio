// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { useEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { DeskTitle } from "../scenes/Desk";
import { Deck } from "../scenes/Deck";
import Deck3dStage from "../scenes/Deck3dStage";
import {
  acquireWebGpu,
  warmDeckBlobs,
  warmDeckStage,
} from "../scenes/deck3dEngine";
import {
  createGreedBackBitmap,
  createGreedFrontBitmap,
} from "../scenes/greedFrame";
import { projectDeck } from "../content";

afterEach(cleanup);

it("prints the collector serial, rank stamp and cat crest on the fallback front", () => {
  const { container } = render(<Deck />);
  const front = container.querySelector('.card-front[aria-pressed="true"]')!;
  const card = projectDeck[0];
  expect(front.querySelector(".card-number small")).toHaveTextContent("No.");
  const stamp = front.querySelector(".card-effect-head .card-stamp");
  expect(stamp).toHaveTextContent(`${card.rank} · DH-2001`);
  expect(stamp).toHaveStyle({ color: card.rankColors[0] });
  expect(front.querySelector(".card-tags svg.card-crest")).toHaveTextContent(
    "DH",
  );
  expect(container.querySelector(".card-back > svg")).toBeNull();
  expect(readFileSync("src/scenes/deck.css", "utf8")).toMatch(
    /\.card-number small\s*\{[^}]*text-transform:\s*none/,
  );
});

it("warms all textures in parallel and retries only failed downloads", async () => {
  const cards = projectDeck.slice(0, 3);
  const urls = cards.flatMap(({ id }) =>
    ["", "-distant", "-zones"].map((suffix) => `/art/deck/${id}${suffix}.webp`),
  );
  let release!: () => void;
  const pending = new Promise<void>((resolve) => (release = resolve));
  const fetch = vi.fn(async (url: string) => {
    await pending;
    if (url === urls[0]) throw new TypeError("offline");
    if (url === urls[1]) return { ok: false, status: 503 };
    return { ok: true, blob: async () => new Blob(["image"]) };
  });
  vi.stubGlobal("fetch", fetch);
  try {
    warmDeckBlobs(cards);
    warmDeckBlobs(cards);
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual(
      [...urls].sort(),
    );
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fetch.mockClear();
    warmDeckBlobs(cards);
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual(
      urls.slice(0, 2).sort(),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it("reuses drawn front and back canvases while creating fresh bitmaps", async () => {
  const draw = vi.fn();
  const context = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: draw }),
      measureText: () => ({ width: 20 }),
    },
    { get: (target, key) => Reflect.get(target, key) ?? draw },
  );
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const bitmap = vi.fn(async (canvas: HTMLCanvasElement) => ({ canvas }));
  vi.stubGlobal("createImageBitmap", bitmap);
  try {
    const card = projectDeck[0];
    await createGreedFrontBitmap(card);
    await createGreedBackBitmap(card);
    expect(getContext).toHaveBeenCalledWith("2d", { willReadFrequently: true });
    const [[front], [back]] = bitmap.mock.calls;
    expect(front).not.toBe(back);
    for (const canvas of [front, back])
      expect(canvas).toMatchObject({ width: 600, height: 925 });
    expect(draw).toHaveBeenCalled();
    draw.mockClear();
    await createGreedFrontBitmap(card);
    await createGreedBackBitmap(card);
    expect(draw).not.toHaveBeenCalled();
    expect(bitmap).toHaveBeenCalledTimes(4);
    expect(bitmap.mock.calls[2][0]).toBe(front);
    expect(bitmap.mock.calls[3][0]).toBe(back);
  } finally {
    getContext.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("keeps camera and floppy transitions without morphing the project fan", () => {
  const css = readFileSync("src/scenes/scene-stage.css", "utf8");
  expect(css).toMatch(/view-transition-name:\s*camera\b/);
  expect(css).toMatch(/view-transition-name:\s*floppy\b/);
  expect(css).not.toMatch(/view-transition-name:\s*cards\b/);
  expect(css).toMatch(
    /:root:has\(main\.projects\)::view-transition-group\(camera\)[\s\S]*animation-duration:\s*280ms/,
  );
  const deckCss = readFileSync("src/scenes/deck.css", "utf8");
  expect(deckCss).toMatch(
    /\.deck-stage\[data-entering="true"\][^}]*transition:\s*opacity\s+180ms/,
  );
  expect(deckCss).toMatch(
    /\[data-light="night"\]\s*\.deck:not\(\[data-gpu="ready"\]\)\s*\.card-front/,
  );
});

it("caches warmed WebGPU pipelines until loss and defers GPU warmup during transitions or reduced motion", async () => {
  let lose!: () => void;
  let resolvePipelines!: () => void;
  const gate = new Promise<void>((r) => (resolvePipelines = r));
  const createRenderPipelineAsync = vi.fn(async () => {
    await gate;
    return {};
  });
  const makeDevice = () => ({
    lost: new Promise<void>((r) => (lose = r)),
    createBuffer: () => ({
      getMappedRange: () => new ArrayBuffer(16384),
      unmap: () => {},
    }),
    createSampler: () => ({}),
    createShaderModule: () => ({}),
    createRenderPipelineAsync,
    destroy: vi.fn(),
  });
  const requestAdapter = vi.fn(async () => ({
    requestDevice: vi.fn(async () => makeDevice()),
  }));
  vi.stubGlobal("navigator", {
    gpu: { requestAdapter, getPreferredCanvasFormat: () => "bgra8unorm" },
  });
  vi.stubGlobal("GPUBufferUsage", { VERTEX: 1, INDEX: 2 });
  try {
    Object.defineProperty(document, "activeViewTransition", {
      configurable: true,
      value: { finished: Promise.resolve() },
    });
    warmDeckStage();
    expect(requestAdapter).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, "activeViewTransition");

    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    warmDeckStage();
    expect(requestAdapter).not.toHaveBeenCalled();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    warmDeckStage();
    const first = acquireWebGpu();
    await waitFor(() =>
      expect(createRenderPipelineAsync).toHaveBeenCalledTimes(2),
    );
    resolvePipelines();
    const shared = await first;
    expect(await acquireWebGpu()).toBe(shared);
    expect(requestAdapter).toHaveBeenCalledTimes(1);

    lose();
    await Promise.resolve();
    expect(shared?.lost.aborted).toBe(true);
    const second = await acquireWebGpu();
    expect(second).not.toBe(shared);
    expect(requestAdapter).toHaveBeenCalledTimes(2);
  } finally {
    Reflect.deleteProperty(document, "activeViewTransition");
    vi.unstubAllGlobals();
  }
});

it("skips texture downloads when neither 3D backend is available", () => {
  const fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("WebGL2RenderingContext", undefined);
  try {
    render(
      <Deck3dStage
        cards={projectDeck}
        selection={{ selected: 0, flipped: false, inspecting: false }}
        dpr={1}
        onReady={vi.fn()}
        onChange={vi.fn()}
      />,
    );
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(["mounted", "unmounted"])(
  "waits for the route transition before starting the %s GPU stage",
  async (state) => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    Object.defineProperty(document, "activeViewTransition", {
      configurable: true,
      value: { finished },
    });
    const requestAdapter = vi.fn(() => new Promise(() => {}));
    const fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("navigator", { gpu: { requestAdapter } });
    try {
      const { container, unmount } = render(
        <Deck3dStage
          cards={projectDeck}
          selection={{ selected: 0, flipped: false, inspecting: false }}
          dpr={1}
          onReady={vi.fn()}
          onChange={vi.fn()}
        />,
      );
      const stage = container.querySelector(".deck-stage")!;
      expect(fetch).toHaveBeenCalledWith(
        "/art/deck/" + projectDeck.at(-1)!.id + "-zones.webp",
      );
      expect(stage.querySelector("canvas")).toBeNull();
      expect(requestAdapter).not.toHaveBeenCalled();
      if (state === "unmounted") unmount();
      await act(async () => finish());
      expect(stage.querySelectorAll("canvas")).toHaveLength(
        state === "mounted" ? 1 : 0,
      );
      expect(requestAdapter).toHaveBeenCalledTimes(state === "mounted" ? 1 : 0);
    } finally {
      Reflect.deleteProperty(document, "activeViewTransition");
      vi.unstubAllGlobals();
    }
  },
);

it("frames visible plates in stack order across collection wraps", () => {
  const { container } = render(<Deck />);
  function checkSlots(slots: number[]) {
    const cards = [
      ...container.querySelectorAll(".trading-card:not([hidden])"),
    ];
    expect(cards.map((card) => card.getAttribute("data-slot"))).toEqual(
      slots.map(String),
    );
    for (const card of cards)
      expect(card.querySelector(".card-front > .card-frame")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
  }
  checkSlots([0, 1]);
  fireEvent.click(screen.getByLabelText("Next project"));
  checkSlots([1, 0]);
  fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
  checkSlots([0, 1, 2, 5, 6]);
  fireEvent.click(screen.getByLabelText("Previous project"));
  checkSlots([1, 2, 5, 6, 0]);
});

function mockReadyStage() {
  const counts = { mounts: 0, unmounts: 0 };
  vi.doMock("../scenes/Deck3dStage", () => ({
    default: function Stage({
      onReady,
    }: {
      onReady: (ready: boolean) => void;
    }) {
      useEffect(() => {
        counts.mounts++;
        onReady(true);
        return () => {
          counts.unmounts++;
        };
      }, [onReady]);
      return null;
    },
  }));
  return counts;
}

it("mounts the cold 3D stage only once when it reports ready", async () => {
  vi.resetModules();
  const counts = mockReadyStage();
  try {
    const { Deck } = await import("../scenes/Deck");
    const { container } = render(<Deck />);
    await waitFor(() =>
      expect(container.querySelector(".deck")).toHaveAttribute(
        "data-gpu",
        "ready",
      ),
    );
    expect(counts).toEqual({ mounts: 1, unmounts: 0 });
  } finally {
    vi.doUnmock("../scenes/Deck3dStage");
    vi.resetModules();
  }
});

it("retries the 3D stage on a fresh visit after playing offline", async () => {
  vi.resetModules();
  const offline = vi.fn(() => {
    throw new Error("offline");
  });
  vi.doMock("../scenes/Deck3dStage", offline);
  try {
    const { Deck } = await import("../scenes/Deck");
    const first = render(<Deck />);
    await waitFor(() => expect(offline).toHaveBeenCalled());
    fireEvent.click(screen.getByLabelText("Next project"));
    expect(screen.getByRole("heading", { name: "Under Wraps" })).toBeVisible();
    expect(first.container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "fallback",
    );
    first.unmount();

    const counts = mockReadyStage();
    const { container } = render(<Deck />);
    await waitFor(() =>
      expect(container.querySelector(".deck")).toHaveAttribute(
        "data-gpu",
        "ready",
      ),
    );
    expect(counts).toEqual({ mounts: 1, unmounts: 0 });
  } finally {
    vi.doUnmock("../scenes/Deck3dStage");
    vi.resetModules();
  }
});

it("keeps CSS cards playable when the 3D chunk fails to load", async () => {
  vi.resetModules();
  const offline = vi.fn(() => {
    throw new Error("offline");
  });
  vi.doMock("../scenes/Deck3dStage", offline);
  try {
    const { Deck } = await import("../scenes/Deck");
    const { container } = render(<Deck />);
    await waitFor(() => expect(offline).toHaveBeenCalled());
    fireEvent.click(screen.getByLabelText("Next project"));
    fireEvent.click(screen.getByRole("button", { name: "Flip card" }));
    expect(container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "fallback",
    );
    expect(screen.getByLabelText("Under Wraps details")).toBeVisible();
  } finally {
    vi.doUnmock("../scenes/Deck3dStage");
    vi.resetModules();
  }
});

it("switches collections with roving focus and resets the visible card and back", async () => {
  const user = userEvent.setup();
  const { container } = render(<Deck />);
  expect(
    screen.getByRole("tablist", { name: "Project collections" }),
  ).toBeVisible();
  const independent = screen.getByRole("tab", {
    name: "Independent Projects",
    selected: true,
  });
  const coursework = screen.getByRole("tab", {
    name: "OMSCS Coursework",
    selected: false,
  });
  expect(independent.tabIndex).toBe(0);
  expect(coursework.tabIndex).toBe(-1);
  await user.click(screen.getByRole("button", { name: "Under Wraps" }));
  await user.click(coursework);
  expect(coursework).toHaveFocus();
  expect(coursework.tabIndex).toBe(0);
  expect(independent.tabIndex).toBe(-1);
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  expect(
    screen.getByRole("heading", { name: "TCP File Transfer" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Previous project" }));
  await user.click(screen.getByRole("button", { name: "MapReduce" }));
  await user.click(independent);
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  expect(screen.getByRole("heading", { name: "Rewind Rumble" })).toBeVisible();
  for (const key of ["ArrowLeft", "ArrowRight", "End", "Home"]) {
    await user.keyboard(`{${key}}`);
    const course = key === "ArrowLeft" || key === "End";
    expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
    expect(course ? coursework : independent).toHaveFocus();
    expect(container.querySelector(".intro .label")).toHaveTextContent(
      course ? "CS 6200 · GIOS 01 / 07" : "Independent 01 / 02",
    );
  }
});

it("prints nine native foil fronts with serials, two tags and product-only captures", () => {
  const tags = [
    ["RUST PHYSICS", "LOCAL WI-FI"],
    ["CLAIM RACE", "PRIVACY MUTANTS"],
    ["TCP SOCKETS", "THREAD POOL"],
    ["POSIX QUEUE", "SHARED MEMORY"],
    ["CHUNK STREAM", "INOTIFY"],
    ["5% SPREAD", "RAM STEPS"],
    ["MCS TREE", "TOURNAMENT"],
    ["ROUND ROBIN", "DEADLINES"],
    ["TASK STATE", "RPC RETRIES"],
  ];
  const { container } = render(<Deck />);
  expect(container.querySelectorAll(".card-back img")).toHaveLength(0);
  expect(container.querySelector(".deck")).toHaveAttribute(
    "data-gpu",
    "fallback",
  );
  const next = screen.getByRole("button", { name: "Next project" });
  projectDeck.forEach((card, i) => {
    if (i === 2)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    expect(
      container.querySelectorAll(".card-front > .card-plate"),
    ).toHaveLength(i < 2 ? 2 : 5);
    const front = container.querySelector('.card-front[aria-pressed="true"]')!;
    expect(front).toHaveAttribute("aria-label", card.name);
    const plate = front.querySelector("img.card-plate");
    expect(plate).toHaveAttribute("src", "/art/deck/" + card.id + ".webp");
    expect(plate).toHaveAttribute("alt", "");
    expect(plate).toHaveAttribute("draggable", "false");
    const lettering = front.querySelector(".card-lettering")!;
    expect(
      [...lettering.querySelectorAll("span")].map((row) => row.textContent),
    ).toEqual(
      [
        ["Rewind", "Rumble"],
        ["Under", "Wraps"],
        ["TCP File", "Transfer"],
        ["Proxy", "Cache"],
        ["gRPC", "File Sync"],
        ["VM Resource", "Manager"],
        ["Barrier", "Sync"],
        ["Async", "gRPC Store"],
        ["MapReduce"],
      ][i],
    );
    expect(front.querySelector(".card-number")).toHaveTextContent(
      "No. " + String(i + 1).padStart(3, "0"),
    );
    expect(front.querySelector(".card-rank")).toHaveTextContent(card.rank);
    expect(front.querySelector(".card-effect")).toHaveTextContent(
      card.effectCopy,
    );
    expect(
      [...front.querySelectorAll(".card-tags span")].map(
        (tag) => tag.textContent,
      ),
    ).toEqual(tags[i]);
    expect(front).toHaveAccessibleDescription(
      `No. ${card.slotNo}. Rank ${card.rank}. ${card.effectCopy} ${tags[i].join(" · ")}`,
    );
    fireEvent.click(front);
    const shot = front.nextElementSibling?.querySelector("img");
    if (i < 2) {
      expect(shot).toHaveAttribute(
        "src",
        "/art/cards/" +
          ["rewind-rumble", "under-wraps"][i] +
          ".webp",
      );
      expect(shot?.alt).toBeTruthy();
    } else expect(shot).toBeNull();
    fireEvent.click(next);
  });
});

it("frames every back in the front's prismatic rim", () => {
  const { container } = render(<Deck />);
  const next = screen.getByRole("button", { name: "Next project" });
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  projectDeck.forEach((card, i) => {
    if (i === 2)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    fireEvent.click(
      container.querySelector('.card-front[aria-pressed="true"]')!,
    );
    const back = container.querySelector('.card-back[aria-hidden="false"]')!;
    expect(back.querySelector(":scope > .card-rim")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(back.querySelector(".card-head .serial")).toHaveTextContent(
      "NO. " +
        card.slotNo +
        " · " +
        (card.kind === "coursework" ? card.course : "SPECIFIED SLOT"),
    );
    expect(back.querySelector(".card-title")).toHaveTextContent(card.name);
    expect(back.querySelector(".card-print p")).not.toBeEmptyDOMElement();
    fireEvent.click(next);
  });
});

it("leaves the back transparent behind the foil frame", () => {
  const css = readFileSync("src/scenes/deck.css", "utf8");
  expect(css.match(/\.card-back\s*\{[^}]*background(?:-image)?:/)).toBeNull();
});

it("turns a side card over in place and keeps tab and arrow navigation on the visible side", async () => {
  const user = userEvent.setup();
  render(<Deck />);
  function expectOnlyWorkIndex() {
    const link = screen.getByRole("link");
    expect(link).toHaveAccessibleName("Work Index");
    expect(link).toHaveAttribute("href", "/work/");
  }
  expectOnlyWorkIndex();
  await user.click(screen.getByRole("button", { name: "Under Wraps" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: "Flip back" })).toHaveFocus();
  await user.tab();
  const demo = screen.getByRole("link", { name: "Interactive demo" });
  expect(demo).toHaveFocus();
  expect(demo).toHaveAttribute("href", "https://underwraps-family.vercel.app/demo");
  await user.keyboard("{Escape}");
  expectOnlyWorkIndex();
  expect(screen.getByRole("button", { name: "Under Wraps" })).toHaveFocus();
  await user.keyboard("{Enter}{ArrowRight}");
  expect(screen.getByRole("button", { name: "Rewind Rumble" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("link", { name: "Demo gallery" })).toHaveAttribute(
    "href",
    "https://github.com/DerekHertz/RewindRumble#demo",
  );
  await user.click(screen.getByRole("button", { name: "Flip back" }));
  expect(screen.getByRole("button", { name: "Rewind Rumble" })).toHaveFocus();
});

it.each([
  ["MapReduce", ["MapReduce"]],
  ["Say hello", ["Say", "hello"]],
  ["Multithreaded file transfer", ["Multithreaded", "file transfer"]],
  ["gRPC distributed file system", ["gRPC distributed", "file system"]],
  [
    "vCPU scheduler and memory coordinator",
    ["vCPU scheduler", "and memory coordinator"],
  ],
] as const)("keeps every word of %s on balanced lines", (name, lines) => {
  render(<DeskTitle label="Projects" name={name} />);
  expect(
    [...screen.getByRole("heading", { name }).querySelectorAll("span")].map(
      (el) => el.textContent,
    ),
  ).toEqual(lines);
});

it("requests low-power WebGPU and keeps the plate on adapter refusal", async () => {
  const requestAdapter = vi.fn().mockResolvedValue(null);
  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  try {
    const { container } = render(<Deck />);
    await waitFor(() =>
      expect(requestAdapter).toHaveBeenCalledWith({
        powerPreference: "low-power",
      }),
    );
    expect(requestAdapter).toHaveBeenLastCalledWith();
    await waitFor(() =>
      expect(container.querySelector(".card-gpu")).toBeNull(),
    );
    expect(container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "fallback",
    );
    expect(container.querySelector(".card-plate")).toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps reduced motion static even with WebGPU available", () => {
  const requestAdapter = vi.fn();
  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  try {
    const { container } = render(<Deck />);
    expect(container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "reduced",
    );
    expect(container.querySelector(".card-gpu")).toBeNull();
    fireEvent.click(screen.getByLabelText("Next project"));
    expect(screen.getByRole("heading", { name: "Under Wraps" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Flip card" }));
    expect(screen.getByLabelText("Flip back")).toBeVisible();
    expect(container.querySelector(".deck-stage")).toBeNull();
    expect(container.querySelector(".card-gpu")).toBeNull();
    expect(requestAdapter).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
