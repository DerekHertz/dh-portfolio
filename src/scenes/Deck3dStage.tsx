import { useLayoutEffect, useRef } from "react";
import type { ProjectCard } from "../content";
import { useSound } from "../system/sound";
import { createStack, warmDeckBlobs, type Selection } from "./deck3dEngine";

type Props = {
  cards: readonly ProjectCard[];
  selection: Selection;
  dpr: number;
  onReady: (ready: boolean) => void;
  onChange: (next: Selection) => void;
};
type Stack = Awaited<ReturnType<typeof createStack>>;

export default function Deck3dStage(props: Props) {
  const { cards, onReady } = props;
  const { enabled } = useSound();
  const host = useRef<HTMLSpanElement>(null);
  const latest = useRef({ ...props, enabled });
  const stack = useRef<Stack | null>(null);

  useLayoutEffect(() => {
    latest.current = { ...props, enabled };
    stack.current?.update(props.selection, enabled, props.dpr);
  });

  useLayoutEffect(() => {
    if (!navigator.gpu && !window.WebGL2RenderingContext) return;
    const surface = host.current!;
    const deck = surface.parentElement!;
    const main = deck.closest("main");
    let attempt: AbortController;
    function environment() {
      stack.current?.environment(
        main?.dataset.light === "night",
        document.hidden || !!document.querySelector("dialog[open]"),
      );
    }
    const observer = new MutationObserver(environment);
    if (main)
      observer.observe(main, {
        attributeFilter: ["data-light", "data-season", "data-sky"],
      });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ["open"],
    });
    document.addEventListener("visibilitychange", environment);

    async function start(retries: number) {
      attempt?.abort();
      stack.current = null;
      onReady(false);
      attempt = new AbortController();
      warmDeckBlobs(cards);
      const { signal } = attempt;
      const transition = (
        document as Document & { activeViewTransition?: ViewTransition | null }
      ).activeViewTransition;
      if (transition?.finished) await transition.finished.catch(() => undefined);
      if (signal.aborted) return;
      const canvas = document.createElement("canvas");
      canvas.className = "card-gpu";
      surface.replaceChildren(canvas);
      signal.addEventListener("abort", () => canvas.remove(), { once: true });
      try {
        let device: GPUDevice | null = null;
        if (retries >= 0 && navigator.gpu) {
          const adapter =
            (await navigator.gpu.requestAdapter({
              powerPreference: "low-power",
            })) ?? (await navigator.gpu.requestAdapter());
          if (signal.aborted) return;
          if (adapter) {
            device = await adapter.requestDevice();
            if (signal.aborted) {
              device.destroy();
              return;
            }
            signal.addEventListener("abort", () => device?.destroy(), {
              once: true,
            });
            void device.lost.then(() => {
              if (!signal.aborted) void start(retries - 1);
            });
          }
        }
        if (!device) {
          if (!window.WebGL2RenderingContext) {
            attempt.abort();
            return;
          }
          canvas.addEventListener(
            "webglcontextlost",
            () => {
              stack.current = null;
              onReady(false);
              attempt.abort();
            },
            { signal },
          );
        }
        canvas.dataset.backend = device ? "webgpu" : "webgl2";
        const engine = await createStack(
          canvas,
          deck,
          cards,
          device,
          signal,
          () => latest.current.selection,
          (next) => latest.current.onChange(next),
          () => onReady(true),
        );
        if (signal.aborted) return;
        stack.current = engine;
        const { selection, enabled, dpr } = latest.current;
        engine.update(selection, enabled, dpr);
        environment();
      } catch (error) {
        if (signal.aborted) return;
        attempt.abort();
        if (retries >= 0 && canvas.dataset.backend !== "webgl2") void start(-1);
        else console.warn("Using HTML project cards", error);
      }
    }
    void start(1);
    return () => {
      attempt.abort();
      stack.current = null;
      observer.disconnect();
      document.removeEventListener("visibilitychange", environment);
      onReady(false);
    };
  }, [cards, onReady]);
  return <span className="deck-stage" ref={host} aria-hidden="true" />;
}
