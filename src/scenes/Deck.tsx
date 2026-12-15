import { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  ArrowsClockwise,
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  ClipboardText,
} from "@phosphor-icons/react";
import { projectDeck, github } from "../content";
import { JellyButton } from "../system/ui";
import { useSound } from "../system/sound";
import { DeskTitle } from "./Desk";
import { CardFrame, CardFront, cardStock } from "./CardFront";
import { SpecSheet } from "./SpecSheet";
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

export function Deck() {
  // Shrinking a scrolled desk would clamp scrollY and jump the footer mid-transition.
  // Choose the framing once so flipping or paging never changes the scroll range.
  const [compact] = useState(() => window.scrollY === 0);
  const [inspecting, setInspecting] = useState(false);
  function openSheet() {
    setInspecting(true);
    play(640);
  }
  const [collection, setCollection] = useState(0);
  const { cards } = collections[collection];
  const [{ selected, flipped }, setCard] = useState({
    selected: 0,
    flipped: false,
  });
  const activeButton = useRef<HTMLButtonElement>(null);
  const focusCard = useRef(false);
  const { play } = useSound();
  const touch = useRef<number | null>(null);
  const project = cards[selected];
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
    setCollection(next);
    setCard({ selected: 0, flipped: false });
    prepare(false);
    setOutgoing(null);
    touch.current = null;
  }
  useLayoutEffect(() => {
    if (focusCard.current) activeButton.current?.focus({ preventScroll: true });
    focusCard.current = false;
  }, [selected, flipped]);
  function move(delta: number, fromDeck = false) {
    leaveCard();
    focusCard.current = fromDeck;
    setCard({
      selected: (selected + delta + cards.length) % cards.length,
      flipped: false,
    });
    play(delta > 0 ? 720 : 480);
  }
  function flip(index = selected) {
    leaveCard();
    focusCard.current = true;
    setCard({ selected: index, flipped: index !== selected || !flipped });
    play(850);
  }
  return (
    <>
      <section
        className="hero"
        data-compact={compact}
        aria-label="Project cards"
        onKeyDown={(e) => {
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
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(dx) > 45) move(dx > 0 ? -1 : 1, true);
            touch.current = null;
          }}
          onTouchCancel={() => (touch.current = null)}
          onPointerMove={(e) => {
            if (e.pointerType === "touch") return;
            const deck = e.currentTarget;
            const bounds = deck.getBoundingClientRect();
            const x = (e.clientX - bounds.left) / bounds.width;
            const y = (e.clientY - bounds.top) / bounds.height;
            deck.style.setProperty("--beam", (1 - x) * 100 + "%");
            deck.style.setProperty("--tilt", (0.5 - y) * 9 + "deg");
          }}
        >
          {cardStock}
          {cards.map((card, i) => {
            const slot = (i - selected + cards.length) % cards.length;
            const offset = slot > cards.length / 2 ? slot - cards.length : slot;
            const back = offset === 0 && flipped;
            const visible = Math.abs(offset) <= 2;
            const renderBack =
              back || (offset === 0 && prepared) || i === outgoing;
            const serial = "DH-" + String(i + 1).padStart(3, "0");
            const course = card.kind === "coursework";

            const heading = renderBack && (
              <>
                <span className="serial">
                  {course ? (
                    "OMSCS · " + card.course
                  ) : (
                    <>
                      {serial}
                      <span>✦ PROJECT</span>
                    </>
                  )}
                </span>
                <span className="card-title">{card.name}</span>
              </>
            );
            return (
              <div
                key={card.id}
                hidden={!visible}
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
                    aria-description={card.tags.join(" · ")}
                    aria-pressed={offset === 0}
                    tabIndex={offset === 0 ? 0 : -1}
                    aria-hidden={back}
                    inert={back}
                    {...(offset === 0 && flipIntent)}
                    onClick={() => flip(i)}
                  >
                    {visible && <CardFront card={card} serial={serial} />}
                  </button>
                  <section
                    className="card-back"
                    aria-label={card.name + " details"}
                    aria-hidden={!back}
                    inert={!back}
                  >
                    {renderBack && (
                      <>
                        <CardFrame id={card.id} />
                        <div className="card-face">
                          {heading}
                          <button
                            className="flip-back"
                            ref={back ? activeButton : null}
                            aria-label="Flip back"
                            onClick={() => flip()}
                          >
                            <ArrowsClockwise weight="bold" />
                          </button>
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
      {inspecting && (
        <SpecSheet project={project} close={() => setInspecting(false)} />
      )}
    </>
  );
}
