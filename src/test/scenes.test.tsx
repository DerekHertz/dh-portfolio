// @vitest-environment jsdom
import { beforeAll, beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { App } from "../App";
import { projectDeck } from "../content";
import { berkeleyClock } from "../scenes/Lighting";
import { parseWeather } from "../scenes/Weather";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.scrollTo = vi.fn();
});
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

function button(name: string | RegExp) {
  return screen.getByRole("button", { name });
}
function visit(route: string) {
  history.replaceState(null, "", "/#" + route);
  render(<App />);
  return userEvent.setup();
}

it("names the Home heading through the chrome wordmark", () => {
  visit("home");
  const heading = screen.getByRole("heading", {
    level: 1,
    name: "Derek Hertzell",
  });
  const wordmark = within(heading).getByRole("img", { name: "Derek Hertzell" });
  expect(wordmark).toHaveAttribute("src", "/art/wordmark-chrome.webp");
  expect(wordmark).toHaveAttribute("draggable", "false");
  expect(screen.getByText(/Software Engineer/)).toHaveTextContent(
    "Software Engineer Berkeley, CA · Bay Area",
  );
  expect(
    screen.getByText(
      "I build AI and full-stack products, with a systems engineer’s eye for what can break.",
    ),
  ).toBeVisible();
  expect(screen.queryByText(/Building reliable developer automation/)).toBeNull();
});

it("keeps the five public links in order and marks only the current page", async () => {
  const user = visit("home");
  const nav = within(screen.getByRole("navigation", { name: "Main" }));
  for (const route of ["home", "projects", "about", "resume", "contact"]) {
    const target = nav
      .getAllByRole("link")
      .find((link) => link.getAttribute("href") === "#" + route)!;
    if (route !== "home") await user.click(target);
    await waitFor(() => expect(target).toHaveAttribute("aria-current", "page"));
    expect(nav.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Home",
      "Projects",
      "About",
      "Resume",
      "Contact",
    ]);
    expect(nav.getAllByRole("link", { current: "page" })).toHaveLength(1);
  }
});

it("reframes the same desk and hands focus to the destination heading", async () => {
  const user = visit("home");
  const stage = document.querySelector(".scene-stage");
  expect(stage).toHaveAttribute("data-focus", "home");
  const canvas = stage!.querySelector("canvas");
  expect(canvas).toHaveAttribute("aria-hidden", "true");
  for (const route of ["about", "resume", "projects", "contact", "home"]) {
    await user.click(
      document.querySelector<HTMLAnchorElement>(`nav a[href="#${route}"]`)!,
    );
    await waitFor(() => expect(stage).toHaveAttribute("data-focus", route));
    expect(stage!.querySelector("canvas")).toBe(canvas);
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  }
});

it("cycles through Derek’s desk notes without resetting the pet", async () => {
  const user = visit("home");
  await user.click(button("Meet Momo"));
  await user.click(button("Feed pet"));
  const note = button("Next desk note");

  const notes = [
    [
      "Resource contention",
      "Three cats, one sunbeam. Three coding agents, one repo.",
    ],
    [
      "Strict sandboxing",
      "Momo gets a box one size too small. Agents get isolated branches.",
    ],
    [
      "Fault injection",
      "I break my own tests on purpose so agents can't fake a pass.",
    ],
    ["Momo’s office", "He insists on a box one size too small."],
    [
      "Unreliable nodes",
      "Coding agents fail like distributed workers, so I gate them like ones.",
    ],
    [
      "Clean retries",
      "Flaky networks, half-finished agent runs—nothing ships without a safe retry.",
    ],
    [
      "Deadlock",
      "Two agents editing one file, or two cats eyeing the same box.",
    ],
    [
      "Tamagotchi rules",
      "Feed coding agents clear specs and tests, or they make a mess.",
    ],
    [
      "Proof over vibes",
      "If a test can't fail on purpose, it doesn't get to guard main.",
    ],
  ];
  for (const [i, [title, copy]] of notes.entries()) {
    expect(note.querySelector("strong")?.textContent).toBe(title);
    expect(note).toHaveTextContent(copy);
    expect(note).toHaveTextContent(i + 1 + " / 9 →");
    if (i === 0) await user.click(note);
    else await user.keyboard(i % 2 ? "{Enter}" : " ");
  }
  expect(note).toHaveTextContent(notes[0][0]);
  expect(screen.getByText("Momo +1 HP")).toBeVisible();
});

it("switches companions, feeds the selected plush and updates the level", async () => {
  const user = visit("home");
  await user.click(button("Meet Fuji"));
  expect(screen.getByText("Stay close, okay?")).toBeVisible();
  await user.click(button("Next cat"));
  expect(button("Meet Momo")).toHaveAttribute("aria-pressed", "true");
  await user.click(button("Feed pet"));
  expect(screen.getByText("Momo +1 HP")).toBeVisible();
  expect(screen.getByText("LV. 04")).toBeVisible();
  await user.click(button("Previous cat"));
  expect(button("Meet Fuji")).toHaveAttribute("aria-pressed", "true");
});

it("starts only from the LCD and restores the pet on shell exit or Escape", () => {
  visit("home");
  expect(button("Feed pet")).toBeVisible();
  expect(screen.queryByText("SCORE")).toBeNull();
  const lcd = document.querySelector(".device .lcd")!;
  expect(lcd).toContainElement(button("Play"));
  fireEvent.click(button("Meet Gojo"));
  fireEvent.click(button("Play"));
  fireEvent.click(button("Start"));
  expect(document.querySelector(".runner .pixel-cat")).toHaveAttribute(
    "data-cat",
    "Gojo",
  );
  fireEvent.click(button("Jump"));
  expect(document.querySelector(".runner-cat")).toHaveAttribute(
    "data-pose",
    "jump",
  );
  fireEvent.click(button("Duck"));
  expect(document.querySelector(".runner-cat")).toHaveAttribute(
    "data-pose",
    "duck",
  );
  fireEvent.click(button("Exit runner"));
  expect(button(/See Gojo up close/)).toBeVisible();
  expect(button("Play")).toHaveFocus();
  fireEvent.click(button("Play"));
  const input = document.body.appendChild(document.createElement("input"));
  expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true);
  expect(document.querySelector(".runner-cat")).toHaveAttribute(
    "data-pose",
    "run",
  );
  input.remove();
  fireEvent.click(button(/Berkeley weather/));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByText("SCORE")).toBeVisible();
  fireEvent.click(button("Close"));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(button("Feed pet")).toBeVisible();
});

it("remembers guides independently when switching charms", () => {
  visit("home");
  for (const cat of ["Gojo", "Momo", "Fuji"]) {
    fireEvent.click(button("Meet " + cat));
    fireEvent.click(button("Play"));
    fireEvent.click(button("Start"));
    fireEvent.click(button("Exit"));
  }
  fireEvent.click(button("Meet Gojo"));
  fireEvent.click(button("Play"));
  expect(button("Jump on LCD")).toHaveFocus();
});

it("jumps with the keyboard, awards one level per 100 and retries after impact", () => {
  vi.useFakeTimers();
  try {
    visit("home");
    fireEvent.click(button("Play"));
    fireEvent.click(button("Start"));
    const tick = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    tick(1600);
    expect(fireEvent.keyDown(window, { key: " " })).toBe(false);
    expect(document.querySelector(".runner-cat")).toHaveAttribute(
      "data-pose",
      "jump",
    );
    tick(1600);
    expect(screen.getByText("LV. 04")).toBeVisible();
    tick(2500);
    expect(screen.getByText("GAME OVER")).toBeVisible();
    expect(screen.getByText("LV. 04")).toBeVisible();
    expect(screen.getByText(/^HI 01\d\d$/)).toBeVisible();
    fireEvent.click(button("Retry"));
    expect(screen.queryByText("GAME OVER")).toBeNull();
    fireEvent.click(button("Exit"));
    expect(button("Play")).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});

it("inspects the stitching and keeps the last plush selected on return", async () => {
  const user = visit("home");
  await user.click(button("Meet Gojo"));
  const zoom = button(/See Gojo up close/);
  await user.click(zoom);
  const detail = within(screen.getByRole("dialog", { name: "Gojo" }));
  await user.click(detail.getByRole("button", { name: "Momo" }));
  expect(detail.getByRole("img", { name: /Momo plush/ })).toBeVisible();
  await user.click(detail.getByRole("button", { name: "Fuji" }));
  expect(detail.getByText(/chatty cuddlebug/)).toBeVisible();
  await user.click(button("Close"));
  expect(zoom).toHaveFocus();
  expect(button("Meet Fuji")).toHaveAttribute("aria-pressed", "true");
  await user.click(button("Feed pet"));
  expect(screen.getByText("Fuji +1 HP")).toBeVisible();
});

it("shows the five current scenes and restores focus after a sample dialog", async () => {
  const user = visit("system");
  const nav = within(screen.getByRole("navigation", { name: "Main" }));
  expect(nav.getAllByRole("link")).toHaveLength(5);
  expect(nav.queryByRole("link", { current: "page" })).toBeNull();
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual(
    expect.arrayContaining([
      "#home",
      "#about",
      "#resume",
      "#projects",
      "#contact",
    ]),
  );
  expect(screen.queryByRole("link", { name: /arcade|macintosh/i })).toBeNull();
  await user.click(await screen.findByRole("button", { name: "Gojo" }));
  const trigger = button("Meet Gojo");
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Gojo" })).toBeVisible();
  await user.click(button("Close"));
  expect(trigger).toHaveFocus();
});

it("previews the catalog lighting independently of the live desk", async () => {
  const user = visit("system");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Design system" }),
  ).toBeVisible();
  await user.selectOptions(screen.getByLabelText("Season"), "Fall");
  await user.selectOptions(screen.getByLabelText("Light"), "Night");
  await user.selectOptions(screen.getByLabelText("Weather"), "rain");
  expect(screen.getByLabelText("Light")).toHaveValue("Night");
  expect(screen.getByLabelText("Season")).toHaveValue("Fall");
  await user.click(button("Floppy disk"));
  const label = screen.getByText(/handwritten label/);
  expect(label).toBeVisible();
  expect(label).toHaveTextContent(/single cherry-red floppy.*Kalam.*Projects/);
  await user.click(button("Toggle phone keyboard"));
  expect(button("Toggle phone keyboard")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await user.click(screen.getByRole("link", { name: "Home · Pocket pet" }));
  expect(await screen.findByText(/Offline/)).toBeVisible();
  expect(screen.getByRole("main")).toHaveAttribute("data-sky", "clear");
});

it("navigates from the landing page to projects without losing sound preference", async () => {
  const user = visit("home");
  await user.click(button("Sound"));
  await user.click(button("Open projects"));
  expect(
    await screen.findByRole("heading", { name: "Rewind Rumble" }),
  ).toBeVisible();
  expect(button("Sound")).toHaveAttribute("aria-pressed", "true");
  expect(await screen.findByText(/Offline/)).toBeVisible();
});

it("opens the camera from the desk and cycles through the roll in both directions", async () => {
  const user = visit("home");
  await user.click(screen.getByRole("link", { name: "Camera · About Derek" }));

  expect(await screen.findByRole("heading", { name: "Work" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Life" })).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
  for (const [control, shot] of [
    ["Next photo", "02/02"],
    ["Camera right", "01/02"],
    ["Next photo", "02/02"],
    ["Camera left", "01/02"],
    ["Previous photo", "02/02"],
  ]) {
    await user.click(button(control));
    expect(document.querySelector(".exif")).toHaveTextContent(shot);
  }
  for (const copy of [
    "I'm a software engineer and Georgia Tech MSCS student focused on Computing Systems. Day to day, I build full-stack software with AI agents—bringing systems thinking, automated verification, and product craft into how that software gets made.",
    "I started in biotech with a biological sciences degree from ASU, where a programming-for-biologists class (and later Harvard's CS50) got me hooked on software. While running high-throughput lab experiments at Terray Therapeutics and studying programming at night, I shipped my first production web app to replace our filing cabinet of paper lab forms, built computer vision tools for barcode scanning and microarray chip reading, and grew into a Process Engineer role before diving into systems engineering full-time.",
    "I'm based in Berkeley and open to full-time software engineering roles (backend/systems, applied AI, or full-stack) as well as Summer 2027 graduate internships. Even if you aren't hiring, I'm always happy to talk shop about systems and agent workflows—or grab coffee in the Bay Area.",
    "Offline, I play everything from MMOs to MOBAs, bake bread and cookies, and hunt for good coffee and hikes. I also live with roughly 100 tropical plants (anthuriums and monsteras), an outdoor garden, and three very opinionated cats who show up throughout this site.",
  ])
    expect(screen.getByText(copy)).toBeVisible();
  await user.click(screen.getByRole("link", { name: "See my projects" }));
  expect(
    await screen.findByRole("region", { name: "Project cards" }),
  ).toBeVisible();
});

it("introduces Derek and opens the build notes from About", async () => {
  const user = visit("about");
  expect(screen.getByRole("heading", { name: "Hi, I’m Derek." })).toBeVisible();
  expect(
    screen.getByText(
      "Production software for biotech scientists → AI products and systems work → Georgia Tech OMSCS.",
    ),
  ).toBeInTheDocument();
  const trigger = button("Under the Hood");
  expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Under the Hood" });
  await user.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(trigger).toHaveFocus();
});

it("pairs the Visitors Log with the camera on About", () => {
  visit("about");
  const about = screen.getByRole("region", { name: "About" });
  expect(
    within(about).getByRole("heading", { name: "Visitors Log" }),
  ).toBeVisible();
  expect(
    within(about).getByRole("button", { name: "Photo index" }),
  ).toBeVisible();
  expect(about).not.toHaveTextContent(/yellow.?stone|trail.?log|rang[e]r/i);
  expect(
    within(screen.getByRole("navigation")).getAllByRole("link"),
  ).toHaveLength(5);
});

it("validates the Visitors Log, counts remaining characters and previews a removable local stamp", async () => {
  const user = visit("about");
  const trigger = button("Sign the log");
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Sign the Visitors Log" });
  const name = screen.getByRole("textbox", { name: "Name" });
  const from = screen.getByRole("textbox", { name: "From" });
  const note = screen.getByRole("textbox", { name: "Note" });
  const save = button("Save preview");
  await user.type(name, "  ");
  await user.type(note, "  ");
  await user.click(save);
  expect(within(dialog).getByRole("alert")).toHaveTextContent(/name/i);
  expect(name).toHaveFocus();
  await user.type(name, "Kit ");
  await user.click(save);
  expect(within(dialog).getByRole("alert")).toHaveTextContent(/note/i);
  expect(note).toHaveFocus();
  for (const [field, limit] of [
    [name, 32],
    [from, 36],
    [note, 140],
  ] as const) {
    await user.clear(field);
    await user.paste("x".repeat(limit + 1));
    expect(field).toHaveValue("x".repeat(limit));
  }
  expect(screen.getByText("0 remaining")).toBeVisible();
  for (const [field, value] of [
    [name, " Kit "],
    [from, " Oakland "],
    [note, " Hi, Fuji! "],
  ] as const) {
    await user.clear(field);
    await user.type(field, value);
  }
  for (const stamp of ["Paw", "Star", "Floppy"]) {
    await user.click(screen.getByRole("radio", { name: stamp }));
  }
  await user.click(save);
  expect(trigger).toHaveFocus();
  expect(dialog).not.toBeInTheDocument();
  expect(screen.getByText("Pending approval")).toBeVisible();
  expect(screen.getByText("Hi, Fuji!")).toBeVisible();
  cleanup();
  const returning = visit("about");
  const entry = screen.getByText("Hi, Fuji!").closest("article")!;
  expect(entry).toHaveTextContent("Pending approval");
  expect(entry).toHaveTextContent("— Kit · Oakland");
  expect(entry.querySelector('[data-stamp="Floppy"]')).toBeVisible();
  await returning.click(button(/Remove.*Kit/));
  expect(screen.queryByText("Pending approval")).toBeNull();
  cleanup();
  visit("about");
  expect(screen.queryByText("Hi, Fuji!")).toBeNull();
});

it("keeps Visitors Log previews across remounts with storage blocked", async () => {
  const blocked = () => {
    throw new Error("Storage disabled");
  };
  const read = vi
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(blocked);
  const write = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(blocked);
  try {
    const user = visit("about");
    await user.click(button("Sign the log"));
    await user.type(screen.getByLabelText("Name"), "Sam");
    await user.type(screen.getByLabelText("Note"), "Hello, Gojo!");
    await user.click(button("Save preview"));
    cleanup();
    visit("about");
    expect(screen.getByText("Hello, Gojo!")).toBeVisible();
    await user.click(button(/Remove.*Sam/));
    expect(screen.queryByText("Hello, Gojo!")).toBeNull();
  } finally {
    read.mockRestore();
    write.mockRestore();
  }
});

it("opens the floppy and changes the resume section", async () => {
  const user = visit("home");
  await user.click(screen.getByRole("link", { name: "Floppy disk · Resume" }));
  expect(
    await screen.findByRole("heading", { name: "Terray Therapeutics" }),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).toBeNull();
  for (const copy of [
    "Process Engineer (Software Automation)",
    "May 2024 – Apr 2026",
    "Built Python computer vision pipelines (OpenCV, EasyOCR) and automated verification checks to catch barcode and microarray errors before high-throughput runs.",
    "Research Associate",
    "Sep 2022 – May 2024",
    "Shipped an internal production web app replacing paper post-experiment forms with a searchable digital record, alongside high-throughput screening.",
  ])
    expect(screen.getByText(copy)).toBeVisible();
  await user.click(button("Next resume section"));
  expect(screen.getByRole("heading", { name: "Georgia Tech" })).toBeVisible();
  for (const copy of [
    "M.S. Computer Science",
    "In progress · Expected May 2028",
    "Computing Systems · OS, Distributed Systems & Networks",
    "Western Governors University",
    "B.S. Computer Science",
    "Completed Dec 2025",
    "Arizona State University",
    "B.S. Biological Sciences",
    "Completed May 2022",
  ])
    expect(screen.getByText(copy)).toBeVisible();
  await user.click(button("Projects"));
  for (const copy of [
    "Living-room TV party game controlled by phones over local Wi-Fi, gated by 64 automated crowd physics simulations.",
    "Active-recall study companion for YouTube lectures, backed by a 76-state TLA+ verified save-and-retry flow.",
    "Shared group gift wishlists enforced by Postgres concurrency tests and automated privacy mutation checks.",
  ])
    expect(screen.getByText(copy)).toBeVisible();
  expect(screen.getByRole("link", { name: "Under Wraps" })).toBeVisible();
  await user.click(button("Next resume section"));
  expect(
    screen.getByRole("heading", { name: "Terray Therapeutics" }),
  ).toBeVisible();
});

it("opens the current project deck from an old arcade bookmark", () => {
  visit("arcade");
  expect(screen.getByRole("region", { name: "Project cards" })).toBeVisible();
});

it("opens About from an old desktop bookmark", async () => {
  visit("desktop");
  expect(screen.getByRole("region", { name: "About" })).toBeVisible();
});

it("changes season at Berkeley midnight even for a visitor in another time zone", () => {
  expect(berkeleyClock(new Date("2026-03-01T07:59:00Z"))).toEqual({
    season: "Winter",
    night: true,
  });
  expect(berkeleyClock(new Date("2026-03-01T08:00:00Z")).season).toBe("Spring");
  expect(berkeleyClock(new Date("2026-06-01T19:00:00Z"))).toEqual({
    season: "Summer",
    night: false,
  });
  expect(berkeleyClock(new Date("2026-09-01T07:00:00Z")).season).toBe("Fall");
  expect(berkeleyClock(new Date("2026-12-01T08:00:00Z")).season).toBe("Winter");
});

const forecast = {
  temperature_2m: 45.8,
  weather_code: 61,
  cloud_cover: 80,
  wind_speed_10m: 8,
  is_day: 0,
  time: "2026-12-11T22:15",
};
it("opens each hardware spec from the intro and card back and keeps proof navigation inside the sheet", async () => {
  const user = visit("projects");
  for (const [name, metric, proof] of [
    ["Rewind Rumble", "64 simulated avatar cases", "crowdPush.test.ts"],
    ["After Class", "76 finish-and-save states", "check-review-end.sh"],
    [
      "Under Wraps",
      "10-way claim race · 4 privacy variants",
      "pnpm test:redaction-mutants",
    ],
  ]) {
    await user.click(button("Hardware Spec Sheet"));
    const sheet = screen.getByRole("dialog", { name });
    expect(within(sheet).getByText(metric)).toBeVisible();
    for (const name of ["What it is", "Approach", "Trade-offs", "Verification"])
      expect(within(sheet).getByRole("heading", { name })).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Inspect Proof" }));
    expect(within(sheet).getByRole("tabpanel")).toHaveTextContent(proof);
    await user.keyboard("{ArrowLeft}");
    expect(within(sheet).getByRole("tabpanel")).toHaveTextContent(metric);
    await user.keyboard("{End}");
    expect(within(sheet).getByRole("tabpanel")).toHaveTextContent(proof);
    await user.keyboard("{Home}");
    expect(within(sheet).getByRole("tabpanel")).toHaveTextContent(metric);
    await user.click(button("Close"));
    await user.click(button("Flip card"));
    const reverse = within(
      screen.getByRole("region", { name: name + " details" }),
    );
    const trigger = reverse.getByRole("button", {
      name: "Hardware Spec Sheet",
    });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name })).toHaveTextContent(metric);
    await user.click(button("Close"));
    expect(trigger).toHaveFocus();
    await user.click(button("Next project"));
  }
});

it("opens the site-wide build notes from the Cat PCB and returns focus on close", async () => {
  const user = visit("home");
  const pcb = button("Cat PCB · Under the Hood");
  await user.click(pcb);
  const dialog = screen.getByRole("dialog", { name: "Under the Hood" });
  expect(dialog).toHaveTextContent("How DH-2001 is built");
  expect(dialog.querySelector(".hood-callout")).toHaveTextContent(
    /tactile.*layered 2\.5D renders.*WebGL2 window light.*spring physics.*full 3D scene/i,
  );
  expect(dialog).not.toHaveTextContent(/Placeholder notes|Mochi/i);
  expect(
    within(dialog)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent),
  ).toEqual([
    "Architecture & Craft",
    "Agent Workflow",
    "Verification Design",
  ]);
  expect(
    within(dialog)
      .getAllByRole("list")
      .map((list) =>
        within(list)
          .getAllByRole("listitem")
          .map((item) => item.textContent),
      ),
  ).toEqual([
    [
      "I kept the translucent shells and embroidered charms in separate image layers so the window light can move without washing out the stitching.",
      "All five routes pan across one desk backed by the Pocket design guide (shared tokens, 44 px targets, reduced-motion overrides), and live Berkeley weather degrades cleanly to CSS skies if the GPU context or forecast fails.",
    ],
    [
      "Locked design constraints and small scoped tickets guide parallel implementer agents in isolated branches, with a second reviewer triggered only on large, risky, or architectural diffs.",
      "Every commit passes one automated merge gate (exhaustive draft verification, TypeScript, build, component tests, GPU browser motion checks, and a stale-test scan) that issues a commit-bound receipt before merge.",
    ],
    [
      "I measure layout in a GPU browser throughout card flips and phone slides at phone and desktop widths. For Contact’s editor, I compare edits against an independent oracle and run a mutation check that fails if a broken edit slips through.",
      "Browser checks also catch rain outside the window panes and dialogs that lose keyboard focus. An offline check keeps private details out of the resume.",
    ],
  ]);
  await user.click(button("Close"));
  expect(dialog).not.toBeInTheDocument();
  expect(pcb).toHaveFocus();
});

it("keeps probes, internal counts and the system link out of the build notes", async () => {
  const user = visit("home");
  await user.click(button("Cat PCB · Under the Hood"));
  const dialog = screen.getByRole("dialog", { name: "Under the Hood" });
  expect(dialog).not.toHaveTextContent(
    /Try it|1,696,698|Test draft|UTF-16|Open-Meteo Outage|Sample layout/i,
  );
  expect(dialog).not.toHaveTextContent(
    /Codex|Claude|Cursor|Copilot|Gemini|GPT|Opus|Sonnet|Haiku|hand[- ]?(wrote|written|coded)|wrote (all )?the code/i,
  );
  expect(
    dialog.querySelector('input, [role="switch"], a[href="#system"]'),
  ).toBeNull();
});
it("interprets rain, snow and nighttime from the Berkeley forecast", () => {
  expect(parseWeather(forecast)).toMatchObject({
    night: true,
    sky: "rain",
    degrees: 46,
  });
  expect(parseWeather({ ...forecast, weather_code: 75 })).toMatchObject({
    sky: "snow",
  });
  expect(() => parseWeather({})).toThrow(Error);
});

it("uses the same weather on the harbor and project desk and restores live weather", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ current: forecast }) });
  vi.stubGlobal("fetch", fetch);
  const user = visit("home");
  await user.click(
    await screen.findByRole("button", { name: /Berkeley weather · 46°F/ }),
  );
  await user.selectOptions(screen.getByLabelText("Weather"), "fog");
  expect(screen.getByRole("main")).toHaveAttribute("data-light", "night");
  await user.selectOptions(screen.getByLabelText("Light"), "Day");
  await user.selectOptions(screen.getByLabelText("Season"), "Spring");
  await user.click(button("Close"));
  expect(screen.getByRole("main")).toHaveAttribute("data-light", "fog");
  await user.click(button("Feed pet"));
  await user.click(button("Open projects"));
  await screen.findByRole("heading", { name: "Rewind Rumble" });
  expect(screen.getByRole("main")).toHaveAttribute("data-light", "fog");
  expect(screen.getByText("LV. 04")).toBeVisible();
  expect(screen.getByRole("main")).toHaveAttribute("data-season", "Spring");
  await user.click(button(/Berkeley weather/));
  await user.click(button("Live"));
  await user.click(button("Close"));
  expect(screen.getByRole("main")).toHaveAttribute("data-light", "night");
  expect(screen.getByRole("main")).toHaveAttribute("data-sky", "rain");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("cycles ten projects with the approved back, spec and public links for each", async () => {
  const user = visit("projects");
  expect(projectDeck).toHaveLength(10);
  const independent = screen.getByRole("tab", {
    name: "Independent Projects",
    selected: true,
  });
  expect(document.querySelectorAll(".card-front > .card-plate")).toHaveLength(
    3,
  );
  for (const [i, card] of projectDeck.entries()) {
    if (i === 3)
      await user.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    const front = button(card.name);
    expect(front).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: card.name })).toBeVisible();
    expect(document.querySelector(".intro .label")).toHaveTextContent(
      card.kind === "coursework"
        ? `${card.course} · ${card.courseGroup} 0${i - 2} / 07`
        : `Independent 0${i + 1} / 03`,
    );
    expect(
      document.querySelector(".tagline [aria-hidden=false]")?.textContent,
    ).toBe(card.pitch);
    expect(
      document.querySelector(".front-hook [aria-hidden=false]")?.textContent,
    ).toBe(card.hook);
    expect(front.querySelector(".card-effect")).toHaveTextContent(card.effectCopy);
    expect(front.querySelector("img.card-plate")).toHaveAttribute(
      "src",
      "/art/deck/" + card.id + ".webp",
    );
    expect(
      [...front.querySelectorAll(".card-lettering span")]
        .map((row) => row.textContent)
        .join(" "),
    ).toBe(card.name);
    await user.click(front);
    const back = screen.getByRole("region", { name: card.name + " details" });
    expect(back.querySelector("p")?.textContent).toBe(card.pitch);
    await user.click(
      within(back).getByRole("button", { name: "Hardware Spec Sheet" }),
    );
    const sheet = screen.getByRole("dialog", { name: card.fullTitle });
    expect(
      [...sheet.querySelectorAll("section")].map((section) => [
        section.querySelector("h3")?.textContent,
        section.querySelector("p")?.textContent,
      ]),
    ).toEqual([
      ["What it is", card.spec.overview],
      ["Approach", card.spec.approach],
      ["Trade-offs", card.spec.tradeoffs],
      ["Verification", card.spec.verified],
    ]);
    expect(card.pitch.length).toBeLessThanOrEqual(95);
    expect(card.hook.length).toBeLessThanOrEqual(44);
    expect(sheet).not.toHaveTextContent(/placeholder|coming soon/i);
    if (card.kind === "product") {
      expect(
        within(back).getByRole("link", { name: "GitHub repo" }),
      ).toHaveAttribute("href", "https://github.com/DerekHertz/" + card.repo);
      expect(
        within(back).getByRole("link", { name: card.linkLabel }),
      ).toHaveAttribute("href", card.page);
      expect(within(sheet).getByText(card.spec.headline)).toBeVisible();
      expect(sheet.querySelector(".spec-outcome")).toBeNull();
      await user.click(
        within(sheet).getByRole("tab", { name: "Inspect Proof" }),
      );
      for (const { receipt } of card.spec.proof)
        expect(within(sheet).getByText(receipt)).toBeVisible();
    } else {
      const url =
        i < 6
          ? "https://omscs.gatech.edu/cs-6200-introduction-operating-systems"
          : "https://omscs.gatech.edu/cs-6210-advanced-operating-systems";
      for (const surface of [back, sheet]) {
        expect(surface.querySelector("code,pre")).toBeNull();
        expect(surface).not.toHaveTextContent(
          /github|inspect proof|design notes/i,
        );
        expect(within(surface).getByRole("link")).toHaveAttribute("href", url);
      }
      expect(within(sheet).getByText("90-Second Spec")).toBeVisible();
      expect(within(sheet).getByText(card.stack)).toBeVisible();
      expect(within(sheet).getByText(card.evidenceNote)).toBeVisible();
    }
    await user.click(button("Close"));
    await user.keyboard("{Escape}{ArrowRight}");
  }
  expect(button("TCP File Transfer")).toHaveAttribute("aria-pressed", "true");
  await user.click(button("Previous project"));
  expect(button("MapReduce")).toHaveAttribute("aria-pressed", "true");
  await user.click(independent);
  expect(button("Rewind Rumble")).toHaveAttribute("aria-pressed", "true");
  const side = button("After Class");
  expect(side.tabIndex).toBe(-1);
  await user.click(side);
  expect(button("Flip back")).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(side).toHaveFocus();
  expect(side.tabIndex).toBe(0);
  expect(side).toHaveAttribute("aria-pressed", "true");
});

it("offers direct email and LinkedIn without a draft and handles clipboard denial", async () => {
  const user = visit("contact");
  const intro = within(document.querySelector<HTMLElement>(".contact .intro")!);
  const email = "hello@derekhertzell.dev";
  expect(intro.getByRole("link", { name: email })).toHaveAttribute(
    "href",
    "mailto:" + email,
  );
  const linkedin = intro.getByRole("link", { name: "LinkedIn" });
  expect(linkedin).toHaveAttribute(
    "href",
    "https://www.linkedin.com/in/derekhertzell/",
  );
  expect(linkedin).toHaveAttribute("target", "_blank");
  expect(linkedin).toHaveAttribute("rel", "noreferrer");
  const copy = button("Copy email address");
  await user.click(copy);
  expect(await navigator.clipboard.readText()).toBe(email);
  expect(intro.getByRole("status")).toHaveTextContent("Email address copied.");
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
    new Error("denied"),
  );
  await user.click(copy);
  expect(intro.getByRole("status")).toHaveTextContent(
    /copy the address manually/i,
  );
  expect(screen.getByRole("textbox", { name: "Draft a note" })).toHaveValue("");
});

it("opens the slider from home and lets visitors type, retract and copy a draft", async () => {
  const user = visit("home");
  await user.click(screen.getByRole("link", { name: "Contact" }));
  const note = await screen.findByRole("textbox", { name: "Draft a note" });
  await user.click(button("H"));
  await user.click(button("I"));
  await user.click(button("Insert heart"));
  expect(note).toHaveValue("Hi♥");
  await user.click(button("Backspace"));
  await user.click(button("Close keyboard"));
  expect(button("Slide open")).toHaveAttribute("aria-expanded", "false");
  expect(note).not.toBeVisible();
  await user.click(button("Open phone"));
  expect(note).toHaveValue("Hi");
  await user.click(button("Fn"));
  await user.click(button("1"));
  await user.click(button("Fn"));
  expect(note).toHaveValue("Hi1");
  await user.click(button("Copy note"));
  expect(await navigator.clipboard.readText()).toBe("Hi1");
  await user.click(screen.getByRole("textbox", { name: "Your name" }));
  await user.click(button("M"));
  await user.click(button("Line break"));
  await user.click(button("!"));
  await user.click(button("Copy note"));
  expect(await navigator.clipboard.readText()).toBe("Hi1!\n\nM");
  expect(screen.getByRole("link", { name: "Open LinkedIn" })).toHaveAttribute(
    "href",
    "https://www.linkedin.com/in/derekhertzell/",
  );
});
it("preserves the selection boundary when retyping and removing an emoji on the phone", async () => {
  const user = visit("contact");
  const note = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Draft a note",
  });
  await user.type(note, "A😸b");
  note.setSelectionRange(3, 4);
  await user.click(button("B"));
  expect(note.selectionStart).toBe(4);
  expect(note.selectionEnd).toBe(4);
  note.setSelectionRange(3, 3);
  await user.click(button("Backspace"));
  expect(note).toHaveValue("Ab");
  expect(note.selectionStart).toBe(1);
});

it("celebrates each fifth level and keeps the last badge after feeding", async () => {
  const user = visit("home");
  const feed = button("Feed pet");
  for (let level = 4; level <= 10; level++) {
    await user.click(feed);
    if (level < 5) expect(screen.queryByText(/Paw badge/)).toBeNull();
    else
      expect(
        screen.getByText("Paw badge " + Math.floor(level / 5)),
      ).toBeVisible();
    if (level % 5 === 0) expect(screen.getByText("Level up!")).toBeVisible();
    else expect(screen.queryByText("Level up!")).toBeNull();
  }
});

it("selects any camera frame from the film strip and closes the index", async () => {
  const user = visit("about");
  const index = button("Photo index");
  expect(index).toHaveAttribute("aria-expanded", "false");
  await user.click(index);
  expect(index).toHaveAttribute("aria-expanded", "true");
  const strip = within(screen.getByRole("group", { name: "Film strip" }));
  expect(strip.getAllByRole("button")).toHaveLength(2);
  await user.click(strip.getByRole("button", { name: "Momo, Gojo and Fuji" }));
  expect(index).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByText(/02\/02/)).toBeVisible();
  expect(
    screen.getByRole("img", { name: "Momo, Gojo and Fuji plush portraits" }),
  ).toBeVisible();
});

it("opens the full resume in place and restores focus on close", async () => {
  const user = visit("resume");
  const trigger = button("See full resume");
  expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Full Resume" });
  const viewer = within(dialog);
  const href = "/resume/derek-hertzell.pdf";
  expect(viewer.getByTitle("Derek Hertzell full resume PDF")).toHaveAttribute(
    "src",
    href + "#view=FitH&toolbar=0&navpanes=0",
  );
  const download = viewer.getByRole("link", { name: "Download PDF" });
  expect(download).toHaveAttribute("href", href);
  expect(download).toHaveAttribute("download", "Derek-Hertzell-Resume.pdf");
  const pdf = viewer.getByRole("link", { name: "Open in new tab" });
  expect(pdf).toHaveAttribute("href", href);
  expect(pdf).toHaveAttribute("target", "_blank");
  expect(pdf).toHaveAttribute("rel", "noopener noreferrer");
  await user.click(viewer.getByRole("button", { name: "Close" }));
  expect(dialog).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("keeps the active disk, hardware tab and resume section in sync", async () => {
  const user = visit("resume");
  for (const [number, name, proof] of [
    ["02", "Education", "Western Governors University"],
    ["03", "Projects", "Under Wraps"],
    ["01", "Experience", "Research Associate"],
  ]) {
    await user.click(button(name));
    expect(button(name)).toHaveAttribute("aria-pressed", "true");
    const disk = button(name + " disk");
    expect(disk).toHaveAttribute("aria-pressed", "true");
    const drive = within(screen.getByRole("group", { name: "Floppy drive" }));
    expect(drive.getAllByRole("button", { name: / disk$/ })).toHaveLength(1);
    expect(disk).toHaveTextContent(name);
    expect(disk).toHaveTextContent(number + " · Derek Hertzell");
    expect(screen.getByText("A: " + number + " / " + name)).toBeVisible();
    expect(screen.getByText(proof)).toBeVisible();
  }
  await user.click(button("Experience disk"));
  expect(button("Education disk")).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText(/expected May 2028/i)).toBeVisible();
});

it("hands off a signed draft to mail without a recipient or additional headers", async () => {
  const user = visit("contact");
  await user.type(
    screen.getByLabelText("Draft a note"),
    "Hi & #😸? +%{Enter}Again",
  );
  await user.type(screen.getByLabelText("Your name"), " M ");
  const mail = new URL(
    screen.getByRole("link", { name: "Open email" }).getAttribute("href")!,
  );
  expect(mail.protocol).toBe("mailto:");
  expect(mail.pathname).toBe("hello@derekhertzell.dev");
  expect([...mail.searchParams.keys()].sort()).toEqual(["body", "subject"]);
  expect(mail.searchParams.get("subject")).toBe("Hello Derek");
  expect(mail.searchParams.get("body")).toBe("Hi & #😸? +%\r\nAgain\r\n\r\nM");
});

it("keeps falling particles on the harbor LCD and off the indoor desk", async () => {
  const user = visit("home");
  await user.click(button(/Berkeley weather/));
  for (const sky of ["rain", "snow"]) {
    await user.selectOptions(screen.getByLabelText("Weather"), sky);
    expect(document.querySelector(".tabletop > .precipitation")).toBeNull();
    expect(document.querySelector(".harbor .precipitation")).toHaveAttribute(
      "data-kind",
      sky,
    );
  }
});
