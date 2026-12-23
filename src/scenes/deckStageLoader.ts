import { lazy, type ComponentProps, type ComponentType } from "react";

type StageProps = ComponentProps<typeof import("./Deck3dStage").default>;
const EmptyStage: ComponentType<StageProps> = () => null;
let loaded: ComponentType<StageProps> | undefined;
let pending: Promise<ComponentType<StageProps> | null> | undefined;
let lazyStage: ComponentType<StageProps> | undefined;

export function preloadDeck3dStage() {
  return (pending ??= import("./Deck3dStage").then(
    (module) => (loaded = module.default),
    () => {
      pending = undefined;
      lazyStage = undefined;
      return null;
    },
  ));
}

export function getDeck3dStage(): ComponentType<StageProps> {
  return (
    loaded ??
    (lazyStage ??= lazy(async () => ({
      default: (await preloadDeck3dStage()) ?? EmptyStage,
    })))
  );
}
