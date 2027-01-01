import { useLayoutEffect, useRef } from "react";
import type { ProjectCard } from "../content";
import { useSound } from "../system/sound";
import {
  acquireWebGpu,
  createStack,
  warmDeckBlobs,
  type Selection,
} from "./deck3dEngine";
export { warmDeckStage } from "./deck3dEngine";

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
  const finishEnter = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const prev = latest.current.selection;
    latest.current = { ...props, enabled };
    // Keep the opaque canvas in place until React hides the HTML artwork.
    if (!finishEnter.current) delete host.current!.dataset.entering;
    if (prev !== props.selection) finishEnter.current?.();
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
      const { signal } = attempt;
      warmDeckBlobs(cards);
      const transition = (
        document as Document & { activeViewTransition?: ViewTransition | null }
      ).activeViewTransition;
      if (transition?.finished)
        await transition.finished.catch(() => undefined);
      if (signal.aborted) return;
      const canvas = document.createElement("canvas");
      canvas.className = "card-gpu";
      surface.replaceChildren(canvas);
      signal.addEventListener("abort", () => canvas.remove(), { once: true });
      function reveal() {
        if (signal.aborted) return;
        if (latest.current.selection.flipped) return onReady(true);
        surface.dataset.entering = "true";
        const promote = () => {
          if (finishEnter.current !== promote) return;
          finishEnter.current = null;
          deck.removeEventListener("pointerdown", promote, true);
          if (signal.aborted) delete surface.dataset.entering;
          else onReady(true);
        };
        finishEnter.current = promote;
        signal.addEventListener("abort", promote, { once: true });
        deck.addEventListener("pointerdown", promote, true);
        const fades = surface
          .getAnimations()
          .map((animation) => animation.finished);
        void Promise.allSettled(fades).then(promote);
      }

      try {
        const shared =
          retries >= 0 && navigator.gpu ? await acquireWebGpu() : null;
        if (signal.aborted) return;
        if (shared) {
          if (shared.lost.aborted) return void start(retries - 1);
          shared.lost.addEventListener("abort", () => void start(retries - 1), {
            signal,
          });
        } else {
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
        canvas.dataset.backend = shared ? "webgpu" : "webgl2";
        const engine = await createStack(
          canvas,
          deck,
          cards,
          shared,
          signal,
          () => latest.current.selection,
          (next) => latest.current.onChange(next),
          reveal,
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
