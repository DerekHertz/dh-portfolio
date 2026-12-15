import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";

const manifest = "src/data/camera-roll.json";
const supported = /\.(jpe?g|png|webp|avif|heic)$/i;
const usage = `npm run sync:photos -- [--dir <path> | file ...] [--replace-defaults]
npm run sync:photos -- --check

Import JPG, JPEG, PNG, WebP, AVIF or HEIC from photos-inbox/ by default.
HEIC requires a sharp build with HEVC decoding. Keep originals private.
--replace-defaults  Remove board and crew from the roll.
--check             Check published dimensions and metadata offline.`;

async function check(photo) {
  if (!/^\/photos\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(photo.src))
    throw new Error(`Invalid photo path for ${photo.id}`);
  const bytes = await readFile(join("public", photo.src));
  if (
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP" ||
    bytes.readUInt32LE(4) + 8 !== bytes.length
  )
    throw new Error(`${photo.src} is not a valid WebP`);
  for (let i = 12; i < bytes.length;) {
    const name = bytes.toString("ascii", i, i + 4);
    if (["EXIF", "XMP ", "ICCP"].includes(name))
      throw new Error(`${photo.src} contains ${name}`);
    const size = bytes.readUInt32LE(i + 4);
    i += 8 + size + (size % 2);
    if (i > bytes.length) throw new Error(`Truncated WebP in ${photo.src}`);
  }
  const { width, height } = await sharp(bytes).metadata();
  if (width !== 840 || height !== 764)
    throw new Error(`${photo.src} must be 840 × 764`);
}

async function publish(base, webp, used) {
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (used.has(id)) continue;
    const src = `/photos/${id}.webp`;
    const path = join("public", src);
    try {
      await writeFile(path, webp, { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (!(await readFile(path)).equals(webp)) continue;
    }
    used.add(id);
    return { id, src };
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: "string" },
      "replace-defaults": { type: "boolean" },
      check: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) return console.log(usage);
  const roll = JSON.parse(await readFile(manifest, "utf8"));
  const photos = roll.filter((entry) => entry.kind === "photo");
  if (values.check) {
    for (const photo of photos) await check(photo);
    return console.log(`Checked ${photos.length} published photos.`);
  }
  if (values.dir && positionals.length) throw new Error(usage);
  const dir = values.dir ?? "photos-inbox";
  const files = positionals.length
    ? [...new Set(positionals.map((file) => resolve(file)))]
    : (await readdir(dir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && supported.test(entry.name))
        .map((entry) => join(dir, entry.name))
        .sort();
  if (!files.length) throw new Error(`No supported photos in ${dir}`);

  const used = new Set(["board", "crew"]);
  const imported = [];
  await mkdir("public/photos", { recursive: true });
  for (const file of files) {
    if (!supported.test(file)) throw new Error(`Unsupported photo: ${file}`);
    const base =
      basename(file, extname(file))
        .normalize("NFKD")
        .replace(/\p{Mark}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "photo";
    const webp = await sharp(file)
      .rotate()
      .resize(840, 764, { fit: "cover", position: "attention" })
      .webp({ quality: 88 })
      .toBuffer();
    const { id, src } = await publish(base, webp, used);
    const title = id[0].toUpperCase() + id.slice(1).replaceAll("-", " ");
    const existing = photos.find((entry) => entry.id === id);
    imported.push({ id, title, alt: title, ...existing, kind: "photo", src });
  }
  const next = [...imported, ...photos.filter((entry) => !used.has(entry.id))];
  if (!values["replace-defaults"])
    next.push(...roll.filter((entry) => entry.kind !== "photo"));
  await writeFile(manifest, JSON.stringify(next, null, 2) + "\n");
  console.log(`Synced ${imported.length} photos to public/photos/.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
