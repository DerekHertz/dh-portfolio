import { execFileSync } from "node:child_process";
import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { month, pdfHref, projectId, reviewed } from "../src/data/resume.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const jsonPath = join(root, "src/data/resume.generated.json");
const pdfPath = join(root, "public", pdfHref);

function requireMatch(condition, field) {
  if (!condition) throw new Error("Review required for " + field);
}

// Read only the argument groups of known macros.
function groups(input, count) {
  const values = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (depth === 0 && /\s/.test(c)) continue;
    requireMatch(depth > 0 || c === "{", "macro argument");
    if (c === "\\") {
      i++;
    } else if (c === "{") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        values.push(input.slice(start, i));
        if (values.length === count) return values;
      }
    }
  }
  throw new Error("Incomplete résumé macro");
}

function plain(input) {
  return input
    .replace(/\\(?:textbf|emph)\{([^{}]+)\}/g, "$1")
    .replace(/\\&/g, "&")
    .replace(/, &/g, " &")
    .replace(/\s+/g, " ")
    .trim();
}

function importCv(cvRoot) {
  const base = resolve(cvRoot, "base");
  const file = join(base, "resume_base_product.tex");
  requireMatch(
    lstatSync(base).isDirectory() &&
      lstatSync(file).isFile() &&
      lstatSync(file).nlink === 1,
    "CV path",
  );
  const tex = readFileSync(file, "utf8")
    .replace(
      /\s*\$\|\$\s*(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/g,
      "",
    )
    .replace(/\s*\$\|\$\s*\\href\{mailto:[^{}]+\}\{[^{}]+\}/gi, "")
    .replace(/,?\s*\\textbf\{GPA[: ]+[\d.]+\}|,\s*GPA[: ]+[\d.]+/gi, "");
  const source = tex.replace(/(?<!\\)%[^\n]*/g, "");
  checkPrivacy(source.replaceAll("@{", "{"));
  const [header, work, products, schools, skills, ...extra] =
    source.split(/\\section\{[^}]+\}/);
  requireMatch(
    !extra.length &&
      isDeepStrictEqual(
        [...source.matchAll(/\\section\{([^}]+)\}/g)].map((m) => m[1]),
        ["Experience", "Projects", "Education", "Technical Skills"],
      ),
    "sections",
  );
  requireMatch(
    header.includes(reviewed.person.displayName) &&
      header.includes(reviewed.person.location),
    "identity",
  );

  const jobs = work.split(/\\resumeSubheading\b/).slice(1);
  requireMatch(jobs.length === reviewed.experience.length, "roles");
  const experience = jobs.map((block, i) => {
    const [role, dates, employer, city] = groups(block, 4).map(plain);
    const job = reviewed.experience[i];
    requireMatch(
      dates === month(job.start) + " - " + month(job.end),
      "employment dates",
    );
    const claims = [...block.matchAll(/\\resumeItem\b/g)]
      .map((m) => groups(block.slice(m.index + m[0].length), 1)[0])
      .join(" ");
    const evidence =
      job.id === "terray-process"
        ? [/barcode/i, /review/i, /snowflake/i]
        : [/paper/i, /evaluation/i, /record/i];
    requireMatch(
      evidence.every((pattern) => pattern.test(claims)),
      "role evidence",
    );
    return { ...job, role, employer, city };
  });

  const names = products
    .split(/\\resumeProjectHeading\b/)
    .slice(1)
    .map((block) => {
      const [title] = groups(block, 2);
      const [label] = groups(title.trim().replace(/^\\textbf\b/, ""), 1);
      const name = label.startsWith("\\href")
        ? groups(label.slice(5), 2)[1]
        : label;
      return projectId(name === "UnderWraps" ? "Under Wraps" : name);
    });
  requireMatch(
    isDeepStrictEqual([...names].sort(), [...reviewed.projectIds].sort()),
    "products",
  );

  const degrees = schools.split(/\\resumeSubheading\b/).slice(1);
  requireMatch(degrees.length === reviewed.education.length, "degree count");
  const education = degrees.map((block, i) => {
    const [institution, dates, title] = groups(block, 4).map(plain);
    const entry = reviewed.education[i];
    const active = entry.status === "in-progress";
    const expectedDates = active
      ? month(entry.start) + " - " + month(entry.expectedEnd) + " (expected)"
      : entry.start
        ? month(entry.start) + " - " + month(entry.end)
        : month(entry.end);
    requireMatch(dates === expectedDates, "degree dates");
    const baseTitle = entry.degree + " " + entry.field;
    const validTitles = entry.concentration
      ? [
          `${baseTitle} (${entry.concentration})`,
          `${baseTitle} (${entry.concentration}, Part-Time)`,
          `${baseTitle} (${entry.concentration}), in progress`,
          `${baseTitle} (${entry.concentration}, Part-Time), in progress`,
        ]
      : [baseTitle, `${baseTitle}, in progress`];
    requireMatch(validTitles.includes(title), "degree");
    if (active)
      requireMatch(
        /\bOS\b/.test(block) && /\bNetworks\b/.test(block),
        "course topics",
      );
    return { ...entry, institution };
  });
  const skillGroups = skills
    .split(/\\textbf\b/)
    .slice(1)
    .map((block) => {
      const [label, items] = groups(block, 2).map(plain);
      requireMatch(items.startsWith(": "), "skill group");
      return { label, items: items.slice(2).split(", ") };
    });
  return { data: { ...reviewed, experience, education, skillGroups }, tex };
}

function checkPrivacy(text) {
  requireMatch(
    !/@|mailto:|\bgpa\b|(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/i.test(
      text,
    ),
    "public privacy",
  );
}

function renderPdf(tex) {
  const settings = String.raw`\pdfinfoomitdate=1
\pdftrailerid{}
\pdfsuppressptexinfo=15
\pdfobjcompresslevel=0
`;
  // Keep the temporary files on the WSL filesystem. Only the sanitized TeX
  // and resulting PDF cross the process boundary.
  const compile = `
import pathlib, subprocess, sys, tempfile
with tempfile.TemporaryDirectory() as directory:
    base = pathlib.Path(directory)
    (base / "resume.tex").write_bytes(sys.stdin.buffer.read())
    subprocess.run(sys.argv[1:], cwd=base, check=True, stdout=subprocess.DEVNULL)
    sys.stdout.buffer.write((base / "resume.pdf").read_bytes())
`;
  return execFileSync(
    "wsl",
    [
      "--exec",
      "env",
      "SOURCE_DATE_EPOCH=0",
      "python3",
      "-c",
      compile,
      "pdflatex",
      "-interaction=nonstopmode",
      "-halt-on-error",
      "-no-shell-escape",
      "resume.tex",
    ],
    { input: settings + tex, stdio: "pipe", windowsHide: true },
  );
}

function checkPrivacyPdf(pdf) {
  const raw = pdf.toString("latin1");
  requireMatch(raw.startsWith("%PDF-") && /%%EOF\s*$/.test(raw), "PDF format");
  // pdfTeX writes binary font programs and compressed page streams. Inspect
  // their decoded contents separately from the surrounding PDF dictionaries.
  const body = raw.replace(
    /\bstream\r?\n([\s\S]*?)endstream/g,
    (_, stream, offset) => {
      const dictionary = raw.slice(
        Math.max(0, raw.lastIndexOf("endobj", offset)),
        offset,
      );
      if (!/\/FlateDecode\b/.test(dictionary)) return stream;
      const { buffer, engine } = inflateSync(Buffer.from(stream, "latin1"), {
        info: true,
      });
      const decoded = buffer.toString("latin1");
      const trailing = stream.slice(engine.bytesWritten);
      // Type 1 fonts have a binary encrypted segment after the clear header.
      const encrypted = dictionary.match(
        /\/Length1\s+(\d+)\s+\/Length2\s+(\d+)/,
      );
      if (encrypted && decoded.startsWith("%!PS-Adobe")) {
        const start = Number(encrypted[1]);
        const end = start + Number(encrypted[2]);
        return decoded.slice(0, start) + decoded.slice(end) + trailing;
      }
      return decoded + trailing;
    },
  );
  // Cross-reference offsets and font width arrays can resemble phone numbers.
  checkPrivacy(
    body
      .replace(/^\d{10} \d{5} [nf] *$/gm, "")
      .replace(/obj\s*\[[\d.\s]+\]\s*endobj/g, ""),
  );
  requireMatch(
    body.match(/\/Type\s*\/Page\b/g)?.length === 1,
    "PDF page count",
  );
}

function publish(json, pdf) {
  const files = [
    [pdfPath, pdf],
    [jsonPath, json],
  ].map(([path, bytes]) => ({
    path,
    bytes,
    temp: path + "." + process.pid + ".tmp",
    previous: existsSync(path) ? readFileSync(path) : null,
  }));
  const replaced = [];
  try {
    for (const file of files) {
      mkdirSync(dirname(file.path), { recursive: true });
      writeFileSync(file.temp, file.bytes, { flag: "wx" });
    }
    for (const file of files) {
      renameSync(file.temp, file.path);
      replaced.push(file);
    }
  } catch (error) {
    for (const file of replaced) {
      if (file.previous) writeFileSync(file.path, file.previous);
      else rmSync(file.path);
    }
    throw error;
  } finally {
    for (const file of files) rmSync(file.temp, { force: true });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      "cv-root": { type: "string" },
      write: { type: "boolean" },
      check: { type: "boolean" },
      "dry-run": { type: "boolean" },
    },
  });
  requireMatch(
    [values.write, values.check, values["dry-run"]].filter(Boolean).length <= 1,
    "mode",
  );
  const cvRoot = values["cv-root"];
  requireMatch(cvRoot || values.check, "--cv-root");
  const { data, tex } = cvRoot ? importCv(cvRoot) : { data: reviewed };
  requireMatch(isDeepStrictEqual(data, reviewed), "public fields");
  checkPrivacy(JSON.stringify(data));
  const pdf = values.check ? readFileSync(pdfPath) : renderPdf(tex);
  checkPrivacyPdf(pdf);
  const record = {
    ...data,
    pdf: {
      href: pdfHref,
      pageCount: 1,
      byteLength: pdf.length,
      sha256: createHash("sha256").update(pdf).digest("hex"),
    },
  };
  const json = JSON.stringify(record, null, 2) + "\n";
  if (values.check) {
    const committed = readFileSync(jsonPath, "utf8").replaceAll("\r\n", "\n");
    requireMatch(committed === json, "public schema or PDF digest");
  }
  if (values.write) publish(json, pdf);
  console.log(
    "Résumé " +
      (values.check ? "checked" : values.write ? "written" : "dry run") +
      ` · ${data.experience.length} roles, ${data.education.length} degrees, ${data.projectIds.length} projects · 1 page, ` +
      pdf.length +
      " bytes · " +
      record.pdf.sha256,
  );
}

try {
  main();
} catch (error) {
  console.error(
    error.message.startsWith("Review required for ")
      ? error.message
      : "Résumé sync failed. Check the input format and artifact paths.",
  );
  process.exitCode = 1;
}
