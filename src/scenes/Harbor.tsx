import { MagnifyingGlassPlus } from "@phosphor-icons/react";
import {
  memo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  advance,
  duck,
  initialRun,
  jump,
  recordRunnerHi,
  runnerMilestones,
  runnerSpeed,
  subscribeRunnerHi,
} from "./runnerEngine";
import { cats } from "../content";
import { PixelCat } from "./PixelCat";
import { Precipitation, type Lighting } from "./Lighting";

import {
  advanceCatGame,
  beatMs,
  fallMs,
  initialDough,
  initialGuard,
  knead,
  promptLane,
  readGameHi,
  rise,
  stepMs,
  sweetSpot,
  swat,
  type CatGame,
  type Dough,
  type Game,
  type Guard,
  type Lane,
} from "./catGames";
import "./cat-games.css";

type Cat = (typeof cats)[number];
const RunnerCat = memo(PixelCat);

export function Harbor({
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

function LCD({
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

type RunnerProps = {
  lighting: Lighting;
  cat: Cat;
  onFeed: () => void;
  exit: () => void;
  seen: Set<Game>;
  markSeen: (game: Game) => void;
};

export function Runner(props: RunnerProps) {
  return <GameScreen key={props.cat.name} {...props} />;
}

type PlayState = typeof initialRun | CatGame;
const shellKeys = ["prev", "feed", "next"] as const;
const lanes = [0, 1, 2] as const;
const labels = {
  runner: ["Exit runner", "Jump", "Duck"],
  kneader: ["Left Paw", "Bake", "Right Paw"],
  guard: ["Lane 1", "Lane 2", "Lane 3"],
};

const guides = {
  runner: {
    title: "Harbor Jump",
    goal: "Jump over boxes as speed climbs.",
    controls: "Space / ↑ or ♥ jump · ↓ or ▶ duck · Tap LCD to jump",
  },
  kneader: {
    title: "Dough Kneader",
    goal: "Follow ◀ / ▶ four times, then bake in the green zone.",
    controls: "← / → (A / D) or ◀ / ▶ knead · Space or ♥ bake",
  },
  guard: {
    title: "Guard Main",
    goal: "Swat red bugs before they reach main. Let green checks pass.",
    controls: "← / ↓ / → (A / S / D), ◀ / ♥ / ▶, or tap a lane",
  },
};

function playAction(run: PlayState, lane: Lane): PlayState {
  switch (run.game) {
    case "kneader":
      return knead(run, lane);
    case "guard":
      return swat(run, lane);
    case "runner":
      return lane === 1 ? jump(run) : duck(run);
  }
}

function modified(event: KeyboardEvent | ReactKeyboardEvent | ReactMouseEvent) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

function preventModifiedActivation(event: ReactKeyboardEvent) {
  const key = event.key.toLowerCase();
  if (modified(event) && (key === " " || key === "enter"))
    event.preventDefault();
}

function GameScreen({
  lighting,
  cat,
  onFeed,
  exit,
  seen,
  markSeen,
}: RunnerProps) {
  const [run, setRun] = useState<PlayState>(
    cat.name === "Fuji"
      ? initialDough
      : cat.name === "Momo"
        ? initialGuard
        : initialRun,
  );
  const { game, over, score } = run;
  const first = !seen.has(game);
  const [guiding, setGuiding] = useState(first);
  const guide = guides[game];
  function resume() {
    if (first) markSeen(game);
    setGuiding(false);
  }
  const high = useSyncExternalStore(subscribeRunnerHi, () => readGameHi(game));
  useLayoutEffect(() => recordRunnerHi(score, game), [score, game]);
  const milestone = runnerMilestones(score);
  const awarded = useRef(0);
  const levelUp = useEffectEvent(onFeed);
  useEffect(() => {
    for (let i = awarded.current; i < milestone; i++) levelUp();
    awarded.current = milestone;
  }, [milestone]);

  useEffect(() => {
    if (over || guiding) return;
    let last = performance.now();
    let remainder = 0;
    function tick(now: number) {
      const dt = Math.max(0, Math.min(50, now - last));
      last = now;
      if (!document.querySelector("dialog[open]")) {
        remainder += dt;
        const steps = Math.floor(remainder / stepMs);
        remainder -= steps * stepMs;
        setRun((prev) =>
          prev.game === "runner"
            ? advance(prev, dt)
            : advanceCatGame(prev, steps),
        );
      }
      frame = requestAnimationFrame(tick);
    }
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [over, guiding]);

  function play(lane: Lane) {
    if (game === "runner" && lane === 0) return exit();
    setRun((prev) => playAction(prev, lane));
  }
  const clickLane = (lane: Lane) => (event: ReactMouseEvent) => {
    if (!modified(event)) play(lane);
  };
  const keydown = useEffectEvent((event: KeyboardEvent) => {
    const editing = "input, textarea, select, [contenteditable]";
    const target =
      event.target instanceof Element ? event.target : document.activeElement;
    if (
      event.defaultPrevented ||
      modified(event) ||
      document.querySelector("dialog[open]") ||
      document.activeElement?.closest(editing) ||
      target?.closest(editing)
    )
      return;
    const key = event.key.toLowerCase();
    if (key === "escape") return guiding && !first ? resume() : exit();
    const control = target?.closest<HTMLElement>(
      'a, button, summary, [role="button"], [role="link"]',
    );
    if (guiding) {
      if (
        (key === " " || key === "enter") &&
        (!control || control.matches(".guide-start"))
      ) {
        event.preventDefault();
        if (!event.repeat) resume();
      }
      return;
    }
    if (control && !control.matches(".runner-field")) return;
    let lane: Lane;
    if (control && (key === " " || key === "enter"))
      lane = lanes[Number(control.dataset.lane)];
    else if ([" ", "arrowup", "w"].includes(key) || (key === "enter" && over))
      lane = 1;
    else if (game !== "runner" && ["a", "arrowleft"].includes(key)) lane = 0;
    else if (game !== "runner" && ["d", "arrowright"].includes(key)) lane = 2;
    else if (game !== "kneader" && ["arrowdown", "s"].includes(key))
      lane = game === "runner" ? 2 : 1;
    else return;
    event.preventDefault();
    if (!event.repeat) play(lane);
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => keydown(event);
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);

  const label = (lane: Lane) =>
    over && lane === 1 ? "Retry" : labels[game][lane];
  const action = run.game === "kneader" && !over ? promptLane(run) : 1;
  return (
    <>
      <LCD lighting={lighting} game={game}>
        <div className="runner" inert={guiding}>
          <div className="runner-hud">
            <span>
              SCORE<b>{String(score).padStart(4, "0")}</b>
            </span>
            <span>
              HI<b>{String(high).padStart(4, "0")}</b>
            </span>
          </div>
          {run.game === "runner" ? (
            <HarborTrack run={run} />
          ) : run.game === "kneader" ? (
            <Bakery dough={run} />
          ) : (
            <Terminal guard={run} />
          )}
          {over && (
            <div className="game-over" role="status">
              GAME OVER <b>RETRY</b>
            </div>
          )}
          {!guiding &&
            (game === "guard" && !over ? (
              lanes.map((lane) => (
                <button
                  key={lane}
                  className="runner-field guard-lane"
                  data-lane={lane}
                  autoFocus={lane === 1}
                  style={{ left: (lane * 100) / 3 + "%" }}
                  aria-label={label(lane) + " on LCD"}
                  onKeyDown={preventModifiedActivation}
                  onClick={clickLane(lane)}
                />
              ))
            ) : (
              <button
                className="runner-field"
                data-lane={action}
                autoFocus
                aria-label={label(action) + " on LCD"}
                onKeyDown={preventModifiedActivation}
                onClick={clickLane(action)}
              />
            ))}
        </div>
      </LCD>
      {guiding ? (
        <div className="game-guide" role="group" aria-labelledby="game-title">
          <h2 id="game-title">{guide.title}</h2>
          <p id="game-goal">{guide.goal}</p>
          <p id="game-controls">{guide.controls}</p>
          <div className="game-actions">
            <button
              autoFocus
              className="guide-start"
              aria-describedby="game-goal game-controls"
              onClick={resume}
            >
              {first ? "Start" : "Resume"}
            </button>
            <button className="runner-exit" onClick={exit}>
              Exit
            </button>
          </div>
        </div>
      ) : (
        <div className="game-actions">
          <button
            aria-label="How to play"
            title="How to play"
            onClick={() => setGuiding(true)}
          >
            ?
          </button>
          <button className="runner-exit" onClick={exit}>
            Exit
          </button>
        </div>
      )}
      {lanes.map((lane) => (
        <button
          key={lane}
          disabled={guiding}
          className={"key " + shellKeys[lane]}
          aria-label={label(lane)}
          title={label(lane)}
          onKeyDown={preventModifiedActivation}
          onClick={clickLane(lane)}
        />
      ))}
    </>
  );
}

function HarborTrack({ run }: { run: typeof initialRun }) {
  const pose = run.ducking ? "duck" : run.y || run.velocity ? "jump" : "run";
  return (
    <>
      <div className="runner-track">
        <span>{(runnerSpeed(run.elapsed) / runnerSpeed(0)).toFixed(1)}x</span>
      </div>
      <div
        className="runner-cat"
        data-pose={pose}
        style={{ transform: `translateY(-${run.y}cqw)` }}
      >
        <RunnerCat name="Gojo" fed={false} />
      </div>
      <svg
        className="runner-box"
        viewBox="0 0 13 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={{ left: run.box + "%" }}
      >
        <path fill="#241339" d="M0 0h13v12H0z" />
        <path fill="#d97a32" d="M1 1h11v10H1z" />
        <path fill="#ffbf62" d="M1 1h11v2H1zM1 4h8v6H1z" />
        <path fill="#fff4bd" d="M4 1h3v5H4z" />
        <path fill="#6e2f36" d="M2 8h3v1H2zM9 3h3v1H9z" />
      </svg>
    </>
  );
}

const Kitchen = memo(function Kitchen() {
  return (
    <svg
      className="kitchen"
      viewBox="0 0 100 60"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="butter-tile"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <path fill="#edb660" d="M0 0H14V14H0z" />
          <path fill="#ffebae" d="M1 1H14V14H1z" />
          <path fill="#fffad9" d="M1 1H14V3H3V11H1z" />
        </pattern>
      </defs>
      <path fill="url(#butter-tile)" d="M0 0H100V60H0z" />
      {/* Mortared brick arch, iron firebox and glowing coals */}
      <path fill="#592432" d="M0 7H8V4H31V7H37V12H41V18H44V39H0z" />
      <path fill="#d25832" d="M0 9H9V6H30V9H36V14H39V19H42V36H0z" />
      <path
        fill="#ff9f59"
        d="M0 9H9V7H30V9H10V12H0zM31 10H35V13H31zM39 20H42V23H39z"
      />
      <path
        stroke="#823034"
        strokeWidth="2"
        d="M0 18H12M0 26H10M0 34H44M14 5V14M25 5V14M36 12L30 18M32 23H43M33 30H43"
      />
      <path fill="#492036" d="M5 34V20H8V16H12V13H28V16H32V20H35V34z" />
      <path
        className="oven-fire"
        fill="#ff6124"
        d="M7 33V26H10V21H12V25H16V20H18V17H21V23H24V27H28V21H31V26H33V33z"
      />
      <path
        fill="#ffd535"
        d="M9 33V28H13V30H16V25H19V22H21V26H24V31H28V27H31V33z"
      />
      <path fill="#71302d" d="M0 36H100V60H0z" />
      <path fill="#cf743b" d="M0 38H100V46H0zM0 47H100V55H0z" />
      <path
        fill="#fca953"
        d="M0 38H100V40H0zM0 47H100V49H0zM2 43H20V44H2zM27 51H62V52H27z"
      />
      <path
        fill="#ffefce"
        d="M5 49H10V51H5zM12 47H15V49H12zM38 41H45V43H38zM44 48H65V50H44zM77 44H96V47H77zM89 50H94V52H89zM50 44H53V46H50z"
      />
      <path
        fill="#552433"
        d="M7 43V38H10V34H14V32H30V34H34V38H37V43H34V45H10V43z"
      />
      <path fill="#ffae37" d="M9 42V38H12V36H15V34H29V36H32V38H35V42z" />
      <path
        fill="#ffe893"
        d="M12 38H15V35H18V39H12zM21 34H24V38H21zM27 35H30V39H27z"
      />
      <path
        className="loaf-steam"
        stroke="#fffbe5"
        strokeWidth="2"
        fill="none"
        d="M14 30V27H12V24M21 29V25H19V21M28 31V28H26V25"
      />
    </svg>
  );
});

function Bakery({ dough }: { dough: Dough }) {
  const paw = promptLane(dough);
  return (
    <div className="bakery" role="group" aria-label="Dough Kneader">
      <Kitchen />
      <div className="baker" data-paw={paw}>
        <RunnerCat name="Fuji" fed={false} />
      </div>
      <svg
        className="dough"
        viewBox="0 0 32 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={{ height: 6 + dough.strokes * 1.5 + "%" }}
        preserveAspectRatio="none"
      >
        <path fill="#722e32" d="M0 11V6H3V3H7V1H25V3H29V6H32V11z" />
        <path fill="#ffe19a" d="M2 9V6H5V4H8V3H24V4H27V6H30V9z" />
        <path fill="#fffade" d="M5 7V5H9V3H23V5H12V7z" />
      </svg>
      <div className="bakes">
        <span aria-label={dough.hearts + " hearts"}>
          {"♥".repeat(dough.hearts)}
        </span>
        <span aria-label={dough.loaves + " loaves"}>x{dough.loaves}</span>
      </div>
      <div
        className="proof"
        role="meter"
        aria-label="Dough rise"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(rise(dough))}
      >
        <div style={{ width: rise(dough) + "%" }} />
        <i
          style={{
            left: sweetSpot[0] + "%",
            width: sweetSpot[1] - sweetSpot[0] + "%",
          }}
        />
        <b style={{ left: rise(dough) + "%" }} />
      </div>
      <div className="runner-track">
        <span aria-live="polite">{["◀ PAW", "♥ BAKE", "PAW ▶"][paw]}</span>
        {paw !== 1 && (
          <i
            style={{
              width: 50 * (1 - dough.elapsed / (2 * beatMs(dough))) + "%",
            }}
          />
        )}
      </div>
    </div>
  );
}

const CodeRain = memo(function CodeRain() {
  return (
    <div className="code-rain" aria-hidden="true">
      {Array.from("0A10F101C010").map((digit, i) => {
        const bits = digit + "01B0" + digit + "10F1";
        return (
          <span
            key={i}
            style={{
              animationDelay: -i * 0.76 + "s",
              animationDuration: 3 + (i % 4) + "s",
            }}
          >
            {bits + bits}
          </span>
        );
      })}
    </div>
  );
});

function Terminal({ guard }: { guard: Guard }) {
  return (
    <div
      className="terminal"
      role="group"
      aria-label="Guard Main. Swat bugs and let checks pass."
    >
      <CodeRain />
      <div className="drops">
        {guard.items.map((item) => (
          <svg
            key={item.id}
            viewBox="0 0 14 12"
            shapeRendering="crispEdges"
            aria-label={item.kind + " in lane " + (item.lane + 1)}
            role="img"
            data-kind={item.kind}
            style={{
              left: ((item.lane + 0.5) * 100) / 3 + "%",
              top: (item.progress / fallMs) * 100 + "%",
            }}
          >
            {item.kind === "bug" ? (
              <>
                <path
                  fill="#ff4659"
                  d="M3 0H5V2H9V0H11V2H10V4H12V3H14V5H12V6H14V8H12V9H14V11H12V10H10V12H4V10H2V11H0V9H2V8H0V6H2V5H0V3H2V4H4V2H3z"
                />
                <path fill="#230e26" d="M4 4H6V6H4zM8 4H10V6H8zM6 8H8V12H6z" />
                <path fill="#ffb78d" d="M4 2H10V3H4z" />
              </>
            ) : (
              <path
                fill="#69ffbc"
                d="M0 5H3V7H5V5H7V3H9V1H11V0H14V4H12V6H10V8H8V10H6V12H4V10H2V8H0z"
              />
            )}
          </svg>
        ))}
      </div>
      <div className="guard-line" aria-hidden="true">
        {(["◀", "♥", "▶"] as const).map((icon, lane) => (
          <span key={icon} data-active={guard.lastLane === lane || undefined}>
            {icon}
          </span>
        ))}
      </div>
      <div className="runner-track">
        <span
          className="patrol"
          style={
            {
              "--lane-x": ((guard.lastLane + 0.5) * 100) / 3 + "%",
              "--facing": guard.facing,
            } as CSSProperties
          }
          data-lane={guard.lastLane}
        >
          <span
            className="patrol-cat"
            data-swat={guard.swats ? (guard.swats % 2 ? "a" : "b") : undefined}
          >
            <RunnerCat name="Momo" fed={false} />
          </span>
        </span>
        main
      </div>
    </div>
  );
}
