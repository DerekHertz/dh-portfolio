import "@fontsource/kalam/latin-400.css";
import { useEffect, useId, useState } from "react";
import { useSound } from "../system/sound";
import "./desk-notes.css";

const momoBoxSketch = (
  <>
    <path d="M15 48 4 39l17-5m43 3 15 4-9 10M16 46l29 6 24-5-3 22-23 6-26-7zM44 53l-1 21M15 46 8 56l28 7 8-10 7 8 21-5-3-9" />
    <path d="M20 43Q13 38 17 26l1-16 13 9q7-3 15-1L59 9l2 17q7 15-6 21M23 39c-6 0-7 14 0 14s8-13 0-14Zm31 3c-7 0-8 13-2 13s8-13 2-13ZM25 30l8 2m10 0 8-4m-8-5q5-5 9-2M28 31q0 6 3 1m16-1q3 4 3-2m-14 6 4 0-2 2-3 2m3-2 3 2M20 34l-9-2m11 5-12 1m44-4 12-3m-11 6 14 1" />
    <path stroke="#b93839" d="m24 66 10 2m-8 1 5 1M65 15l7-6m-5 11 8-2" />
  </>
);
const microscopeSketch = (
  <>
    <path d="M26 11l8-5 5 8-8 5zm-1 11 16-10 14 22-15 10zM43 43l4 7 9-6-4-7M31 31C3 40 11 63 27 68l-8 3-2 5 51-1-4-6-20-1Q15 57 34 41M35 55l31-1m-25 4 18-1M31 29c-11 4-6 18 4 14s6-17-4-14Z" />
    <path stroke="#b93839" d="m59 18 6-7m-1 12 9-3M42 61h12" />
  </>
);

const pages = [
  {
    title: "Resource contention",
    note: "Three cats, one sunbeam. Three coding agents, one repo.",
    sketch: (
      <>
        {[
          "translate(27 2)",
          "translate(1 40) rotate(-15 14 13)",
          "translate(52 40) rotate(16 14 13)",
        ].map((transform) => (
          <g key={transform} transform={transform}>
            <path d="M3 13 4 3l7 5q4-1 8 0l6-6 1 12c4 16-27 16-23-1ZM9 14v2m11-2v2m-7 2 2 1 2-2M5 18l-4 1m24-2 4 1" />
          </g>
        ))}
        <path
          stroke="#b93839"
          d="M32 34l18-1 1 18-19 1zM21 29l5 4m31 0 5-5M41 59l1 7m-6-25 10-3-8 8 8-2"
        />
      </>
    ),
  },
  {
    title: "Strict sandboxing",
    note: "Momo gets a box one size too small. Agents get isolated branches.",
    sketch: momoBoxSketch,
  },
  {
    title: "Fault injection",
    note: "I break my own tests on purpose so agents can't fake a pass.",
    sketch: microscopeSketch,
  },
  {
    title: "Momo’s office",
    note: "He insists on a box one size too small.",
    sketch: momoBoxSketch,
  },
  {
    title: "Unreliable nodes",
    note: "Coding agents fail like distributed workers, so I gate them like ones.",
    sketch: (
      <>
        <path d="M4 15h13c17 0 13 25 32 25M4 41l47-1M4 66h14c15 0 14-26 32-26M53 63l1-41 14-1 1 42m-19 1 22-1M57 31h9m-9 18h9M10 10l6 5-6 5m0 16 6 5-6 5m-1 15 6 5-6 5" />
        <path
          stroke="#b93839"
          d="m51 12 3 3 7-9M48 38l30 5-1 6-29-5zm7 2-4 4m12-3-4 4m12-3-4 4"
        />
      </>
    ),
  },
  {
    title: "Clean retries",
    note: "Flaky networks, half-finished agent runs—nothing ships without a safe retry.",
    sketch: (
      <>
        <path d="M34 39q15 5 32-1l-3 25c-1 8-25 8-26 1ZM66 43c18-6 14 17-2 14M29 70q20 6 43-1M34 39c2-6 27-7 32-1M42 30c-8-6 7-9 0-16m11 15c-8-8 8-9 0-19" />
        <path
          stroke="#b93839"
          d="M7 32c-1-15 19-20 26-7l-1-10m1 10-10-1M35 33c0 16-21 20-27 7l1 9m-1-9 10 1M46 53l4 4 6-8"
        />
      </>
    ),
  },
  {
    title: "Deadlock",
    note: "Two agents editing one file, or two cats eyeing the same box.",
    sketch: (
      <>
        <path d="M18 32l-1-15 47-2 1 17M18 51l2 15 46-2-1-15M5 42l27-1-9-8m9 8-9 9m54-10-27 1 9-10m-9 10 10 8" />
        <path
          stroke="#b93839"
          d="m35 27 4 6 3-10 3 9m-10 23 4-6 4 9 2-9M39 38l5 5m-5 0 5-5"
        />
      </>
    ),
  },
  {
    title: "Tamagotchi rules",
    note: "Feed coding agents clear specs and tests, or they make a mess.",
    sketch: (
      <>
        <path d="M30 13 17 14l-5 55 51 5 6-57-14-2M32 9l6 1q5-12 10 1l6 1-1 10-23-2zM22 30l9 1-1 9-9-1zM21 49l8 1-1 9-8-1zm18-15 19 2M38 41l11 1M36 54l19 2m-20 5 13 1" />
        <path stroke="#b93839" d="m20 32 5 6 13-13M19 52l5 5 11-12" />
      </>
    ),
  },
  {
    title: "Proof over vibes",
    note: "If a test can't fail on purpose, it doesn't get to guard main.",
    sketch: (
      <>
        <path d="M10 21Q30 17 41 7q13 11 31 13-1 39-30 55Q13 61 10 21ZM17 26q12-3 24-11 13 8 24 10-3 27-23 42Q21 54 17 26Z" />
        <path
          stroke="#b93839"
          strokeWidth="3.5"
          d="m28 40 10 11 18-22m-25 12 7 6 14-16"
        />
      </>
    ),
  },
];

function next(index: number) {
  return (index + 1) % pages.length;
}

export function DeskNotes() {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [motion] = useState(() =>
    window.matchMedia?.("(prefers-reduced-motion: reduce)"),
  );
  const [reduced, setReduced] = useState(motion?.matches ?? false);
  const auto = !hovered && !focused && !reduced;
  useEffect(() => {
    if (!motion) return;
    const update = () => setReduced(motion.matches);
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, [motion]);
  useEffect(() => {
    if (!auto) return;
    const timer = window.setTimeout(() => setIndex(next), 6500);
    return () => window.clearTimeout(timer);
  }, [auto, index]);
  const { play } = useSound();
  const page = pages[index];
  const description = useId();
  return (
    <button
      className="desk-notes"
      aria-label="Next desk note"
      aria-describedby={description}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={() => {
        setIndex(next);
        play();
      }}
    >
      <span
        id={description}
        className="sheet"
        aria-live={auto ? "off" : "polite"}
        aria-atomic="true"
      >
        <span className="ink" key={index}>
          <svg
            viewBox="0 0 82 82"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {page.sketch}
          </svg>
          <span>
            <strong>{page.title}</strong>
            {page.note}
          </span>
        </span>
        <span className="folio">
          {index + 1} / {pages.length} →
        </span>
      </span>
    </button>
  );
}
