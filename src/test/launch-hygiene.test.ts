// @vitest-environment jsdom
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { WeatherKey, type Lighting } from "../scenes/Lighting";

const site = "https://derekhertzell.dev/";
const read = (file: string) => readFileSync(file, "utf8");
const parser = new DOMParser();

afterEach(cleanup);

it("describes one canonical portfolio with matching social previews", () => {
  const doc = parser.parseFromString(read("index.html"), "text/html");
  const tag = (name: string) =>
    doc
      .querySelector('meta[name="' + name + '"],meta[property="' + name + '"]')
      ?.getAttribute("content");
  expect(doc.title).toBe("Derek Hertzell • Software Engineer");
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
    site,
  );
  expect(
    doc
      .querySelector('link[rel="icon"][type="image/svg+xml"]')
      ?.getAttribute("href"),
  ).toBe("/favicon.svg");
  expect(tag("description")).toContain("and resume");
  expect(tag("og:type")).toBe("website");
  expect(tag("og:url")).toBe(site);
  expect(tag("og:image:width")).toBe("1200");
  expect(tag("og:image:height")).toBe("630");
  expect(tag("twitter:card")).toBe("summary_large_image");
  expect(tag("og:image:alt")).toBeTruthy();
  for (const prefix of ["og:", "twitter:"]) {
    expect(tag(prefix + "title")).toBe(doc.title);
    expect(tag(prefix + "description")).toBe(tag("description"));
    expect(tag(prefix + "image")).toBe(site + "og-card.png");
    expect(tag(prefix + "image:alt")).toBe(tag("og:image:alt"));
  }
});

it("ships the two-color vector mark and a metadata-free PNG", async () => {
  const icon = read("public/favicon.svg");
  const svg = parser.parseFromString(icon, "image/svg+xml");
  expect(svg.documentElement.localName).toBe("svg");
  expect(svg.querySelector("path")).toBeTruthy();
  expect(icon).toContain("#df265e");
  expect(icon).toContain("#2e1a40");
  const card = await sharp("public/og-card.png").metadata();
  expect(card).toMatchObject({ format: "png", width: 1200, height: 630 });
  expect([card.exif, card.xmp, card.icc]).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
});

it("advertises the desk and static Work Index to crawlers", () => {
  expect(read("public/robots.txt").trim().split(/\r?\n/)).toEqual([
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    "Allow: /",
    "Sitemap: " + site + "sitemap.xml",
  ]);
  const map = parser.parseFromString(
    read("public/sitemap.xml"),
    "application/xml",
  );
  expect(map.documentElement.namespaceURI).toBe(
    "http://www.sitemaps.org/schemas/sitemap/0.9",
  );
  expect(
    [...map.querySelectorAll("urlset > url > loc")].map(
      (item) => item.textContent,
    ),
  ).toEqual([site, site + "work/"]);
});

it("serves the resume inline with revalidation and no sniffing", () => {
  expect(read("public/_headers").trim().split(/\r?\n/)).toEqual([
    "/resume/derek-hertzell.pdf",
    "  Content-Type: application/pdf",
    "  Content-Disposition: inline",
    "  X-Content-Type-Options: nosniff",
    "  Cache-Control: public, max-age=0, must-revalidate",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/art/*",
    "  Cache-Control: public, max-age=604800, stale-while-revalidate=86400",
  ]);
});

it("ignores local Workers configuration and photo imports", () => {
  expect(read(".gitignore").split(/\r?\n/)).toEqual(
    expect.arrayContaining([
      ".dev.vars",
      ".dev.vars.*",
      ".wrangler/",
      "photos-inbox/",
    ]),
  );
});

it("credits only live readings beside the weather button and explains the display in the dialog", () => {
  const settings = { season: "Summer", time: "Day", sky: "clear" } as const;
  const weather = {
    degrees: 63,
    sky: "clear",
    wind: 5,
    night: false,
    time: "12:00",
  } as const;
  const key = (change: Partial<Lighting>) =>
    createElement(WeatherKey, {
      lighting: {
        settings,
        weather: null,
        preview: null,
        setPreview: vi.fn(),
        failed: false,
        conditions: weather,
        light: "sun",
        ...change,
      },
    });
  const { rerender } = render(key({}));
  for (const mode of [{}, { failed: true }, { weather, preview: settings }]) {
    rerender(key(mode));
    expect(screen.queryByRole("link")).toBeNull();
  }
  rerender(key({ weather }));
  const button = screen.getByRole("button", {
    name: "Berkeley weather · 63°F",
  });
  const credit = screen.getByRole("link", { name: "Open-Meteo" });
  expect(button.nextElementSibling).toBe(credit);
  expect(credit).toHaveAttribute("href", "https://open-meteo.com/");
  expect(credit).toHaveAttribute("target", "_blank");
  expect(credit).toHaveAttribute("rel", "noopener noreferrer");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  fireEvent.click(button);
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "Weather by Open-Meteo · CC BY 4.0. Readings are rounded and conditions grouped for the display.",
  );
  expect(screen.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );
});

it("limits the MIT grant to code and reserves personal content", () => {
  const license = read("LICENSE").replace(/\s+/g, " ");
  expect(license).toContain("MIT License");
  expect(license).toContain("Copyright (c) 2026 Derek Hertzell");
  expect(license).toContain("Permission is hereby granted, free of charge");
  expect(license).toContain(
    "src/, scripts/, worker/, tests/, and verification/",
  );
  expect(license).toContain("All rights reserved");
  for (const work of [
    "personal prose",
    "biography",
    "r\u00e9sum\u00e9 PDF",
    "r\u00e9sum\u00e9 data",
    "brand marks",
    "artwork under public/",
  ])
    expect(license).toContain(work);
});

it("exports the index without history or private files and rejects a staged leak", () => {
  const root = mkdtempSync(join(tmpdir(), "public-snapshot-"));
  const out = join(root, "clean");
  const script = resolve("scripts/export-public-snapshot.mjs");
  const run = (cwd: string, dest: string) =>
    spawnSync(process.execPath, [script, "--out", dest], {
      cwd,
      encoding: "utf8",
    });
  try {
    const result = run(process.cwd(), out);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("@users.noreply.github.com");
    expect(read(join(out, "src/scenes/Contact.tsx"))).toContain(
      "mailto:hello@derekhertzell.dev?subject=Hello%20Derek&body=",
    );
    expect(read(join(out, "LICENSE"))).toBe(
      read("LICENSE").replaceAll("\r\n", "\n"),
    );
    const guide = "design/making-project-cards.md";
    expect(read(join(out, guide))).toContain("./member-list-390.png");
    for (const file of [
      "scripts/generate-work-index.mjs",
      "src/test/work-index.test.ts",
      "migrations/0001_visitors_log.sql",
      "wrangler.example.jsonc",
    ])
      expect.soft(existsSync(join(out, file)), file).toBe(true);
    const privateFiles = [
      "wrangler.jsonc",
      "src/test/resume.test.ts",
      "public/photos-inbox/original.jpg",
      ".agents/STATE.md",
      ".agents/MEMORY.md",
      ".agents/gates/head.json",
    ];
    for (const file of [".git", "node_modules", ...privateFiles])
      expect(existsSync(join(out, file)), file).toBe(false);
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: out, stdio: "pipe" });
    git("init", "-q");
    for (const file of privateFiles) {
      mkdirSync(dirname(join(out, file)), { recursive: true });
      writeFileSync(join(out, file), "private fixture");
    }
    git("add", "-f", ...privateFiles);
    const originalExample = "F" + ":/tmp/new-project.jpg";
    writeFileSync(join(out, guide), originalExample);
    git("add", guide);
    const example = join(root, "example");
    expect(run(out, example).status).toBe(0);
    for (const file of privateFiles)
      expect(existsSync(join(example, file)), file).toBe(false);
    expect(read(join(example, guide))).toBe("./new-project.jpg");
    expect(read(join(out, guide))).toBe(originalExample);
    git("add", "README.md");
    expect(run(out, join(out, "nested")).status).not.toBe(0);
    expect(existsSync(join(out, "nested"))).toBe(false);
    const dummy = "fixture@" + "gmail.com";
    const pdf = Buffer.concat([
      Buffer.from("<< /Filter /FlateDecode >>\nstream\n"),
      deflateSync(dummy),
      Buffer.from("\nendstream"),
    ]);
    const webp = Buffer.concat([
      readFileSync(join(out, "public/art/pocket.webp")),
      Buffer.from(dummy),
    ]);
    for (const [file, leak] of [
      ["README.md", dummy],
      ["README.md", "GPA " + "3.5"],
      ["README.md", "(202) " + "555-0100"],
      ["README.md", "C" + ":/dummy/file"],
      ["README.md", "ghp_" + "x".repeat(36)],
      ["public/test.pdf", pdf],
      ["public/test.webp", webp],
    ] as const) {
      writeFileSync(join(out, file), leak);
      git("add", file);
      writeFileSync(join(out, file), "unstaged");
      const rejected = run(out, join(root, "rejected"));
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain(file);
      expect(rejected.stderr).not.toContain(dummy);
      expect(rejected.stdout).not.toContain("git init");
      expect(existsSync(join(root, "rejected"))).toBe(false);
      git("rm", "--cached", "-f", file);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 15000);
