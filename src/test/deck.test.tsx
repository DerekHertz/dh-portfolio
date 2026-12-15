// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  expect(container.querySelector(".card-back > svg")).toBeNull();
  expect(
    screen.getByRole("heading", { name: "TCP File Transfer" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Previous project" }));
  await user.click(screen.getByRole("button", { name: "MapReduce" }));
  await user.click(independent);
  expect(container.querySelector(".card-back > svg")).toBeNull();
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

it("prints ten native acrylic fronts with serials, two tags and product-only captures", () => {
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
  expect(container.querySelectorAll(".card-front :is(img,image)")).toHaveLength(
    0,
  );
  expect(container.querySelector("#card-prism polygon")).toBeTruthy();
  const next = screen.getByRole("button", { name: "Next project" });
  projectDeck.forEach((card, i) => {
    if (i === 3)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    expect(container.querySelectorAll(".card-front > svg")).toHaveLength(
      i < 3 ? 3 : 5,
    );
    const front = container.querySelector('.card-front[aria-pressed="true"]')!;
    expect(front).toHaveAttribute("aria-label", card.name);
    const artwork = front.querySelector("svg");
    expect(artwork).toHaveAttribute("viewBox", "0 0 529 816");
    expect(artwork?.querySelector('[fill="url(#card-prism)"]')).toBeTruthy();
    expect(artwork?.querySelector(".card-scene path")).toBeTruthy();
    const lettering = front.querySelector(".card-lettering")!;
    expect(lettering).toHaveAttribute("fill", "#fffaf2");
    expect(lettering).toHaveAttribute("stroke", "#1b102d");
    expect(lettering).toHaveAttribute("paint-order", "stroke");
    expect(lettering.querySelector("[textLength], [lengthAdjust]")).toBeNull();
    expect(
      [...lettering.querySelectorAll("text")].map((row) => row.textContent),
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
    expect(artwork?.querySelector(".card-number")?.textContent).toBe(
      i < 3 ? "DH-00" + (i + 1) : i < 6 ? "CS 6200" : "CS 6210",
    );
    expect(
      [...front.querySelectorAll(".card-tags text")].map(
        (tag) => tag.textContent,
      ),
    ).toEqual(tags[i]);
    expect(front).toHaveAccessibleDescription(tags[i].join(" · "));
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

it("frames every back in the front's acrylic shell, prism and glints", () => {
  const { container } = render(<Deck />);
  const next = screen.getByRole("button", { name: "Next project" });
  expect(container.querySelector(".card-back > svg")).toBeNull();
  projectDeck.forEach((card, i) => {
    if (i === 3)
      fireEvent.click(screen.getByRole("tab", { name: "OMSCS Coursework" }));
    fireEvent.click(
      container.querySelector('.card-front[aria-pressed="true"]')!,
    );
    const back = container.querySelector('.card-back[aria-hidden="false"]')!;
    const frame = back.querySelector(":scope > svg");
    expect(frame).toHaveAttribute("viewBox", "0 0 529 816");
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame?.querySelector('use[href="#card-shell"]')).toBeTruthy();
    expect(frame?.querySelector('[fill="url(#card-prism)"]')).toBeTruthy();
    expect(frame?.querySelector('[fill="url(#card-etch)"]')).toBeTruthy();
    expect(frame?.querySelector('use[href="#card-shine"]')).toBeTruthy();
    expect(back.querySelector(".card-title")).toHaveTextContent(card.name);
    expect(back.querySelector(".card-print p")).not.toBeEmptyDOMElement();
    fireEvent.click(next);
  });
});

it("leaves the back transparent behind the acrylic frame", () => {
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
