import {
  createElement,
  lazy,
  startTransition,
  useState,
  type ComponentType,
} from "react";
import type { Page } from "../routes";

// Vite marks CSS as seen before it loads. A failed link can still have a
// sheet in Chromium, so only a successful load finishes a retry.
const failedStyles = new Map<HTMLLinkElement, Promise<void> | undefined>();
let styleRetry = 0;

function isAssetStyle(link: EventTarget | null): link is HTMLLinkElement {
  return (
    link instanceof HTMLLinkElement &&
    link.rel === "stylesheet" &&
    link.href.startsWith(location.origin + "/assets/") &&
    new URL(link.href).pathname.endsWith(".css")
  );
}

document.addEventListener(
  "error",
  ({ target }) => {
    if (isAssetStyle(target)) failedStyles.set(target, undefined);
  },
  true,
);

function failedCssPreload(error: unknown) {
  const prefix = "Unable to preload CSS for ";
  if (!(error instanceof Error) || !error.message.startsWith(prefix)) return;
  const href = error.message.slice(prefix.length);
  for (const link of document.querySelectorAll<HTMLLinkElement>(
    'link[rel="stylesheet"]',
  )) {
    if (
      isAssetStyle(link) &&
      (link.href === href || link.getAttribute("href") === href)
    )
      failedStyles.set(link, undefined);
  }
}

function reloadStyle(dead: HTMLLinkElement) {
  const pending = failedStyles.get(dead);
  if (pending) return pending;
  failedStyles.delete(dead);
  if (!dead.isConnected || !isAssetStyle(dead)) return;
  const fresh = dead.cloneNode(false) as HTMLLinkElement;
  const url = new URL(dead.href);
  url.searchParams.set("retry", String(++styleRetry));
  fresh.href = url.href;
  const loading = new Promise<void>((resolve, reject) => {
    fresh.onload = () => {
      failedStyles.delete(fresh);
      resolve();
    };
    fresh.onerror = () => {
      failedStyles.set(fresh, undefined);
      reject(new Error("Unable to reload CSS for " + fresh.href));
    };
  });
  failedStyles.set(fresh, loading);
  dead.replaceWith(fresh);
  return loading;
}

async function reloadFailedStylesheets() {
  while (failedStyles.size) {
    await Promise.all([...failedStyles.keys()].map(reloadStyle));
  }
}

// Older Chromium caches failed imports by URL. Only retry a same-origin
// module that Vite preloaded, never an arbitrary URL from an error.
function failedPreload(error: unknown) {
  if (!(error instanceof TypeError)) return;
  const links = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="modulepreload"]',
  );
  for (const { href } of links) {
    if (
      href.startsWith(location.origin + "/assets/") &&
      error.message.endsWith(href)
    )
      return href;
  }
}

// A preloaded component must render synchronously on its very first mount.
// React.lazy alone would suspend once even for an already resolved import.
function deferred<Name extends string, Props extends object>(
  name: Name,
  load: () => Promise<Record<Name, ComponentType<Props>>>,
) {
  let component: ComponentType<Props> | undefined;
  let pending: Promise<ComponentType<Props>> | undefined;
  let failure: { error: unknown } | undefined;
  let failedChunk: string | undefined;
  let retry = 0;
  async function importScene() {
    if (!failedChunk) {
      try {
        return (await load())[name];
      } catch (error) {
        failedCssPreload(error);
        // CSS failure can mask a cached module failure until reconnection.
        failedChunk = failedPreload(error);
        if (!failedChunk) throw error;
      }
    }
    const url = new URL(failedChunk);
    url.searchParams.set("retry", String(++retry));
    const module = await import(/* @vite-ignore */ url.href);
    // A shared Rollup chunk can expose the scene in a namespace export.
    const scene =
      module[name] ??
      Object.values<Record<string, unknown>>(module).find(
        (value) => value && typeof value === "object" && name in value,
      )?.[name];
    if (!scene) throw new Error("Missing scene " + name);
    return scene as ComponentType<Props>;
  }
  async function loadComponent() {
    if (failedStyles.size) await reloadFailedStylesheets();
    const scene = await importScene();
    if (failedStyles.size) await reloadFailedStylesheets();
    return scene;
  }
  const makeLazy = () => lazy(async () => ({ default: await preload() }));
  let Lazy = makeLazy();
  function preload(): Promise<ComponentType<Props>> {
    if (pending) return pending;
    failure = undefined;
    const attempt = loadComponent().then(
      (result) => (component = result),
      (error) => {
        if (pending === attempt) {
          pending = undefined;
          failure = { error };
          // React.lazy also remembers a rejected import.
          Lazy = makeLazy();
        }
        throw error;
      },
    );
    pending = attempt;
    return attempt;
  }
  function Scene(props: Props) {
    const [View] = useState(() => component ?? Lazy);
    // Suspense retries a rejected render. Only a new intent or open should
    // start another request while the network is down.
    if (failure) throw failure.error;
    return createElement(View, props);
  }
  // Keep the trigger mounted on a cold load, but commit a cached game
  // synchronously so its keyboard handler receives the very next input.
  function open(show: () => void) {
    failure = undefined;
    if (component) show();
    else startTransition(show);
  }
  return Object.assign(Scene, { preload, open });
}

export const Pocket = deferred("Pocket", () => import("./Pocket"));
export const Deck = deferred("Deck", () => import("./Deck"));
export const About = deferred("About", () => import("./Profile"));
export const Resume = deferred("Resume", () => import("./Profile"));
export const Contact = deferred("Contact", () => import("./Contact"));
export const System = deferred("System", () => import("../system/System"));

export const CatPcb = deferred("CatPcb", async () => {
  // The workbench shares its dialog dimensions and sections with SpecSheet.
  const [module] = await Promise.all([
    import("./CatPcb"),
    import("./spec-sheet.css"),
  ]);
  return module;
});
export const Runner = deferred("Runner", () => import("./Harbor"));
export const SpecSheet = deferred("SpecSheet", () => import("./SpecSheet"));

const routes = {
  home: Pocket,
  projects: Deck,
  about: About,
  resume: Resume,
  contact: Contact,
  system: System,
};

export function preloadRoute(page: Page) {
  // A failed navigation renders through the route's error boundary.
  return routes[page].preload().catch(() => undefined);
}
