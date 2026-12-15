import { useEffect, useState } from "react";

type Environment = {
  width: number;
  dpr: number;
  coarsePointer: boolean;
  reducedMotion: boolean;
  pageHidden: boolean;
};

export function resolveFidelityTier({
  width,
  dpr,
  coarsePointer,
  reducedMotion,
  pageHidden,
}: Environment) {
  const tier =
    width <= 700 ? "mobile" : width >= 1800 ? "ultrawide" : "desktop";
  const touch = coarsePointer || tier === "mobile";
  const enableAmbientShaders = !reducedMotion && !pageHidden;
  return {
    tier,
    reducedMotion,
    pageHidden,
    shaderDpr: Math.min(dpr, touch ? 1.25 : 1.5),
    enableAmbientShaders,
    enablePointerTracking: false,
  };
}

const motion = "(prefers-reduced-motion: reduce)";
const pointer = "(pointer: coarse)";

function currentTier() {
  return resolveFidelityTier({
    width: window.innerWidth,
    dpr: window.devicePixelRatio,
    coarsePointer: window.matchMedia?.(pointer).matches ?? false,
    reducedMotion: window.matchMedia?.(motion).matches ?? false,
    pageHidden: document.visibilityState === "hidden",
  });
}

export function useFidelityTier() {
  const [fidelity, setFidelity] = useState(currentTier);
  useEffect(() => {
    const update = () => setFidelity(currentTier());
    const media = [pointer, motion].map((query) => window.matchMedia?.(query));
    for (const query of media) query?.addEventListener("change", update);
    window.addEventListener("resize", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      for (const query of media) query?.removeEventListener("change", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return fidelity;
}
