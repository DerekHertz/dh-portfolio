import {
  Component,
  type ReactNode,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { SceneStage } from "./scenes/SceneStage";
import { SoundProvider, SoundKey } from "./system/sound";
import { DeskFooter } from "./scenes/Desk";
import { Precipitation, useLighting } from "./scenes/Lighting";
import { currentRoute, pages, publicPages, type Page } from "./routes";
import { promoteRoute, routeIntent, scheduleIdle } from "./scenes/sceneAssets";
import {
  Pocket,
  Deck,
  Contact,
  About,
  Resume,
  System,
  preloadRoute,
  Runner,
  SpecSheet,
  CatPcb,
} from "./scenes/routeModules";
import "./styles.css";

// Synchronous component fixtures mount App directly, bypassing main.tsx.
if (import.meta.env.MODE === "test") {
  await Promise.all([
    ...Object.keys(publicPages).map((page) => preloadRoute(page as Page)),
    Runner.preload(),
    CatPcb.preload(),
    SpecSheet.preload(),
  ]);
}

function focusHeading() {
  const title = document.querySelector("main h1");
  if (title instanceof HTMLElement) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
}

class RouteBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        {currentRoute() === "system" ? "Design system" : "Page"} unavailable.{" "}
        <button onClick={() => window.location.reload()}>Retry</button>
      </p>
    ) : (
      this.props.children
    );
  }
}

function CatalogHeading() {
  useLayoutEffect(focusHeading, []);
  return null;
}

function Catalog({ focus }: { focus: boolean }) {
  const [entering] = useState(focus);
  return (
    <Suspense fallback={<p role="status">Loading design system…</p>}>
      <System />
      {entering && <CatalogHeading />}
    </Suspense>
  );
}

function Shell() {
  const [screen, setScreen] = useState(currentRoute);
  const previous = useRef(screen);
  const [level, setLevel] = useState(3);
  const lighting = useLighting(screen !== "system");
  const promote = useEffectEvent((page: Page) =>
    promoteRoute(page, lighting.conditions.night),
  );
  useEffect(() => scheduleIdle(screen), [screen]);
  useEffect(() => {
    let generation = 0;
    async function navigate() {
      const request = ++generation;
      const next = currentRoute();
      promote(next);
      if (next === previous.current) return;
      await preloadRoute(next);
      const current = () => request === generation && currentRoute() === next;
      if (!current()) return;
      if (
        next !== "system" &&
        previous.current !== "system" &&
        document.startViewTransition &&
        window.matchMedia("(prefers-reduced-motion: no-preference)").matches
      ) {
        const transition = document.startViewTransition(() => {
          if (current()) flushSync(() => setScreen(currentRoute()));
        });
        // A newer hash can supersede the snapshot before it is ready. The
        // superseded callback must never mount an unloaded destination.
        transition.ready.catch((error) => {
          if (error.name !== "AbortError") throw error;
        });
      } else {
        flushSync(() => setScreen(next));
      }
    }
    window.addEventListener("hashchange", navigate);
    if (currentRoute() !== previous.current) void navigate();
    return () => {
      generation++;
      window.removeEventListener("hashchange", navigate);
    };
  }, []);
  useLayoutEffect(() => {
    if (previous.current === screen) return;
    if (screen === "system" || previous.current === "system")
      window.scrollTo(0, 0);
    previous.current = screen;
    if (screen !== "system") focusHeading();
  }, [screen]);
  useEffect(() => {
    document.title =
      "Derek Hertzell • " +
      (screen === "home" ? "Software Engineer" : pages[screen]);
  }, [screen]);
  return (
    <main
      className={"page " + screen + (screen === "system" ? "" : " tabletop")}
      data-season={screen !== "system" ? lighting.settings.season : undefined}
      data-light={screen !== "system" ? lighting.light : undefined}
      data-sky={screen !== "system" ? lighting.conditions.sky : undefined}
    >
      {screen !== "system" && <Precipitation {...lighting.conditions} />}
      <header className="nav">
        <a className="brand" href="#home" aria-label="Derek Hertzell home">
          <svg viewBox="0 0 106 50" fill="currentColor" aria-hidden="true">
            <path d="M22 16 36 2Q39-1 41 3L48 15 38 8ZM58 15 76 2Q80-1 80 4L81 16 75 8Z" />
            <path
              fillRule="evenodd"
              d="M29 18H45Q61 18 52 32T31 44H15ZM38 23 29 39H32Q37 39 41 31T41 23Z"
            />
            <path d="M61 18H72L67 28H76L81 18H92L78 44H67L73 33H64L58 44H47Z" />
            <path d="M24 30C-12 44 0 57 63 42 4 55-10 46 24 30" />
            <circle
              cx="98"
              cy="20"
              r="4.2"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.8"
            />
            <path
              d="M96 20H100M98 18V22"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
        </a>
        <nav aria-label="Main">
          {Object.entries(publicPages).map(([key, title]) => (
            <a
              href={"#" + key}
              {...routeIntent(key as Page)}
              key={key}
              aria-current={key === screen ? "page" : undefined}
            >
              {title}
            </a>
          ))}
        </nav>
        <SoundKey />
      </header>
      {screen === "system" ? (
        <RouteBoundary key={screen}>
          <Catalog focus={previous.current !== "system"} />
        </RouteBoundary>
      ) : (
        <SceneStage route={screen} lighting={lighting}>
          <RouteBoundary key={screen}>
            <Suspense fallback={null}>
              {screen === "home" ? (
                <Pocket
                  level={level}
                  onFeed={() => setLevel((n) => n + 1)}
                  lighting={lighting}
                />
              ) : screen === "projects" ? (
                <Deck />
              ) : screen === "about" ? (
                <About />
              ) : screen === "resume" ? (
                <Resume />
              ) : (
                <Contact />
              )}
            </Suspense>
          </RouteBoundary>
        </SceneStage>
      )}
      {screen !== "system" && <DeskFooter level={level} lighting={lighting} />}
    </main>
  );
}
export function App() {
  return (
    <SoundProvider>
      <Shell />
    </SoundProvider>
  );
}
