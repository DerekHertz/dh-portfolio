// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { DeskTitle } from "../scenes/Desk";
import { Deck } from "../scenes/Deck";
import { projectDeck } from "../content";

afterEach(cleanup);

it("switches collections with roving focus and resets the visible card and back", async () => {
  const user = userEvent.setup();
  const { container } = render(<Deck />);
  expect(
    screen.getByRole("tablist", { name: "Project collections" }),
  ).toBeVisible();
  const independent = screen.getByRole("tab", {
    name: "Independent Projects",
    selected: true,
  });
  const coursework = screen.getByRole("tab", {
    name: "OMSCS Coursework",
    selected: false,
  });
  expect(independent.tabIndex).toBe(0);
  expect(coursework.tabIndex).toBe(-1);
  await user.click(screen.getByRole("button", { name: "Under Wraps" }));
  await user.click(coursework);
  expect(coursework).toHaveFocus();
  expect(coursework.tabIndex).toBe(0);
  expect(independent.tabIndex).toBe(-1);
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  expect(
    screen.getByRole("heading", { name: "TCP File Transfer" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Previous project" }));
  await user.click(screen.getByRole("button", { name: "MapReduce" }));
  await user.click(independent);
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  expect(screen.getByRole("heading", { name: "Rewind Rumble" })).toBeVisible();
  for (const key of ["ArrowLeft", "ArrowRight", "End", "Home"]) {
    await user.keyboard(`{${key}}`);
    const course = key === "ArrowLeft" || key === "End";
    expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
    expect(course ? coursework : independent).toHaveFocus();
    expect(container.querySelector(".intro .label")).toHaveTextContent(
      course ? "CS 6200 · GIOS 01 / 07" : "Independent 01 / 03",
    );
  }
});

it("prints ten native foil fronts with serials, two tags and product-only captures", () => {
  const tags = [
    ["RUST PHYSICS", "LOCAL WI-FI"],
    ["TLA+ VERIFIED", "FRAME RECALL"],
    ["CLAIM RACE", "PRIVACY MUTANTS"],
    ["TCP SOCKETS", "THREAD POOL"],
    ["POSIX QUEUE", "SHARED MEMORY"],
    ["CHUNK STREAM", "INOTIFY"],
    ["5% SPREAD", "RAM STEPS"],
    ["MCS TREE", "TOURNAMENT"],
    ["ROUND ROBIN", "DEADLINES"],
    ["TASK STATE", "RPC RETRIES"],
  ];
  const { container } = render(<Deck />);
  expect(container.querySelectorAll(".card-back img")).toHaveLength(0);
  expect(container.querySelector(".deck")).toHaveAttribute(
    "data-gpu",
    "fallback",
  );
  const next = screen.getByRole("button", { name: "Next project" });
  projectDeck.forEach((card, i) => {
    if (i === 3)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    expect(
      container.querySelectorAll(".card-front > .card-plate"),
    ).toHaveLength(i < 3 ? 3 : 5);
    const front = container.querySelector('.card-front[aria-pressed="true"]')!;
    expect(front).toHaveAttribute("aria-label", card.name);
    const plate = front.querySelector("img.card-plate");
    expect(plate).toHaveAttribute("src", "/art/deck/" + card.id + ".webp");
    expect(plate).toHaveAttribute("alt", "");
    expect(plate).toHaveAttribute("draggable", "false");
    const lettering = front.querySelector(".card-lettering")!;
    expect(
      [...lettering.querySelectorAll("span")].map((row) => row.textContent),
    ).toEqual(
      [
        ["Rewind", "Rumble"],
        ["After", "Class"],
        ["Under", "Wraps"],
        ["TCP File", "Transfer"],
        ["Proxy", "Cache"],
        ["gRPC", "File Sync"],
        ["VM Resource", "Manager"],
        ["Barrier", "Sync"],
        ["Async", "gRPC Store"],
        ["MapReduce"],
      ][i],
    );
    expect(front.querySelector(".card-number")).toHaveTextContent(
      "No. " + String(i + 1).padStart(3, "0"),
    );
    expect(front.querySelector(".card-rank")).toHaveTextContent(card.rank);
    expect(front.querySelector(".card-effect")).toHaveTextContent(
      card.effectCopy,
    );
    expect(
      [...front.querySelectorAll(".card-tags span")].map(
        (tag) => tag.textContent,
      ),
    ).toEqual(tags[i]);
    expect(front).toHaveAccessibleDescription(
      `No. ${card.slotNo}. Rank ${card.rank}. ${card.effectCopy} ${tags[i].join(" · ")}`,
    );
    fireEvent.click(front);
    const shot = front.nextElementSibling?.querySelector("img");
    if (i < 3) {
      expect(shot).toHaveAttribute(
        "src",
        "/art/cards/" +
          ["rewind-rumble", "after-class", "under-wraps"][i] +
          ".webp",
      );
      expect(shot?.alt).toBeTruthy();
    } else expect(shot).toBeNull();
    fireEvent.click(next);
  });
});

it("frames every back in the front's prismatic rim", () => {
  const { container } = render(<Deck />);
  const next = screen.getByRole("button", { name: "Next project" });
  expect(container.querySelector(".card-back > .card-rim")).toBeNull();
  projectDeck.forEach((card, i) => {
    if (i === 3)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    fireEvent.click(
      container.querySelector('.card-front[aria-pressed="true"]')!,
    );
    const back = container.querySelector('.card-back[aria-hidden="false"]')!;
    expect(back.querySelector(":scope > .card-rim")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(back.querySelector(".card-head .serial")).toHaveTextContent(
      "NO. " +
        card.slotNo +
        " · " +
        (card.kind === "coursework" ? card.course : "SPECIFIED SLOT"),
    );
    expect(back.querySelector(".card-title")).toHaveTextContent(card.name);
    expect(back.querySelector(".card-print p")).not.toBeEmptyDOMElement();
    fireEvent.click(next);
  });
});

it("leaves the back transparent behind the foil frame", () => {
  const css = readFileSync("src/scenes/deck.css", "utf8");
  expect(css.match(/\.card-back\s*\{[^}]*background(?:-image)?:/)).toBeNull();
});

it("turns a side card over in place and keeps tab and arrow navigation on the visible side", async () => {
  const user = userEvent.setup();
  render(<Deck />);
  function expectOnlyWorkIndex() {
    const link = screen.getByRole("link");
    expect(link).toHaveAccessibleName("Work Index");
    expect(link).toHaveAttribute("href", "/work/");
  }
  expectOnlyWorkIndex();
  await user.click(screen.getByRole("button", { name: "After Class" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: "Flip back" })).toHaveFocus();
  await user.tab();
  const beta = screen.getByRole("link", { name: "Invite-only beta" });
  expect(beta).toHaveFocus();
  expect(beta).toHaveAttribute("href", "https://useafterclass.com");
  await user.keyboard("{Escape}");
  expectOnlyWorkIndex();
  expect(screen.getByRole("button", { name: "After Class" })).toHaveFocus();
  await user.keyboard("{Enter}{ArrowRight}");
  expect(screen.getByRole("button", { name: "Under Wraps" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(
    screen.getByRole("link", { name: "Interactive demo" }),
  ).toHaveAttribute("href", "https://underwraps-family.vercel.app/demo");
  await user.keyboard("{ArrowRight}{Enter}");
  expect(screen.getByRole("link", { name: "Demo gallery" })).toHaveAttribute(
    "href",
    "https://github.com/DerekHertz/RewindRumble#demo",
  );
  await user.click(screen.getByRole("button", { name: "Flip back" }));
  expect(screen.getByRole("button", { name: "Rewind Rumble" })).toHaveFocus();
});

it.each([
  ["MapReduce", ["MapReduce"]],
  ["Say hello", ["Say", "hello"]],
  ["Multithreaded file transfer", ["Multithreaded", "file transfer"]],
  ["gRPC distributed file system", ["gRPC distributed", "file system"]],
  [
    "vCPU scheduler and memory coordinator",
    ["vCPU scheduler", "and memory coordinator"],
  ],
] as const)("keeps every word of %s on balanced lines", (name, lines) => {
  render(<DeskTitle label="Projects" name={name} />);
  expect(
    [...screen.getByRole("heading", { name }).querySelectorAll("span")].map(
      (el) => el.textContent,
    ),
  ).toEqual(lines);
});

it("requests low-power WebGPU and keeps the plate on adapter refusal", async () => {
  const requestAdapter = vi.fn().mockResolvedValue(null);
  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  try {
    const { container } = render(<Deck />);
    await waitFor(() =>
      expect(requestAdapter).toHaveBeenCalledWith({
        powerPreference: "low-power",
      }),
    );
    expect(requestAdapter).toHaveBeenLastCalledWith();
    await waitFor(() =>
      expect(container.querySelector(".card-gpu")).toBeNull(),
    );
    expect(container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "fallback",
    );
    expect(container.querySelector(".card-plate")).toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps reduced motion static even with WebGPU available", () => {
  const requestAdapter = vi.fn();
  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  try {
    const { container } = render(<Deck />);
    expect(container.querySelector(".deck")).toHaveAttribute(
      "data-gpu",
      "reduced",
    );
    expect(container.querySelector(".card-gpu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Flip card" }));
    expect(container.querySelector(".card-gpu")).toBeNull();
    expect(requestAdapter).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
