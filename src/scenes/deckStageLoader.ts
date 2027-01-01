import { lazy, type ComponentProps, type ComponentType } from "react";

type StageModule = typeof import("./Deck3dStage");
type StageProps = ComponentProps<StageModule["default"]>;
const EmptyStage: ComponentType<StageProps> = () => null;
let loaded: StageModule | undefined;
let pending: Promise<StageModule | null> | undefined;
let lazyStage: ComponentType<StageProps> | undefined;

function preloadDeck3dStage() {
  return (pending ??= import("./Deck3dStage").then(
    (module) => (loaded = module),
    () => {
      pending = undefined;
      lazyStage = undefined;
      return null;
    },
  ));
}

let warmTimer: number | undefined;

export function cancelDeckWarmup() {
  window.clearTimeout(warmTimer);
  warmTimer = undefined;
}

export function warmProjectsStage() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const stage = preloadDeck3dStage();
  cancelDeckWarmup();
  // An immediate press should never compete with cold device creation.
  const timer = window.setTimeout(async () => {
    const module = await stage;
    if (warmTimer === timer) module?.warmDeckStage();
  }, 100);
  warmTimer = timer;
}

export function getDeck3dStage(): ComponentType<StageProps> {
  return (
    loaded?.default ??
    (lazyStage ??= lazy(async () => ({
      default: (await preloadDeck3dStage())?.default ?? EmptyStage,
    })))
  );
}
