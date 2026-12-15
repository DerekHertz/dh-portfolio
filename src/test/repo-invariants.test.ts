// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import sharp from "sharp";
import { App } from "../App";
import { email, github, projectDeck } from "../content";
import { SpecSheet } from "../scenes/SpecSheet";
import { readFileSync } from "node:fs";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

function visit(
  route: string,
  forecast = vi.fn().mockRejectedValue(new Error("offline")),
) {
  vi.stubGlobal("fetch", forecast);
  history.replaceState(null, "", "/#" + route);
  render(createElement(App));
}

it.each(["home", "projects", "about", "resume", "contact"])(
  "%s leaves the catalog unlisted and keeps Berkeley and Derek's profiles in the footer",
  (route) => {
    visit(route);
    expect(
      [...document.links].filter((link) => link.hash === "#system"),
    ).toEqual([]);
    const footer = within(document.querySelector("footer")!);
    expect(
      footer.getByRole("button", { name: /Berkeley weather/ }),
    ).toBeVisible();
    expect(footer.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/DerekHertz",
    );
    expect(footer.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/derekhertzell/",
    );
  },
);

it("omits the birth year from About headings", () => {
  visit("about");
  expect(screen.queryAllByRole("heading", { name: /\b2001\b/ })).toHaveLength(
    0,
  );
});

it.each([
  { offline: false, sky: "rain", light: "night" },
  { offline: true, sky: "clear", light: "sun" },
])(
  "shows Berkeley conditions on desk and LCD (offline=$offline)",
  async ({ offline, sky, light }) => {
    vi.setSystemTime(new Date("2026-06-01T19:00:00Z"));
    const current = {
      temperature_2m: 46,
      weather_code: 61,
      cloud_cover: 80,
      wind_speed_10m: 8,
      is_day: 0,
      time: "2026-05-31T22:15",
    };
    const fetch = vi
      .fn()
      .mockResolvedValue({ ok: !offline, json: async () => ({ current }) });
    visit("home", fetch);
    await screen.findByRole("button", {
      name: offline ? /Berkeley weather · Offline/ : /Berkeley weather · 46°F/,
    });
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.hostname).toBe("api.open-meteo.com");
    expect(url.searchParams.get("latitude")).toBe("37.872");
    expect(url.searchParams.get("longitude")).toBe("-122.273");
    for (const surface of [
      screen.getByRole("main"),
      document.querySelector(".lcd"),
    ]) {
      expect(surface).toHaveAttribute("data-sky", sky);
      expect(surface).toHaveAttribute("data-light", light);
    }
  },
);

it("publishes the portfolio contact address", () => {
  expect(email).toBe("hello@derekhertzell.dev");
});

it("keeps coursework evidence private and links only to public course pages", () => {
  for (const card of projectDeck) {
    if (card.kind !== "coursework") continue;
    expect(card.evidenceNote).toBe(
      "Coursework repository kept private per Georgia Tech OMSCS Honor Code.",
    );
    expect(card.stack).toBe(card.course + " · " + card.courseGroup);
    expect(JSON.stringify(card)).not.toMatch(/github|[a-z]:\\\\|```/i);
    expect(card.page).toMatch(/^https:\/\/omscs\.gatech\.edu\/cs-62[01]0-/);
  }
});

const products = projectDeck.filter((card) => card.kind === "product");

it.each(products)(
  "$name links its demo and proof to distinct destinations",
  (project) => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    render(createElement(SpecSheet, { project, close: vi.fn() }));
    const destination = screen
      .getByRole("link", { name: project.linkLabel })
      .getAttribute("href");
    if (project.repo === "after-class")
      expect(
        screen.getByRole("link", { name: "Public walkthrough" }),
      ).toHaveAttribute("href", github + "/after-class#how-it-works");
    expect(destination).not.toBe(github + "/" + project.repo);
    const destinations: Record<string, string> = {
      RewindRumble: "https://github.com/DerekHertz/RewindRumble#demo",
      "after-class": "https://useafterclass.com",
      UnderWraps: "https://underwraps-family.vercel.app/demo",
    };
    if (project.repo in destinations)
      expect(destination).toBe(destinations[project.repo]);
    fireEvent.click(screen.getByRole("tab", { name: "Inspect Proof" }));
    const [name, path] = {
      RewindRumble: ["PR #176", "pull/176"],
      "after-class": ["Issue #95", "issues/95"],
      UnderWraps: ["PR #36", "pull/36"],
    }[project.repo];
    expect(screen.getByRole("link", { name })).toHaveAttribute(
      "href",
      github + "/" + project.repo + "/" + path,
    );
    expect(screen.getByRole("link", { name: project.repo })).toHaveAttribute(
      "href",
      github + "/" + project.repo,
    );
  },
);

it.each(products)(
  "$name leaves all four artwork corners transparent",
  async (project) => {
    const plate = sharp("public/art/" + project.repo + ".webp");
    const { width, height } = await plate.metadata();
    const alpha = await plate.extractChannel("alpha").raw().toBuffer();
    for (const x of [0, width - 1])
      for (const y of [0, height - 1])
        expect(alpha[y * width + x]).toBeLessThanOrEqual(1);
  },
);

it("aligns the slider and keyboard plates with four rows of ten buttons", async () => {
  visit("contact");
  for (const name of ["slider", "keyboard"]) {
    expect(
      await sharp("public/art/" + name + ".webp").metadata(),
    ).toMatchObject({ width: 1254, height: 627 });
  }
  expect(
    [...document.querySelectorAll(".qwerty > div")].map(
      (row) => row.querySelectorAll("button").length,
    ),
  ).toEqual([10, 10, 10, 10]);
});

it("applies Shift and both field limits on the phone keyboard", async () => {
  const user = userEvent.setup();
  visit("contact");
  const note = screen.getByLabelText("Draft a note");
  const name = screen.getByLabelText("Your name");
  const press = (name: string) =>
    user.click(screen.getByRole("button", { name }));
  expect(screen.getByRole("button", { name: "Copy note" })).toBeDisabled();
  await press("H");
  await press("Shift");
  await press("A");
  expect(note).toHaveValue("HA");
  for (const [field, limit] of [
    [note, 240],
    [name, 48],
  ] as const) {
    await user.click(field);
    fireEvent.change(field, { target: { value: "x".repeat(limit - 1) } });
    await press("A");
    await press("B");
    expect(field).toHaveValue("x".repeat(limit - 1) + "a");
  }
});

it("selects the note for manual copying if the clipboard denies access", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
    new Error("denied"),
  );
  visit("contact");
  const note = screen.getByLabelText<HTMLTextAreaElement>("Draft a note");
  await user.type(note, "Hello");
  await user.click(screen.getByRole("button", { name: "Copy note" }));
  expect(note).toHaveFocus();
  expect([note.selectionStart, note.selectionEnd]).toEqual([0, 5]);
  expect(screen.getByRole("status")).toHaveTextContent(/manually/);
});

it("discards both fields on departure without fetching or persisting the draft", async () => {
  const user = userEvent.setup();
  visit("contact");
  await screen.findByRole("button", { name: /Berkeley weather · Offline/ });
  const write = vi.spyOn(Storage.prototype, "setItem");
  vi.mocked(fetch).mockClear();
  await user.type(screen.getByLabelText("Draft a note"), "Hello");
  await user.type(screen.getByLabelText("Your name"), "M");
  await user.click(screen.getByRole("link", { name: "Home" }));
  await screen.findByRole("button", { name: "Feed pet" });
  await user.click(screen.getByRole("link", { name: "Contact" }));
  expect(await screen.findByLabelText("Draft a note")).toHaveValue("");
  expect(screen.getByLabelText("Your name")).toHaveValue("");
  expect(fetch).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

function luminance(color: string, backdrop = 0) {
  const [r, g, b, a = 1] = color.match(/[\d.]+/g)!.map(Number);
  const linear = (channel: number) => {
    const c = (channel * a + backdrop * (1 - a)) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return linear(r) * 0.2126 + linear(g) * 0.7152 + linear(b) * 0.0722;
}

it.each(["sun", "night"])("keeps dialog text at 5.5:1 on %s glass", (light) => {
  render(
    createElement(
      "div",
      { "data-light": light },
      createElement("style", null, readFileSync("src/system/ui.css", "utf8")),
      createElement("dialog", { open: true }),
    ),
  );
  const style = getComputedStyle(screen.getByRole("dialog"));
  const ink = luminance(style.color);
  const stops = style.backgroundImage.match(/rgba?\([^)]+\)/g);
  expect(stops).toBeTruthy();
  for (const stop of stops!) {
    const glass = luminance(stop, light === "night" ? 255 : 0);
    expect(
      (Math.max(ink, glass) + 0.05) / (Math.min(ink, glass) + 0.05),
    ).toBeGreaterThanOrEqual(5.5);
  }
});
