import { useCharmPhysics } from "./useCharmPhysics";
import type { Game } from "./catGames";
import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { PawPrint } from "@phosphor-icons/react";
import { type Lighting } from "./Lighting";
import { Harbor, Runner } from "./Harbor";
import { Collection } from "./Collection";
import { DeskNotes } from "./DeskNotes";
import { cats, projects } from "../content";
import { JellyButton, Switcher, WindowPanel } from "../system/ui";
import { useSound } from "../system/sound";
import "./pocket.css";
import { CatPcb } from "./CatPcb";
import { routeIntent } from "./sceneAssets";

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
                  src={"/art/" + repo + ".webp"}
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
              setWorkbench(true);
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
                  width="1024"
                  height="1024"
                  alt="Cherry-red pocket pet"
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
                      start={() => setPlaying(true)}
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
                {cats.map(({ name }, i) => (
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
                      src={"/art/charm-" + name.toLowerCase() + ".webp"}
                      draggable={false}
                      alt=""
                    />
                  </button>
                ))}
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
