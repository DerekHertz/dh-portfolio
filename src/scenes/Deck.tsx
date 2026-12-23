import {
  Suspense,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import {
  ArrowsClockwise,
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  ClipboardText,
} from "@phosphor-icons/react";
import { projectDeck, github, type ProjectCard } from "../content";
import { JellyButton } from "../system/ui";
import { useSound } from "../system/sound";
import { DeskTitle } from "./Desk";
import { CardBackFrame, CardFront } from "./CardFront";
import { SpecSheet } from "./routeModules";
import type { Selection } from "./deck3dEngine";
import { useFidelityTier } from "./useFidelityTier";
import { afterFirstPaint, hasFirstPaintSettled } from "./sceneAssets";
import { getDeck3dStage } from "./deckStageLoader";
// Also styles the always-visible paging button.
import "./spec-sheet.css";
import "./deck.css";

const independentCards = projectDeck.filter((card) => card.kind === "product");
const courseworkCards = projectDeck.filter(
  (card) => card.kind === "coursework",
);
const collections = [
  { name: "Independent Projects", cards: independentCards },
  { name: "OMSCS Coursework", cards: courseworkCards },
];

const captureSizes = {
  RewindRumble: { width: 1280, height: 720 },
  "after-class": { width: 1440, height: 900 },
  UnderWraps: { width: 780, height: 616 },
};

function useTilt(enabled: boolean) {
  const deck = useRef<HTMLDivElement>(null);
  const tilt = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  useEffect(() => {
    const el = deck.current!;
    if (!enabled) return;
    const state = tilt.current;
    let x = 0,
      y = 0,
      frame = 0,
      last = 0;
    function step(now: number) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const damping = Math.exp(-18 * dt);
      state.vx = (state.vx + (x - state.x) * 340 * dt) * damping;
      state.vy = (state.vy + (y - state.y) * 340 * dt) * damping;
      state.x += state.vx * dt;
      state.y += state.vy * dt;
      const settled =
        Math.hypot(x - state.x, y - state.y, state.vx, state.vy) < 0.002;
      if (settled) Object.assign(state, { x, y, vx: 0, vy: 0 });
      el.style.setProperty("--tilt-x", -state.y * 7 + "deg");
      el.style.setProperty("--tilt-y", state.x * 9 + "deg");
      el.style.setProperty("--beam-x", 50 + state.x * 45 + "%");
      el.style.setProperty("--beam-y", 50 + state.y * 45 + "%");
      frame = settled ? 0 : requestAnimationFrame(step);
    }
    function aim(event?: PointerEvent) {
      if (event?.type === "pointermove") {
        const box = el
          .querySelector('[data-offset="0"]')!
          .getBoundingClientRect();
        x = Math.max(
          -1,
          Math.min(1, (2 * (event.clientX - box.left)) / box.width - 1),
        );
        y = Math.max(
          -1,
          Math.min(1, (2 * (event.clientY - box.top)) / box.height - 1),
        );
      } else x = y = 0;
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    }
    const events = [
      "pointermove",
      "pointerleave",
      "pointercancel",
      "pointerup",
    ] as const;
    for (const name of events) el.addEventListener(name, aim);
    return () => {
      for (const name of events) el.removeEventListener(name, aim);
      cancelAnimationFrame(frame);
      Object.assign(state, { x: 0, y: 0, vx: 0, vy: 0 });
      for (const name of ["--tilt-x", "--tilt-y", "--beam-x", "--beam-y"])
        el.style.removeProperty(name);
    };
  }, [enabled]);
  return deck;
}

export function Deck() {
  // Shrinking a scrolled desk would clamp scrollY and jump the footer mid-transition.
  // Choose the framing once so flipping or paging never changes the scroll range.
  const [compact] = useState(() => window.scrollY === 0);
  const [sheet, setSheet] = useState<ProjectCard | null>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  const pagingTrigger = useRef<HTMLButtonElement>(null);
  function openSheet(event: MouseEvent<HTMLButtonElement>) {
    sheetTrigger.current = event.currentTarget;
    SpecSheet.open(() => setSheet(project));
    play(640);
  }
  const [collection, setCollection] = useState(0);
  const { cards } = collections[collection];
  const [selection, setSelection] = useState<Selection>({
    inspecting: false,
    selected: 0,
    flipped: false,
  });
  const { selected, flipped, inspecting } = selection;
  function setCard(card: Omit<Selection, "inspecting">) {
    setSelection({ ...card, inspecting: false });
  }
  const activeButton = useRef<HTMLButtonElement>(null);
  const focusCard = useRef(false);
  const { play } = useSound();
  const touch = useRef<number | null>(null);
  const project = cards[selected];
  const { reducedMotion, shaderDpr, pageHidden } = useFidelityTier();
  const [painted, setPainted] = useState(hasFirstPaintSettled);
  useEffect(
    () => (painted ? undefined : afterFirstPaint(() => setPainted(true))),
    [painted],
  );
  const [Deck3dStage] = useState(() => getDeck3dStage());
  const [ready, setReady] = useState(false);
  const animate = ready && !reducedMotion;
  const deck = useTilt(!reducedMotion && !sheet && !pageHidden && !ready);
  const label =
    project.kind === "coursework"
      ? `${project.course} · ${project.courseGroup}`
      : "Independent";
  const [prepared, prepare] = useState(false);
  const [outgoing, setOutgoing] = useState<number | null>(null);
  const outgoingTurn = useRef<HTMLDivElement>(null);
  const prepareBack = () => prepare(true);
  const flipIntent = {
    onPointerEnter: prepareBack,
    onFocus: prepareBack,
    onPointerDown: prepareBack,
  };
  useEffect(() => {
    if (outgoing === null) return;
    const turns = outgoingTurn.current?.getAnimations?.() ?? [];
    if (!turns.length) {
      setOutgoing(null);
      return;
    }
    let current = true;
    void Promise.allSettled(turns.map((turn) => turn.finished)).then(() => {
      if (current) setOutgoing(null);
    });
    return () => {
      current = false;
    };
  }, [outgoing]);
  function leaveCard() {
    if (flipped) setOutgoing(selected);
    prepare(false);
  }
  function switchCollection(next: number) {
    if (next === collection) return;
    setReady(false);
    setCollection(next);
    setCard({ selected: 0, flipped: false });
    prepare(false);
    setOutgoing(null);
    touch.current = null;
  }
  useLayoutEffect(() => {
    if (inspecting && animate) {
      deck.current
        ?.querySelector<HTMLButtonElement>(".inspect-key")
        ?.focus({ preventScroll: true });
    } else if (focusCard.current)
      activeButton.current?.focus({ preventScroll: true });
    focusCard.current = false;
  }, [selected, flipped, inspecting, animate, deck]);
  useLayoutEffect(() => {
    if (!sheet) return;
    // WindowPanel records the focused element in its mount effect. The card
    // back may have disappeared while the sheet was downloading.
    const button = sheetTrigger.current;
    const target =
      button?.isConnected && !button.closest("[inert], [hidden]")
        ? button
        : pagingTrigger.current;
    target?.focus({ preventScroll: true });
  }, [sheet]);
  function move(delta: number, fromDeck = false) {
    leaveCard();
    focusCard.current = fromDeck;
    setCard({
      selected: (selected + delta + cards.length) % cards.length,
      flipped: false,
    });
    if (!animate) play(delta > 0 ? 720 : 480);
  }
  function flip(index = selected) {
    leaveCard();
    focusCard.current = true;
    setCard({ selected: index, flipped: index !== selected || !flipped });
    if (!animate) play(850);
  }
  return (
    <>
      <section
        className="hero"
        data-compact={compact}
        aria-label="Project cards"
        onKeyDown={(e) => {
          if (animate && inspecting && e.key === "Tab")
            setSelection({ ...selection, inspecting: false });
          if (
            animate &&
            !e.repeat &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            (e.key.toLowerCase() === "i" || (e.key === "Escape" && inspecting))
          ) {
            setSelection({ ...selection, inspecting: !inspecting });
            return;
          }
          if (e.key === "Escape" && flipped) flip();
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const delta = e.key === "ArrowRight" ? 1 : -1;
            move(delta, !!(e.target as HTMLElement).closest(".deck"));
          }
        }}
      >
        <div className="intro">
          <div
            className="project-tabs"
            role="tablist"
            aria-label="Project collections"
          >
            {collections.map(({ name }, index) => (
              <button
                key={name}
                role="tab"
                id={`collection-${index}`}
                aria-selected={index === collection}
                aria-controls="project-panel"
                tabIndex={index === collection ? 0 : -1}
                onClick={() => switchCollection(index)}
                onKeyDown={(event) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? 1
                        : 1 - index;
                  switchCollection(next);
                  document.getElementById(`collection-${next}`)?.focus();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="project-panel"
            aria-labelledby={`collection-${collection}`}
            aria-live="polite"
            aria-atomic="true"
          >
            <div className="project-heading">
              <DeskTitle
                label={`${label}  ${String(selected + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`}
                name={project.name}
              />
              <a className="work-index-link" href="/work/">
                Work Index
              </a>
            </div>
            <p className="tagline">
              {projectDeck.map((card) => (
                <span key={card.id} aria-hidden={card.id !== project.id}>
                  {card.pitch}
                </span>
              ))}
            </p>
            <p className="front-hook">
              {projectDeck.map((card) => (
                <span key={card.id} aria-hidden={card.id !== project.id}>
                  {card.hook}
                </span>
              ))}
            </p>
          </div>
          <JellyButton {...flipIntent} onClick={() => flip()}>
            {flipped ? "Show front" : "Flip card"}{" "}
            <ArrowsClockwise weight="bold" />
          </JellyButton>
          <div className="paging">
            <button aria-label="Previous project" onClick={() => move(-1)}>
              <CaretLeft weight="fill" />
            </button>
            <button aria-label="Next project" onClick={() => move(1)}>
              <CaretRight weight="fill" />
            </button>
            <button
              ref={pagingTrigger}
              className="spec-key"
              aria-haspopup="dialog"
              onClick={openSheet}
            >
              <ClipboardText weight="duotone" /> Hardware Spec Sheet
            </button>
          </div>
        </div>
        <div
          className="deck"
          onTouchStart={(e) =>
            (touch.current = animate ? null : e.touches[0].clientX)
          }
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(dx) > 45) move(dx > 0 ? -1 : 1, true);
            touch.current = null;
          }}
          onTouchCancel={() => (touch.current = null)}
          ref={deck}
          data-painted={painted || flipped || prepared || reducedMotion}
          data-gpu={reducedMotion ? "reduced" : animate ? "ready" : "fallback"}
          data-inspecting={animate && inspecting}
        >
          {painted && !reducedMotion && (
            <Suspense fallback={null}>
              <Deck3dStage
                cards={cards}
                selection={selection}
                dpr={shaderDpr}
                onReady={setReady}
                onChange={(next) => {
                  if (next.selected !== selected) {
                    prepare(false);
                    focusCard.current = true;
                  }
                  setSelection(next);
                }}
              />
            </Suspense>
          )}
          {animate && (
            <button
              className="inspect-key"
              aria-label="Inspect card"
              aria-keyshortcuts="I"
              aria-pressed={inspecting}
              onClick={() =>
                setSelection({ ...selection, inspecting: !inspecting })
              }
            >
              {inspecting ? "Done" : "Inspect"}
            </button>
          )}
          {cards.map((card, i) => {
            const slot = (i - selected + cards.length) % cards.length;
            const offset = slot > cards.length / 2 ? slot - cards.length : slot;
            const back = offset === 0 && flipped;
            const visible = Math.abs(offset) <= 2;
            const renderBack =
              back || (offset === 0 && prepared) || i === outgoing;
            const course = card.kind === "coursework";
            return (
              <div
                key={card.id}
                hidden={!visible}
                data-slot={slot}
                data-offset={offset}
                data-back={back}
                data-project={card.id}
                data-kind={card.kind}
                className="trading-card"
              >
                <div
                  className="card-turn"
                  ref={i === outgoing ? outgoingTurn : null}
                >
                  <button
                    className="card-front"
                    ref={offset === 0 && !back ? activeButton : null}
                    aria-label={card.name}
                    aria-description={`No. ${card.slotNo}. Rank ${card.rank}. ${card.effectCopy} ${card.tags.join(" · ")}`}
                    aria-pressed={offset === 0}
                    tabIndex={offset === 0 ? 0 : -1}
                    aria-hidden={back || (animate && offset !== 0)}
                    inert={back || (animate && offset !== 0)}
                    {...(offset === 0 && flipIntent)}
                    onClick={() => flip(i)}
                  >
                    {visible && (
                      <CardFront card={card} priority={offset === 0} />
                    )}
                  </button>
                  <section
                    className="card-back"
                    aria-label={card.name + " details"}
                    aria-hidden={!back}
                    inert={!back}
                  >
                    {renderBack && (
                      <>
                        <CardBackFrame />
                        <div className="card-face">
                          <div className="card-head">
                            <span className="serial">
                              NO. {card.slotNo} ·{" "}
                              {course ? card.course : "SPECIFIED SLOT"}
                            </span>
                            <button
                              className="flip-back"
                              ref={back ? activeButton : null}
                              aria-label="Flip back"
                              onClick={() => flip()}
                            >
                              <ArrowsClockwise weight="bold" />
                            </button>
                          </div>
                          <span className="card-title">{card.name}</span>
                          <div className="card-print">
                            {"capture" in card && (
                              <img
                                className="card-demo"
                                {...captureSizes[card.id]}
                                {...card.capture}
                                draggable={false}
                              />
                            )}
                            <p>{card.pitch}</p>
                            <a
                              href={card.page}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {card.linkLabel} <ArrowUpRight weight="bold" />
                            </a>
                            {!course && (
                              <a
                                href={github + "/" + card.repo}
                                target="_blank"
                                rel="noreferrer"
                              >
                                GitHub repo <ArrowUpRight weight="bold" />
                              </a>
                            )}
                            <button
                              className="spec-key"
                              aria-haspopup="dialog"
                              onClick={openSheet}
                            >
                              Hardware Spec Sheet{" "}
                              <ClipboardText weight="bold" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </section>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {sheet && <SpecSheet project={sheet} close={() => setSheet(null)} />}
    </>
  );
}
