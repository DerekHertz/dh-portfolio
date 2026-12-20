// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { afterFirstPaint } from "../scenes/sceneAssets";
import { OpticalLight } from "../scenes/OpticalLight";
import { readFileSync } from "node:fs";

const optical = readFileSync("src/scenes/optical-light.css", "utf8");
const collection = readFileSync("src/scenes/collection.css", "utf8");
const profile = readFileSync("src/scenes/profile.css", "utf8");
const ui = readFileSync("src/system/ui.css", "utf8");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mountDesk(parallel = false) {
  let complete = false;
  const linkStatus = vi.fn(() => true);
  const completion = vi.fn(() => complete);
  const drawArrays = vi.fn();
  const noop = () => {};
  const gl = {
    createProgram: () => ({}),
    createTexture: () => ({}),
    createShader: () => ({}),
    LINK_STATUS: 0x8b82,
    getProgramParameter: (_: unknown, parameter: number) =>
      parameter === 0x91b1 ? completion() : linkStatus(),
    isContextLost: () => false,
    attachShader: noop,
    shaderSource: noop,
    compileShader: noop,
    linkProgram: noop,
    useProgram: noop,
    bindTexture: noop,
    texParameteri: noop,
    texImage2D: vi.fn(),
    generateMipmap: noop,
    getUniformLocation: noop,
    uniform1f: noop,
    uniform1i: noop,
    uniform3fv: noop,
    viewport: noop,
    deleteShader: noop,
    deleteProgram: noop,
    deleteTexture: noop,
    getExtension: (name: string) =>
      parallel && name === "KHR_parallel_shader_compile"
        ? { COMPLETION_STATUS_KHR: 0x91b1 }
        : null,
    drawArrays,
  };
  let initialSize: number[] = [];
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(function (this: HTMLCanvasElement) {
      initialSize = [this.width, this.height];
      return gl as unknown as WebGL2RenderingContext;
    });
  vi.stubGlobal("WebGL2RenderingContext", class {});
  vi.stubGlobal("devicePixelRatio", 2);
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("innerHeight", 900);
  const width = vi
    .spyOn(HTMLCanvasElement.prototype, "clientWidth", "get")
    .mockReturnValue(1440);
  vi.spyOn(HTMLCanvasElement.prototype, "clientHeight", "get").mockReturnValue(
    900,
  );
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void;
      private url = "";
      get src() {
        return this.url;
      }
      set src(value: string) {
        this.url = value;
        this.onload?.();
      }
    },
  );
  let onResize: () => void;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        onResize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  let frame: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const tick = (ms: number) => {
    now += ms;
    frame(now);
  };
  const desk = (wind: number) => (
    <main className="tabletop">
      <OpticalLight light="sun" season="Summer" sky="clear" wind={wind} />
      <dialog />
    </main>
  );
  const { container, rerender } = render(desk(0));
  const canvas = container.querySelector("canvas")!;
  const dialog = container.querySelector("dialog")!;
  expect(getContext).not.toHaveBeenCalled();
  act(() => tick(0));
  expect(getContext).not.toHaveBeenCalled();
  act(() => tick(0));
  if (!parallel) expect(drawArrays).toHaveBeenCalledOnce();
  return {
    linkStatus,
    completion,
    upload: gl.texImage2D,
    finish: () => {
      complete = true;
    },
    getContext,
    initialSize,
    canvas,
    dialog,
    tick,
    drawArrays,
    changeWind: () => rerender(desk(5)),
    resize: () => {
      width.mockReturnValue(1280);
      onResize();
    },
  };
}

it("waits for content paint and cancels pending GPU work on unmount", () => {
  vi.useFakeTimers();
  try {
    let notify!: PerformanceObserverCallback;
    const disconnect = vi.fn();
    const observe = vi.fn();
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        static supportedEntryTypes = ["paint"];
        constructor(callback: PerformanceObserverCallback) {
          notify = callback;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    const start = vi.fn();
    const cancel = afterFirstPaint(start);
    expect(observe).toHaveBeenCalledWith({ type: "paint", buffered: true });
    const paint = (name: string) =>
      notify(
        {
          getEntriesByName: (type: string) =>
            type === name ? [{ startTime: performance.now() }] : [],
        } as unknown as PerformanceObserverEntryList,
        {} as PerformanceObserver,
      );
    paint("first-paint");
    vi.advanceTimersByTime(1000);
    expect(start).not.toHaveBeenCalled();
    paint("first-contentful-paint");
    expect(disconnect).toHaveBeenCalled();
    vi.advanceTimersByTime(559);
    expect(start).not.toHaveBeenCalled();
    cancel();
    vi.advanceTimersByTime(1000);
    expect(start).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("waits for parallel shader completion before checking the link, uploading or drawing", () => {
  const { tick, finish, completion, linkStatus, upload, drawArrays } =
    mountDesk(true);
  act(() => tick(16));
  expect(completion).toHaveBeenCalled();
  expect(linkStatus).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(drawArrays).not.toHaveBeenCalled();
  finish();
  act(() => tick(16));
  expect(linkStatus).toHaveBeenCalledOnce();
  expect(upload).toHaveBeenCalledOnce();
  expect(drawArrays).toHaveBeenCalledOnce();
});

it("returns to the CSS desk on context loss and repaints on restore", () => {
  const { canvas, getContext, drawArrays } = mountDesk();
  expect(canvas.dataset.ready).toBe("true");
  const loss = new Event("webglcontextlost", { cancelable: true });
  fireEvent(canvas, loss);
  expect(loss.defaultPrevented).toBe(true);
  expect(canvas.dataset.ready).toBeUndefined();
  fireEvent(canvas, new Event("webglcontextrestored"));
  expect(getContext).toHaveBeenCalledTimes(2);
  expect(drawArrays).toHaveBeenCalledTimes(2);
  expect(canvas.dataset.ready).toBe("true");
});

it("requests low-power WebGL2", () => {
  const { getContext } = mountDesk();
  expect(getContext).toHaveBeenCalledWith(
    "webgl2",
    expect.objectContaining({ powerPreference: "low-power" }),
  );
});

it("leaves inherited desk styles untouched on pointer movement", () => {
  const { canvas, tick } = mountDesk();
  fireEvent.pointerMove(window, {
    clientX: 200,
    clientY: 200,
    pointerType: "mouse",
  });
  tick(16);
  tick(16);
  const style = canvas.closest("main")!.style;
  expect([
    style.getPropertyValue("--pointer-x"),
    style.getPropertyValue("--pointer-y"),
  ]).toEqual(["", ""]);
  expect(optical).not.toContain("--pointer-");
});

it("sizes the Retina desk before WebGL allocates its first drawing buffer", () => {
  const { canvas, initialSize } = mountDesk();
  expect(initialSize).toEqual([canvas.width, canvas.height]);
  expect(canvas.width * canvas.height).toBeLessThanOrEqual(2_073_600);
});

it("counts slow callbacks independently of paints and steps down after four", () => {
  const { canvas, tick, drawArrays } = mountDesk();
  for (let i = 0; i < 10; i++) tick(17);
  expect(drawArrays).toHaveBeenCalledTimes(6);
  for (const ms of [35, 35, 35, 34, 35, 35, 35]) tick(ms);
  expect(canvas.width).toBeGreaterThan(1440);
  tick(35);
  expect([canvas.width, canvas.height]).toEqual([1440, 900]);
  drawArrays.mockClear();
  tick(33);
  tick(32);
  expect(drawArrays).not.toHaveBeenCalled();
  tick(1);
  expect(drawArrays).toHaveBeenCalledOnce();
});

it("spaces modal draws by 120 ms but repaints immediately on weather and size changes", () => {
  const { dialog, tick, drawArrays, changeWind, resize } = mountDesk();
  dialog.open = true;
  for (let i = 0; i < 7; i++) tick(17);
  expect(drawArrays).toHaveBeenCalledOnce();
  tick(1);
  expect(drawArrays).toHaveBeenCalledTimes(2);
  changeWind();
  expect(drawArrays).toHaveBeenCalledTimes(3);
  tick(32);
  expect(drawArrays).toHaveBeenCalledTimes(3);
  resize();
  expect(drawArrays).toHaveBeenCalledTimes(4);
  dialog.open = false;
  tick(32);
  expect(drawArrays).toHaveBeenCalledTimes(5);
});

it.each(["sun", "night"])(
  "keeps %s shadows on static hardware plates",
  (light) => {
    const { container } = render(
      <main className="tabletop" data-light={light}>
        <style>{collection + profile + optical}</style>
        <div className="collection">
          <div className="device">
            <img alt="" />
          </div>
        </div>
        <div className="roll-camera">
          <img alt="" />
        </div>
        <div className="disk-stack">
          <span className="resume-disk">
            <img alt="" />
          </span>
        </div>
      </main>,
    );
    for (const selector of [
      ".device",
      ".roll-camera",
      ".disk-stack",
      ".resume-disk",
    ]) {
      expect(
        getComputedStyle(container.querySelector(selector)!).filter,
        selector,
      ).not.toContain("drop-shadow");
    }
    for (const plate of container.querySelectorAll("img")) {
      expect(
        getComputedStyle(plate).filter,
        plate.parentElement!.className,
      ).toContain("drop-shadow");
    }
  },
);

it("limits the dialog backdrop blur", () => {
  expect(ui).toMatch(
    /dialog\s*\{[^}]*backdrop-filter:\s*blur\(10px\) saturate\(135%\)/,
  );
});
