import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/racing-sans-one/latin-400.css";
import "@fontsource/kalam/latin-400.css";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, ArrowUp, ArrowClockwise } from "@phosphor-icons/react";
import { cats, projects } from "../content";
import { DeskNotes } from "../scenes/DeskNotes";
import { DeskSample } from "../scenes/DeskSample";
import { JellyButton, Switcher, WindowPanel } from "./ui";
import { SoundKey, useSound } from "./sound";
import "./system.css";

const chapters = ["Identity", "Objects", "Cats", "Controls", "Specs"];

function Index() {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const sections = chapters.map((name) => document.getElementById(name)!);
    function update() {
      const bottom = window.scrollY + window.innerHeight;
      const firstBelow = sections.findIndex(
        (section) => section.getBoundingClientRect().top > 100,
      );
      setCurrent(
        firstBelow === -1 ||
          (window.scrollY > 0 &&
            bottom >= document.documentElement.scrollHeight - 1)
          ? chapters.length - 1
          : Math.max(0, firstBelow - 1),
      );
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  function jump(name: string) {
    const section = document.getElementById(name)!;
    section.scrollIntoView();
    section.focus({ preventScroll: true });
  }
  return (
    <nav className="catalog-index" aria-label="Design system">
      {chapters.map((name, i) => (
        <button
          key={name}
          aria-controls={name}
          aria-current={i === current ? "location" : undefined}
          onClick={() => jump(name)}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}

function Heading({
  index,
  title,
  children,
}: {
  index: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="catalog-heading">
      <span>{index}</span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

const colors = [
  ["Ice", "Daylight acrylic"],
  ["Sapphire", "Smoked Night acrylic"],
  ["Ruby", "Glossy primary actions"],
  ["VFD", "Active display tab"],
  ["Lychee", "Berry rose accent"],
  ["Cherry", "Pressed rim"],
  ["Cream", "Porcelain surface"],
  ["Ink", "Plum text"],
  ["Midnight", "LCD border"],
  ["Berry", "Keyboard focus"],
  ["Lemon", "Highlight"],
  ["Sky", "Baby blue accents"],
  ["Cyan", "Night navigation"],
  ["Mint", "Proof badges"],
  ["Plum", "Borders"],
  ["Jade", "Jade accent"],
  ["Milk", "Text on red"],
];
const samples = [
  ["Display", "Racing Sans One", "Rewind Rumble", "speed"],
  [
    "Body",
    "Mona Sans",
    "Systems engineering for AI workflows, paired with real product craft.",
    "body-type",
  ],
  ["Handwriting", "Kalam", "Momo, Gojo & Fuji", "pen"],
  ["UI", "Hubot Sans", "Open projects", "chrome-ui"],
  ["Telemetry", "Martian Mono", "LV. 03 · 68°F", "telemetry"],
  ["Labels", "Michroma", "Software Engineer", "label"],
];

function token(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue("--" + name)
    .trim();
}

function Identity() {
  const [role, setRole] = useState("Tap a swatch for its role");
  return (
    <section id="Identity" aria-label="Identity" tabIndex={-1}>
      <Heading index="01 / A" title="Color">
        <small aria-live="polite">{role}</small>
      </Heading>
      <div className="catalog-colors">
        {colors.map(([name, usage]) => {
          const key = name.toLowerCase();
          const label = "--" + key + " · " + usage;
          return (
            <button key={name} title={label} onClick={() => setRole(label)}>
              <i style={{ backgroundColor: "var(--" + key + ")" }} />
              {name}
              <code>
                {token(key)
                  .toUpperCase()
                  .replace(/^#FFF$/, "#FFFFFF")}
              </code>
            </button>
          );
        })}
      </div>
      <Heading index="01 / B" title="DH-2001 Chrome Spec" />
      <div className="type-specimen">
        <div>
          <small>Signature</small>
          Obsidian-ruby chrome
        </div>
        <span>
          <img
            className="catalog-wordmark"
            src="/art/wordmark-chrome.webp"
            alt="Derek Hertzell"
            width="1090"
            height="572"
            draggable={false}
          />
        </span>
      </div>
      {samples.map(([role, font, text, style]) => (
        <div key={role} className="type-specimen">
          <div>
            <small>{role}</small>
            {font}
          </div>
          <span className={style}>{text}</span>
        </div>
      ))}
      <div className="catalog-info">
        <b>Type roles</b>
        <p>
          Package 01 uses wide Hubot Sans on controls and Mona Sans for prose.
          Press Start 2P lives inside the pet LCD.
        </p>
      </div>
    </section>
  );
}

const objects = [
  {
    name: "Digital camera",
    art: "camera",
    route: "about",
    link: "About",
    story:
      "The jade ring rests on the camera. Press the left or right side of the dial to browse Derek’s camera roll.",
  },
  {
    name: "Pocket pet",
    art: "pocket-shell",
    route: "home",
    link: "Home",
    story:
      "Switch cats with the arrows and feed them with the heart. Tap Play on the LCD for a dino-style runner. Jump with the heart, duck with the right arrow and exit with the left.",
  },
  {
    name: "Floppy disk",
    art: "floppy",
    route: "resume",
    link: "Resume",
    story:
      "A single cherry-red floppy changes its handwritten label in Kalam as you load Experience, Education and Projects.",
  },
  {
    name: "Cat PCB",
    art: "cat-pcb",
    route: "home",
    link: "Home",
    story:
      "Open the cat circuit board on Home to read Under the Hood, a collection of build notes on the design, interactions and testing across DH-2001.",
  },
];

const legends = [
  "QWERTYUIOP",
  "ASDFGHJKL⌫",
  "⇧ZXCVBNM?↵",
  "Fn @ ♥ ( ␣ ) , . ! …",
].flatMap((row, i) => row.split(i === 3 ? " " : ""));

function Objects() {
  const [item, choose] = useState(objects[1]);
  const [card, setCard] = useState(1);
  const [open, setOpen] = useState(true);
  const { play } = useSound();
  return (
    <section id="Objects" aria-label="Objects" tabIndex={-1}>
      <Heading index="02 / A" title="On the desk">
        <small>Select an object</small>
      </Heading>
      <div className="catalog-strip">
        {objects.map((obj) => (
          <button
            key={obj.art}
            aria-pressed={obj === item}
            onClick={() => {
              choose(obj);
              play();
            }}
          >
            <img src={"/art/" + obj.art + ".webp"} alt={obj.name} />
          </button>
        ))}
      </div>
      <div className="catalog-info" aria-live="polite">
        <div>
          <h3>{item.name}</h3>
          <a href={"#" + item.route}>
            {item.link} <ArrowUpRight />
          </a>
        </div>
        <p>{item.story}</p>
      </div>
      <Heading index="02 / B" title="Desk notes" />
      <div className="catalog-notes">
        <DeskNotes />
        <p>
          Tap the graph paper to turn the page. Each sketch pairs a small detail
          from Derek’s life with a handwritten caption.
        </p>
      </div>
      <Heading index="02 / C" title="Cards & contact" />
      <div className="catalog-shelf">
        <div>
          <button
            className="catalog-cards"
            aria-label="Show next project"
            onClick={() => {
              setCard((card + 1) % projects.length);
              play();
            }}
          >
            {projects.map((project, i) => (
              <img
                key={project.repo}
                alt=""
                data-place={(i - card + projects.length) % projects.length}
                src={"/art/" + project.repo + ".webp"}
              />
            ))}
          </button>
          <h3>
            <a href="#projects">
              Project cards <ArrowUpRight />
            </a>
          </h3>
          <small aria-live="polite">
            {projects[card].name} · 0{card + 1} / 0{projects.length}
          </small>
          <p>
            Tap to cycle through the three product covers. The full deck adds
            seven OMSCS cards. Flip a card to open its links and spec sheet.
          </p>
        </div>
        <div>
          <button
            className="catalog-phone"
            aria-label="Toggle phone keyboard"
            aria-pressed={open}
            onClick={() => {
              setOpen(!open);
              play(open ? 320 : 620);
            }}
          >
            <span aria-hidden="true">
              <span>
                {legends.map((k) => (
                  <b key={k}>{k}</b>
                ))}
              </span>
            </span>
            <img alt="" src="/art/slider.webp" />
          </button>
          <h3>
            <a href="#contact">
              Slider phone <ArrowUpRight />
            </a>
          </h3>
          <small>Contact · QWERTY</small>
          <p>
            Tap to slide the screen. Both halves keep their size as the keyboard
            comes into view.
          </p>
        </div>
      </div>
    </section>
  );
}

const details = [
  ["Chrome", "45% 0%"],
  ["Jade", "84% 28%"],
  ["Ruby shell", "3% 62%"],
  ["Embroidery", "76% 69%"],
];
const personalities = {
  Momo: "Grumpy, a little too clever, and always one raised eyebrow ahead.",
  Gojo: "The baby. Full speed until he curls up in your lap.",
  Fuji: "A chatty tabby who startles easily and settles in for a cuddle.",
};

function Companions() {
  const [active, select] = useState<(typeof cats)[number]>(cats[0]);
  const [show, setShow] = useState(false);
  const { play } = useSound();
  function choose(name: string) {
    select(cats.find((c) => c.name === name)!);
    play();
  }
  return (
    <>
      <section id="Cats" aria-label="Cats" tabIndex={-1}>
        <Heading index="03 / A" title="Meet the crew">
          <small>Tap a charm</small>
        </Heading>
        <div className="catalog-cats">
          {cats.map((cat) => (
            <button
              key={cat.name}
              aria-pressed={cat === active}
              onClick={() => choose(cat.name)}
            >
              <span className="plush-detail" data-cat={cat.name} />
              <strong>{cat.name}</strong>
              <small>{cat.role.split(" · ")[0]}</small>
            </button>
          ))}
        </div>
        <div aria-live="polite" className="catalog-quote">
          <p className="chrome-ui">“{active.line}”</p>
          <p>{personalities[active.name]}</p>
        </div>
        <Heading index="03 / B" title="Material details" />
        <div className="catalog-materials">
          {details.map(([name, pos]) => (
            <div key={name}>
              <i style={{ backgroundPosition: pos }} />
              <b>{name}</b>
            </div>
          ))}
        </div>
        <div className="catalog-info">
          <b>Shared lighting</b>
          <p>
            The ring and shell catch sharp highlights. Plush fibers soften the
            same light. The jade and Fuji cast shadows on the camera and disk.
          </p>
        </div>
      </section>
      <section id="Controls" aria-label="Controls" tabIndex={-1}>
        <Heading index="04 / A" title="Try the controls" />
        <div className="catalog-tray">
          <Switcher
            label="Companion"
            options={cats.map((c) => c.name)}
            value={active.name}
            onChange={choose}
          />
          <SoundKey />
          <JellyButton
            aria-haspopup="dialog"
            onClick={() => {
              setShow(true);
              play();
            }}
          >
            Meet {active.name}
          </JellyButton>
          <JellyButton disabled>Locked</JellyButton>
        </div>
        <div className="catalog-info">
          <b>Ruby capsule</b>
          <p>
            A chrome rim frames the glossy red shell. Pressing it lowers the key
            by 3 px with motion enabled.
          </p>
        </div>
        <div className="catalog-info">
          <b>Cat selector</b>
          <p>
            The selected aluminum key lights up cyan. Press Meet to inspect the
            plush through a frosted panel. Drag the ridged MiniDisc spine to
            scroll longer panels.
          </p>
        </div>
        <div className="catalog-info">
          <b>Sound</b>
          <p>
            Off by default. Turn on the speaker to hear the shutter, disk drive,
            buttons and plush charms.
          </p>
        </div>
        <Motion />
      </section>
      {show && (
        <WindowPanel title={active.name} close={() => setShow(false)}>
          <div
            className="plush-detail"
            data-cat={active.name}
            role="img"
            aria-label={active.name + " plush"}
          />
          <p>{personalities[active.name]}</p>
        </WindowPanel>
      )}
    </>
  );
}

function Motion() {
  const [run, replay] = useState(0);
  const beats = [
    ["Press", token("quick")],
    ["Slide", "360ms"],
    ["Settle", token("settle")],
    ["Flip", "540ms"],
  ];
  return (
    <>
      <Heading index="04 / B" title="Motion">
        <button onClick={() => replay(run + 1)}>
          Replay <ArrowClockwise />
        </button>
      </Heading>
      <div key={run} className="catalog-motion" data-active={run > 0}>
        {beats.map(([name, duration]) => (
          <div key={name} className="catalog-info">
            <b>{name}</b>
            <span>
              <i style={{ animationDuration: duration }} />
            </span>
            <code>{duration}</code>
          </div>
        ))}
      </div>
      <p>
        Reduced motion makes state changes immediate. Charms swing with a damped
        spring. Buttons use {token("spring")}.
      </p>
    </>
  );
}

const seasons = [
  ["Spring", "Morning light with a blush tint and cool green shadows."],
  ["Summer", "Stronger sun, yellow highlights and a prism near the edge."],
  ["Fall", "Low amber light and warm, muted shadows."],
  ["Winter", "Frosted corners, cool blue light and a little warmth indoors."],
  [
    "Berkeley",
    "Time and weather change independently. Fog diffuses reflections. Rain cools the surface. Night deepens the blue shadows.",
  ],
];

function Specs() {
  return (
    <section id="Specs" aria-label="Specs" tabIndex={-1}>
      <Heading index="05 / A" title="Scale & space">
        <small>Pixels</small>
      </Heading>
      <div className="catalog-scale">
        {[1, 2, 3, 4, 6, 8, 12].map((step) => {
          const height = token("space-" + step);
          return (
            <div key={step}>
              <i style={{ height }} />
              <code>{height.replace("px", "")}</code>
            </div>
          );
        })}
      </div>
      <div className="catalog-info">
        <b>Page gutter</b>
        <code>{token("gutter")}</code>
      </div>
      <div className="catalog-info">
        <b>Bezel / pill</b>
        <code>
          {token("bezel")} / {token("pill")}
        </code>
      </div>
      <div className="catalog-info">
        <b>Tap target</b>
        <code>{token("tap")} minimum</code>
      </div>
      <div className="catalog-info">
        <b>Edge</b>
        <code>1px · current color at 22%</code>
      </div>
      <div className="catalog-info">
        <b>Keyboard focus</b>
        <code>3px Berry · 4px Milk halo</code>
      </div>
      <Heading index="05 / B" title="Light on the desk" />
      {seasons.map(([name, description]) => (
        <div className="catalog-info" key={name}>
          <b>{name}</b>
          <p>{description}</p>
        </div>
      ))}
    </section>
  );
}

export function System() {
  return (
    <article className="catalog">
      <DeskSample />
      <Index />
      <Identity />
      <Objects />
      <Companions />
      <Specs />
      <footer>
        <small>DH–2001 / Pocket</small>
        <button onClick={() => window.scrollTo(0, 0)}>
          Back to top <ArrowUp />
        </button>
      </footer>
    </article>
  );
}
