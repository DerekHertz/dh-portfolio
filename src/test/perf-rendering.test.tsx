// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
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

function mountDesk() {
  const drawArrays = vi.fn();
  const noop = () => {};
  const gl = {
    createProgram: () => ({}),
    createTexture: () => ({}),
    createShader: () => ({}),
    getProgramParameter: () => true,
    isContextLost: () => false,
    attachShader: noop,
    shaderSource: noop,
    compileShader: noop,
    linkProgram: noop,
    useProgram: noop,
    bindTexture: noop,
    texParameteri: noop,
    texImage2D: noop,
    generateMipmap: noop,
    getUniformLocation: noop,
    uniform1f: noop,
    uniform1i: noop,
    uniform3fv: noop,
    viewport: noop,
    deleteShader: noop,
    deleteProgram: noop,
    deleteTexture: noop,
    getExtension: noop,
    drawArrays,
  };
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(gl as unknown as WebGL2RenderingContext);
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
      set src(_value: string) {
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
  expect(drawArrays).toHaveBeenCalledOnce();
  return {
    getContext,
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

it("caps a Retina desk at 1080p", () => {
  const { canvas } = mountDesk();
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
