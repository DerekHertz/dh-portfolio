// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import sharp from "sharp";
import { afterEach, expect, it } from "vitest";
import photos from "../data/camera-roll.json";
import { Collection } from "../scenes/Collection";
import { About } from "../scenes/Profile";

afterEach(cleanup);
const manifest = "src/data/camera-roll.json";

it("starts on standby at Home and indexes only the board and crew on About", async () => {
  const user = userEvent.setup();
  const { container } = render(
    <>
      <Collection>{null}</Collection>
      <About />
    </>,
  );
  expect(container.querySelector(".desk-camera")?.children).toHaveLength(1);
  expect(container.querySelector(".desk-camera .photo-img")).toBeNull();
  const index = screen.getByRole("button", { name: "Photo index" });
  await user.click(index);
  const strip = within(screen.getByRole("group", { name: "Film strip" }));
  expect(container.innerHTML).not.toMatch(/Momo in a box/i);
  const roll = readFileSync(manifest, "utf8");
  expect(roll).not.toMatch(/Momo in a box/i);
  expect(JSON.parse(roll).map((entry: { id: string }) => entry.id)).toEqual([
    "board",
    "crew",
  ]);
  const selected = strip.getByRole("button", {
    name: "Cat circuit board",
    pressed: true,
  });
  selected.focus();
  await user.keyboard("{Escape}");
  expect(index).toHaveFocus();
  await user.click(index);
  await user.click(
    screen.getByRole("button", { name: "Momo, Gojo and Fuji", pressed: false }),
  );
  expect(index).toHaveFocus();
  expect(container.querySelector(".exif")).toHaveTextContent("02/02");
});

it("shows a synced photo on both cameras and counts it in the roll", async () => {
  const user = userEvent.setup();
  const photo = {
    id: "bay",
    kind: "photo",
    src: "/photos/bay.webp",
    title: "The bay",
    alt: "Sunset",
    exif: "DUSK",
  };
  photos.unshift(photo);
  try {
    const { container } = render(
      <>
        <Collection>{null}</Collection>
        <About />
      </>,
    );
    expect(container.querySelector(".desk-camera .photo-img")).toHaveAttribute(
      "src",
      photo.src,
    );
    expect(
      screen.getByRole("img", { name: photo.alt }).querySelector("img"),
    ).toHaveAttribute("src", photo.src);
    expect(container.querySelector(".exif")).toHaveTextContent("DUSK · 01/03");
    await user.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(container.querySelector(".exif")).toHaveTextContent("03/03");
  } finally {
    photos.shift();
  }
});

it("preserves the pixel portrait byte for byte", () => {
  expect(
    createHash("sha256")
      .update(readFileSync("public/art/portrait.webp"))
      .digest("hex"),
  ).toBe("d7091689dad32de06e433ab93f3f23992ddd6074cc1487446c778c857e5a0e49");
});

it("keeps dark glass all the way to the bezel on the transparent camera", async () => {
  const bytes = readFileSync("public/art/camera.webp");
  const { data, info } = await sharp(bytes)
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: 1002, height: 815, channels: 4 });
  for (const x of [0, 1001])
    for (const y of [0, 814]) expect(data[4 * (y * 1002 + x) + 3]).toBe(0);
  for (let i = 12; i < bytes.length;) {
    expect(["EXIF", "XMP ", "ICCP"]).not.toContain(
      bytes.toString("ascii", i, i + 4),
    );
    const size = bytes.readUInt32LE(i + 4);
    i += 8 + size + (size % 2);
  }
  let brightest = 0;
  for (let y = 298; y <= 670; y++)
    for (let x = 160; x <= 582; x++) {
      if (x > 508 && y < 345) continue;
      const i = 4 * (y * 1002 + x);
      brightest = Math.max(brightest, data[i], data[i + 1], data[i + 2]);
    }
  expect(brightest).toBeLessThan(64);
});

it("orients phone shots before stripping metadata and checks the published roll offline", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "camera-roll-"));
  const sync = (...args: string[]) =>
    execFileSync(
      process.execPath,
      [resolve("scripts/sync-photos.mjs"), ...args],
      { cwd, stdio: "pipe" },
    );
  const path = join(cwd, manifest);
  const readRoll = () => JSON.parse(readFileSync(path, "utf8"));
  const output = join(cwd, "public/photos/bay-view.webp");
  try {
    mkdirSync(join(cwd, "src/data"), { recursive: true });
    mkdirSync(join(cwd, "photos-inbox"));
    writeFileSync(path, readFileSync(manifest));
    const phone = join(cwd, "photos-inbox", "Bay View.JPG");
    await sharp({
      create: { width: 764, height: 840, channels: 3, background: "red" },
    })
      .composite([
        {
          input: {
            create: {
              width: 764,
              height: 420,
              channels: 3,
              background: "blue",
            },
          },
          top: 0,
          left: 0,
        },
      ])
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "1/1 2/1 3/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toFile(phone);
    const original = await sharp(readFileSync(phone)).metadata();
    expect(original.orientation).toBe(6);
    expect(original.exif?.includes(Buffer.from([0x25, 0x88, 4, 0]))).toBe(true);
    sync();
    const roll = readRoll();
    expect(roll).toMatchObject([
      { id: "bay-view", kind: "photo", src: "/photos/bay-view.webp" },
      { kind: "board" },
      { kind: "crew" },
    ]);
    const published = readFileSync(output);
    const meta = await sharp(published).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 840, height: 764 });
    expect([meta.exif, meta.xmp, meta.icc]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    const pixels = await sharp(published).raw().toBuffer();
    expect(pixels[0]).toBeGreaterThan(200);
    expect(pixels[839 * 3 + 2]).toBeGreaterThan(200);
    const edits = { title: "The bay", alt: "Sunset", exif: "DUSK" };
    Object.assign(roll[0], edits);
    writeFileSync(path, JSON.stringify(roll));
    sync(phone, "--replace-defaults");
    expect(readRoll()).toMatchObject([edits]);
    const other = join(cwd, "other");
    mkdirSync(other);
    await sharp(published).flop().png().toFile(join(other, "bay-view.png"));
    sync("--dir", other);
    expect(readRoll()).toMatchObject([{ id: "bay-view-2" }, edits]);
    expect(readFileSync(output).equals(published)).toBe(true);
    sync("--check");
    const bytes = Buffer.concat([
      readFileSync(output),
      Buffer.from("EXIF\x04\0\0\0test"),
    ]);
    bytes.writeUInt32LE(bytes.length - 8, 4);
    writeFileSync(output, bytes);
    expect(() => sync("--check")).toThrow(/EXIF/);
    await sharp(published).resize(100, 100).webp().toFile(output);
    expect(() => sync("--check")).toThrow(/840/);
    rmSync(output);
    expect(() => sync("--check")).toThrow(/bay-view/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);
