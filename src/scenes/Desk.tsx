import "@fontsource/racing-sans-one/latin-400.css";
import {
  ArrowUpRight,
  FishSimple,
  Heart,
  PawPrint,
} from "@phosphor-icons/react";
import { type CSSProperties, useId, useSyncExternalStore } from "react";
import { readRunnerHi, subscribeRunnerHi } from "./runnerEngine";
import { cats, github, linkedin } from "../content";
import { WeatherKey, type Lighting } from "./Lighting";
import "./desk.css";

export function DeskFooter({
  level,
  lighting,
}: {
  level: number;
  lighting: Lighting;
}) {
  const high = useSyncExternalStore(subscribeRunnerHi, readRunnerHi);
  return (
    <footer className="foot">
      <div className="level pixel">
        <FishSimple weight="fill" />
        {cats.map((cat) => (
          <Heart key={cat.name} weight="fill" />
        ))}
        <span aria-live="polite">LV. {String(level).padStart(2, "0")}</span>
        <span title="Pocket pet high score">
          HI {String(high).padStart(4, "0")}
        </span>
      </div>
      <WeatherKey lighting={lighting} />
      <div className="socials">
        <a href="/work/">Work Index</a>
        <a href={github}>
          GitHub <ArrowUpRight weight="bold" />
        </a>
        <a href={linkedin}>
          LinkedIn <ArrowUpRight weight="bold" />
        </a>
      </div>
    </footer>
  );
}

export function DeskTitle({ label, name }: { label: string; name: string }) {
  // Keep conjunctions with the phrase they introduce.
  const breaks = [...name.matchAll(/ /g)]
    .map((match) => match.index)
    .filter((i) => !name.slice(0, i).endsWith(" and"));
  const middle = name.length / 2;
  const split = breaks.sort(
    (a, b) => Math.abs(a - middle) - Math.abs(b - middle),
  )[0];
  const first = split === undefined ? name : name.slice(0, split);
  const last = split === undefined ? "" : name.slice(split + 1);
  return (
    <>
      <p className="label">
        <PawPrint weight="fill" />
        {label}
      </p>
      <h1
        className="orbit-title"
        aria-label={name}
        style={
          {
            "--line-length": Math.max(first.length, last.length),
          } as CSSProperties
        }
      >
        <Orbit />
        <span>{first}</span>
        {last && (
          <>
            {" "}
            <span>{last}</span>
          </>
        )}
      </h1>
    </>
  );
}
export function Orbit() {
  const id = useId();
  return (
    <svg
      viewBox="0 0 500 270"
      className="orbit"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="15%" y2="100%">
          {[
            "#34273b",
            "#cdcde0",
            "#fff",
            "#666477",
            "#252439",
            "#f2bda1",
            "#fffcfa",
            "#9792b6",
            "#484055",
            "#f9d2b4",
            "#fff",
            "#666885",
          ].map((color, i) => (
            <stop key={i} offset={i / 11} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <path
        d="M119 78 C280 13 481 0 477 51 C471 117 121 266 45 260 C1 256 71 182 102 163 C69 194 17 252 49 253 C138 253 461 111 470 51 C476 12 307 14 119 78Z"
        fill={"url(#" + id + ")"}
        stroke="#514757"
        strokeWidth=".75"
      />
      <path
        d="M160 61 C267 23 368 16 427 22 M44 257 C115 262 298 183 380 130"
        fill="none"
        stroke="white"
        opacity=".78"
        strokeWidth="1.2"
      />
      <image href="/art/chrome.svg" x="378" y="-10" width="68" height="68" />
    </svg>
  );
}
