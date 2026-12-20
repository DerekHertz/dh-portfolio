import "@fontsource/press-start-2p/latin-400.css";
import { useCharmPhysics } from "./useCharmPhysics";
import type { Game } from "./catGames";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { MagnifyingGlassPlus, PawPrint } from "@phosphor-icons/react";
import { PixelCat } from "./PixelCat";
import { Precipitation, type Lighting } from "./Lighting";
import { Runner, CatPcb } from "./routeModules";
import { Collection, matchReflection } from "./Collection";
import { DeskNotes } from "./DeskNotes";
import { cats, projects } from "../content";
import { JellyButton, Switcher, WindowPanel } from "../system/ui";
import { useSound } from "../system/sound";
// The PCB trigger and note placement are visible before its dialog opens.
import "./cat-pcb.css";
import "./pocket.css";
import { routeIntent } from "./sceneAssets";

const charmSizes = {
  Momo: { width: 710, height: 837 },
  Gojo: { width: 756, height: 736 },
  Fuji: { width: 694, height: 875 },
};

export function Pocket({
  level,
  onFeed,
  lighting,
}: {
  level: number;
  onFeed: () => void;
  lighting: Lighting;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [fed, setFed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState<Set<Game>>(() => new Set());
  const [media] = useState(() =>
    window.matchMedia?.(
      "(max-width: 700px), (hover: none) and (pointer: coarse)",
    ),
  );
  const [enlarged, setEnlarged] = useState(media?.matches ?? false);
  useLayoutEffect(() => {
    if (!media) return;
    const sync = () => setEnlarged(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [media]);
  const staged = playing && enlarged;
  const [inspecting, setInspecting] = useState(false);
  const [workbench, setWorkbench] = useState(false);
  useLayoutEffect(() => {
    // Restore the opener before WindowPanel captures focus on a cold load.
    if (workbench)
      document.querySelector<HTMLButtonElement>(".cat-pcb")?.focus({
        preventScroll: true,
      });
  }, [workbench]);
  const { device, impulse, nudge } = useCharmPhysics();
  useLayoutEffect(() => {
    if (!staged) return;
    const { scrollX, scrollY } = window;
    const background: HTMLElement[] = [];
    for (
      let node = device.current?.parentElement;
      node && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement!.children) {
        if (
          sibling !== node &&
          sibling instanceof HTMLElement &&
          !sibling.inert
        ) {
          sibling.inert = true;
          background.push(sibling);
        }
      }
    }
    return () => {
      for (const el of background) el.inert = false;
      window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
    };
  }, [staged, device]);
  const { play } = useSound();
  function exitRunner() {
    flushSync(() => setPlaying(false));
    device.current
      ?.querySelector<HTMLButtonElement>(".lcd-play")
      ?.focus({ preventScroll: true });
  }
  function select(index: number) {
    const next = (index + cats.length) % cats.length;
    setSelected(next);
    setFed(false);
    impulse.current(next, next === 0 ? 180 : -180);
    play("boop");
  }
  function feed() {
    onFeed();
    setSelected(selected ?? 1);
    setFed(true);
    cats.forEach((_, i) => impulse.current(i, i === 1 ? -180 : 150));
    play("boop");
  }
  const active = cats[selected ?? 1];
  return (
    <>
      <section className="hero">
        <div className="intro">
          <p className="label">
            <PawPrint weight="fill" /> Software Engineer{" "}
            <span className="location">Berkeley, CA · Bay Area</span>
          </p>
          <h1 className="signature">
            <img
              src="/art/wordmark-chrome.webp"
              srcSet="/art/wordmark-chrome-640.webp 640w, /art/wordmark-chrome.webp 1090w"
              sizes="(max-width: 700px) 84vw, 34vw"
              alt="Derek Hertzell"
              width="1090"
              height="572"
              fetchPriority="high"
              draggable={false}
            />
          </h1>
          <p className="tagline">
            I build AI and full-stack products, with a systems engineer’s eye
            for what can break.
          </p>
          <JellyButton
            aria-label="Open projects"
            {...routeIntent("projects")}
            onClick={() => {
              play();
              window.location.hash = "projects";
            }}
          >
            <span className="project-fan" aria-hidden="true">
              {projects.map(({ repo }) => (
                <img
                  key={repo}
                  src={"/art/fan/" + repo + ".webp"}
                  width="180"
                  height="278"
                  decoding="async"
                  fetchPriority="low"
                  alt=""
                  draggable="false"
                />
              ))}
            </span>
            Open projects
          </JellyButton>
        </div>
        <div className="desk-objects">
          <Collection
            onInspect={() => {
              play(640);
              CatPcb.open(() => setWorkbench(true));
            }}
          >
            <div
              className="play-stage"
              role={staged ? "dialog" : undefined}
              aria-modal={staged || undefined}
              aria-label={staged ? active.name + " game" : undefined}
            >
              <section ref={device} aria-label="Pocket pet" className="device">
                <span className="ring-glint" aria-hidden="true" />
                <img
                  src="/art/pocket-shell.webp"
                  srcSet="/art/pocket-shell-512.webp 512w, /art/pocket-shell.webp 1024w"
                  sizes="(max-width: 700px) 62vw, 35vw"
                  width="1024"
                  height="1024"
                  alt="Cherry-red pocket pet"
                  onLoad={matchReflection}
                  fetchPriority="high"
                />
                {playing ? (
                  <Runner
                    lighting={lighting}
                    cat={active}
                    onFeed={onFeed}
                    exit={exitRunner}
                    seen={seen}
                    markSeen={(game) =>
                      setSeen((prev) => new Set(prev).add(game))
                    }
                  />
                ) : (
                  <>
                    <Harbor
                      start={() => Runner.open(() => setPlaying(true))}
                      lighting={lighting}
                      cat={active}
                      selected={selected !== null}
                      fed={fed}
                      level={level}
                      inspect={() => setInspecting(true)}
                    />
                    {level >= 5 && (
                      <div
                        className="milestone"
                        role="status"
                        key={Math.floor(level / 5)}
                      >
                        <PawPrint weight="fill" aria-hidden="true" />
                        Paw badge {Math.floor(level / 5)}
                        {fed && level % 5 === 0 && <strong>Level up!</strong>}
                      </div>
                    )}
                    <button
                      className="key prev"
                      aria-label="Previous cat"
                      title="Previous cat"
                      onClick={() => select((selected ?? 1) - 1)}
                    />
                    <button
                      className="key feed"
                      aria-label="Feed pet"
                      title="Feed pet"
                      onClick={feed}
                    />
                    <button
                      className="key next"
                      aria-label="Next cat"
                      title="Next cat"
                      onClick={() => select((selected ?? 1) + 1)}
                    />
                  </>
                )}
                {cats.map(({ name }, i) => {
                  const src = "/art/charm-" + name.toLowerCase();
                  const { width, height } = charmSizes[name];
                  return (
                    <button
                      key={name}
                      className={"charm " + name}
                      data-name={name}
                      aria-label={"Meet " + name}
                      aria-pressed={i === selected}
                      onPointerMove={(e) => nudge(i, e)}
                      onClick={() => select(i)}
                    >
                      <img
                        src={src + ".webp"}
                        srcSet={`${src}-360.webp 360w, ${src}.webp ${width}w`}
                        sizes="(max-width: 700px) 28vw, 10vw"
                        width={width}
                        height={height}
                        draggable={false}
                        alt=""
                      />
                    </button>
                  );
                })}
              </section>
            </div>
          </Collection>
          <DeskNotes />
        </div>
      </section>
      {workbench && <CatPcb close={() => setWorkbench(false)} />}
      {inspecting && (
        <WindowPanel title={active.name} close={() => setInspecting(false)}>
          <div
            className="plush-detail"
            data-cat={active.name}
            role="img"
            aria-label={active.name + " plush with embroidered features"}
          />
          <p>{active.role}</p>
          <Switcher
            label="Inspect a plush"
            options={cats.map((cat) => cat.name)}
            value={active.name}
            onChange={(name) =>
              select(cats.findIndex((cat) => cat.name === name))
            }
          />
        </WindowPanel>
      )}
    </>
  );
}

type Cat = (typeof cats)[number];
function Harbor({
  lighting,
  cat,
  selected,
  fed,
  level,
  inspect,
  start,
}: {
  lighting: Lighting;
  cat: Cat;
  selected: boolean;
  fed: boolean;
  level: number;
  inspect: () => void;
  start: () => void;
}) {
  const line = fed
    ? cat.name + " +1 HP"
    : selected
      ? cat.line
      : "Feed me code!";
  return (
    <LCD lighting={lighting}>
      <button className="lcd-play" onClick={start}>
        Play
      </button>
      <div className="resident" key={cat.name + level} aria-hidden="true">
        <PixelCat name={cat.name} fed={fed} />
      </div>
      {fed && (
        <div className="feed-fx" key={level} aria-hidden="true">
          ♥
        </div>
      )}
      <div role="status" className="dialogue">
        <button
          className="speech"
          aria-haspopup="dialog"
          aria-label={line + " See " + cat.name + " up close"}
          onClick={inspect}
        >
          {selected && !fed && <b>{cat.name}</b>}
          <span key={cat.name + level}>{line}</span>
          <MagnifyingGlassPlus aria-hidden="true" weight="bold" />
        </button>
      </div>
    </LCD>
  );
}

export function LCD({
  lighting,
  children,
  game,
}: {
  game?: Game;
  lighting: Lighting;
  children: ReactNode;
}) {
  return (
    <div
      className="lcd"
      data-game={game}
      data-light={lighting.light}
      data-sky={lighting.settings.sky}
    >
      {(!game || game === "runner") && (
        <div className="harbor" aria-hidden="true">
          {lighting.conditions.night && <div className="stars" />}
          <div className="ripples" />
          <svg className="junk" viewBox="0 0 32 22" shapeRendering="crispEdges">
            <path d="M0 20H32V21H0" fill="#e3feff" />
            <path
              d="M1 15H31L27 20H6ZM8 4H9V16H8ZM19 0H20V17H19Z"
              fill="#0e183c"
            />
            <path d="M4 16H29L27 18H6Z" fill="#b72335" />
            <path
              d="M9 3L3 8V13L12 14V8ZM20 1L15 6V13L28 14L26 7Z"
              fill="#ff4b38"
              stroke="#4d1730"
            />
            <path d="M4 9H11M4 11H12M16 7H26M15 10H27" stroke="#992034" />
          </svg>
          <Precipitation {...lighting.conditions} />
        </div>
      )}
      {children}
    </div>
  );
}
