import type { Page } from "../routes";

const assets: Record<Page, string[]> = {
  home: ["pocket-shell", "wordmark-chrome"],
  projects: [],
  about: ["camera"],
  resume: ["floppy"],
  contact: ["slider", "keyboard"],
  system: [],
};
const art = (name: string) =>
  new URL("/art/" + name + ".webp", document.baseURI).href;
function candidateAssets(page: Page) {
  if (page === "projects")
    return [
      "deck/RewindRumble",
      "deck/RewindRumble-distant",
      "deck/RewindRumble-zones",
    ].map(art);
  const names =
    page === "home"
      ? [
          ...assets.home,
          ...assets.about,
          ...assets.resume,
          "harbor",
          "charm-momo",
          "charm-gojo",
          "charm-fuji",
        ]
      : assets[page];
  return names.map(art);
}
const cache = new Map<
  string,
  { image: HTMLImageElement; done: Promise<void>; pending: boolean }
>();
let active: string[] = [];
let candidate: string[] = [];

function prune() {
  for (const [url, entry] of cache) {
    if (!entry.pending && !active.includes(url) && !candidate.includes(url))
      cache.delete(url);
  }
}

export function decodeAsset(src: string, priority: "low" | "high") {
  const url = new URL(src, document.baseURI).href;
  const existing = cache.get(url);
  if (existing) {
    if (priority === "high") existing.image.fetchPriority = priority;
    return existing.done;
  }
  const image = new Image();
  image.fetchPriority = priority;
  image.src = url;
  const entry = {
    image,
    pending: true,
    done: (image.decode?.() ?? Promise.resolve()).then(
      () => {
        entry.pending = false;
        prune();
      },
      () => {
        cache.delete(url);
      },
    ),
  };
  cache.set(url, entry);
  return entry.done;
}

let sequence = 0;
let cancel: (() => void) | undefined;
function cancelIdle() {
  sequence++;
  cancel?.();
  cancel = undefined;
}

export function promoteRoute(page: Page, night: boolean) {
  cancelIdle();
  active = assets[page].map(art);
  if (page !== "system") active.push(art(night ? "night" : "satin"));
  candidate = [];
  prune();
  active.forEach((url) => void decodeAsset(url, "high"));
}

export function routeIntent(page: Page) {
  function warm() {
    cancelIdle();
    candidate = candidateAssets(page);
    prune();
    candidate.forEach(
      (url, index) =>
        void decodeAsset(
          url,
          page === "projects" || index < 2 ? "high" : "low",
        ),
    );
    if (page === "projects" || page === "contact") {
      const heading = page === "projects" ? "Rewind Rumble" : "Say hello";
      void document.fonts
        ?.load('400 48px "Racing Sans One"', heading)
        .catch(() => {});
      void document.fonts
        ?.load(
          '600 14px "Martian Mono Variable"',
          page === "projects" ? "DH-001" : "240",
        )
        .catch(() => {});
    }
  }
  return { onPointerEnter: warm, onFocus: warm, onPointerDown: warm };
}

function constrained() {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return (
    document.hidden ||
    connection?.saveData ||
    connection?.effectiveType === "slow-2g" ||
    connection?.effectiveType === "2g"
  );
}

export function scheduleIdle(page: Page) {
  cancelIdle();
  if (page === "system") return;
  const generation = sequence;
  const next = page === "contact" ? "home" : "contact";
  const urls = candidateAssets(next);
  const queue = [...urls];
  function schedule() {
    if (generation !== sequence || !queue.length) return;
    if (document.hidden) {
      document.addEventListener("visibilitychange", schedule, { once: true });
      cancel = () => document.removeEventListener("visibilitychange", schedule);
      return;
    }
    if (constrained()) return;
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run);
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 80);
      cancel = () => window.clearTimeout(id);
    }
  }
  function run() {
    if (generation !== sequence) return;
    if (constrained()) return schedule();
    candidate = urls;
    prune();
    void decodeAsset(queue.shift()!, "low").then(schedule);
  }
  // Leave the foreground and desk transforms free to finish first.
  const timer = window.setTimeout(schedule, 650);
  cancel = () => window.clearTimeout(timer);
  return cancelIdle;
}
