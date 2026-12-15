import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { parseArgs } from "node:util";
import { inflateSync } from "node:zlib";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const roots = new Set([
  ".gitignore",
  ".openai/hosting.json",
  "AGENTS.md",
  "LICENSE",
  "README.md",
  "index.html",
  "migrations/0001_visitors_log.sql",
  "package.json",
  "package-lock.json",
  "test-staleness.config.json",
  "tsconfig.json",
  "vite.config.mjs",
  "worker/index.js",
  "wrangler.example.jsonc",
]);

function allowed(file) {
  // This private validation fixture deliberately contains phone and GPA examples.
  if (file === "src/test/resume.test.ts" || file.includes("photos-inbox/"))
    return false;
  return (
    roots.has(file) ||
    /^(\.agents\/skills|design|docs|public|scripts|src|tests|verification)\/[\w/-]+(?:\.[\w-]+)*$/.test(
      file,
    )
  );
}

function destination(path) {
  const source = realpathSync(git("rev-parse", "--show-toplevel").trim());
  function requireExternal(dir) {
    const rel = relative(source, dir);
    if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
      throw new Error("Choose an output directory outside the repository");
  }
  let parent = resolve(path);
  requireExternal(parent);
  const missing = [];
  while (!existsSync(parent)) {
    if (dirname(parent) === parent)
      throw new Error("Output drive is unavailable");
    missing.unshift(basename(parent));
    parent = dirname(parent);
  }
  const out = join(realpathSync(parent), ...missing);
  requireExternal(out);
  if (existsSync(out) && readdirSync(out).length)
    throw new Error("Choose an empty output directory");
  return out;
}

function indexFiles() {
  const entries = git(
    "ls-files",
    "--stage",
    "-z",
    "--full-name",
    "--",
    ":/",
  ).split("\0");
  const files = [];
  for (const entry of entries) {
    if (!entry) continue;
    const tab = entry.indexOf("\t");
    const info = entry.slice(0, tab);
    const file = entry.slice(tab + 1);
    const [mode, hash, stage] = info.split(" ");
    if (stage !== "0")
      throw new Error("Resolve index conflicts before exporting");
    if (!allowed(file)) continue;
    if (!/^100(644|755)$/.test(mode))
      throw new Error("Expected regular file: " + file);
    files.push({ file, hash });
  }
  if (!files.length) throw new Error("No public files staged");
  const blobs = execFileSync("git", ["cat-file", "--batch"], {
    input: files.map(({ hash }) => hash + "\n").join(""),
    maxBuffer: 128 * 1024 * 1024,
  });
  let offset = 0;
  return files.map(({ file, hash }) => {
    const end = blobs.indexOf(10, offset);
    const [id, type, size] = blobs.toString("ascii", offset, end).split(" ");
    if (id !== hash || type !== "blob")
      throw new Error("Missing blob: " + file);
    offset = end + 1 + Number(size) + 1;
    return { file, bytes: blobs.subarray(end + 1, offset - 1) };
  });
}

const checks = {
  Gmail: /@gmail\.com/i,
  phone:
    /\b(?:1[ .-]?)?(?:[2-9]\d{9}|\(?\d{3}(?:\)[ .-]?|[ .-])\d{3}[ .-]?\d{4})\b/,
  GPA: /\bgpa\s*[:=]?\s*\d/i,
  drive: /\b[a-z]:[\\/]/i,
  credential:
    /-----BEGIN (?:\w+ )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-|xox[baprs]-)[\w-]{16,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|(?:api[_-]?key|token|secret|password)["']?\s*[:=]\s*["']?[\w+/.=-]{8,}/i,
};

function verify(file, text) {
  // The card illustration generator uses a ten-digit modulus (2^31 - 1).
  if (file === "src/scenes/CardFront.tsx")
    text = text.replaceAll(String(2 ** 31 - 1), "");
  for (const [kind, pattern] of Object.entries(checks))
    if (pattern.test(text)) throw new Error("Blocked " + kind + " in " + file);
}

function pdfText(bytes) {
  const raw = bytes.toString("latin1");
  return raw
    .replace(/\bstream\r?\n([\s\S]*?)endstream/g, (_, stream, position) => {
      const dictionary = raw.slice(
        Math.max(0, raw.lastIndexOf("endobj", position)),
        position,
      );
      if (!dictionary.includes("/FlateDecode")) return stream;
      const { buffer, engine } = inflateSync(Buffer.from(stream, "latin1"), {
        info: true,
      });
      const decoded = buffer.toString("latin1");
      const trailing = stream.slice(engine.bytesWritten);
      // Type 1 font programs contain an encrypted binary segment.
      const lengths = dictionary.match(/\/Length1\s+(\d+)\s+\/Length2\s+(\d+)/);
      if (lengths && decoded.startsWith("%!PS-Adobe")) {
        const start = Number(lengths[1]);
        return (
          decoded.slice(0, start) +
          decoded.slice(start + Number(lengths[2])) +
          trailing
        );
      }
      return decoded + trailing;
    })
    .replace(/^\d{10} \d{5} [nf] *$/gm, "")
    .replace(/obj\s*\[[\d.\s]+\]\s*endobj/g, "");
}

function verifyImage(file, bytes) {
  // Only accept the image chunks used by the site. Reject metadata and trailers.
  const webp = /\.webp$/i.test(file);
  if (
    webp &&
    (bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WEBP" ||
      bytes.readUInt32LE(4) + 8 !== bytes.length)
  )
    throw new Error("Invalid WebP container in " + file);
  const allowed = webp
    ? ["VP8X", "VP8 ", "VP8L", "ALPH"]
    : ["IHDR", "IDAT", "IEND", "pHYs"];
  let at = webp ? 12 : 8;
  while (at + 8 <= bytes.length) {
    const start = webp ? at : at + 4;
    const type = bytes.toString("latin1", start, start + 4);
    if (!allowed.includes(type))
      throw new Error("Unexpected image chunk in " + file);
    const size = webp ? bytes.readUInt32LE(at + 4) : bytes.readUInt32BE(at);
    at += webp ? 8 + size + (size % 2) : 12 + size;
  }
  if (at !== bytes.length) throw new Error("Invalid image length in " + file);
}

function prepare({ file, bytes }) {
  verify(file, file);
  if (/\.pdf$/i.test(file)) {
    verify(file, pdfText(bytes));
  } else if (/\.(webp|png)$/i.test(file)) {
    verifyImage(file, bytes);
  } else {
    let text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    if (file.endsWith(".md"))
      text = text.replace(/\bF:[\\/]tmp[\\/]([\w-]+\.(?:png|jpg))\b/gi, "./$1");
    verify(file, text);
    bytes = Buffer.from(text);
  }
  return { file, bytes };
}

function main() {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  const out = destination(
    values.out ?? join("F:" + sep, "tmp", "dh-2001-public-snapshot"),
  );
  const files = indexFiles().map(prepare);
  for (const { file, bytes } of files) {
    const target = join(out, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes, { flag: "wx" });
  }
  console.log(`Verified ${files.length} files. To publish a new repository in PowerShell:

Set-Location -LiteralPath '${out.replaceAll("'", "''")}'
git init -b main
$env:GIT_AUTHOR_NAME = $env:GIT_COMMITTER_NAME = 'Derek Hertzell'
$env:GIT_AUTHOR_EMAIL = $env:GIT_COMMITTER_EMAIL = 'DerekHertz@users.noreply.github.com'
git add --all
git commit -m "Publish Derek Hertzell's portfolio"
gh repo create DerekHertz/dh-2001-public --public --source=. --remote=origin --push`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
