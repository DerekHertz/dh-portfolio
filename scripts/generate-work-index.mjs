import { email, github, linkedin, projectDeck } from "../src/content.ts";
import resume from "../src/data/resume.generated.json" with { type: "json" };

const groups = [
  {
    id: "independent-projects",
    title: "Independent Projects",
    kind: "product",
  },
  { id: "omscs-coursework", title: "OMSCS Coursework", kind: "coursework" },
].map((group) => ({
  ...group,
  cards: projectDeck.filter((card) => card.kind === group.kind),
}));

const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (url, label) => `<a href="${escape(url)}">${escape(label)}</a>`;

function proofList(items) {
  const rows = items.map((item) => {
    const source = item.href ? link(item.href, item.linkText) : "";
    return `<li><strong>${escape(item.label)}</strong> ${escape(item.receipt)} ${source}</li>`;
  });
  return `<aside>
    <h4>Off-happy-path proof</h4>
    <ul>${rows.join("")}</ul>
  </aside>`;
}

function article(card) {
  const { spec, name, fullTitle, kind } = card;
  const product = kind === "product";
  return `<article id="${escape(card.id)}">
    <p class="stack">${escape(card.stack)}${product ? " · " + escape(spec.headline) : ""}</p>
    <h3>${link("#" + card.id, name)}</h3>
    ${name === fullTitle ? "" : `<p><strong>${escape(fullTitle)}</strong></p>`}
    <p class="pitch">${escape(card.pitch)}</p>
    <div class="links">
      ${link(card.page, card.linkLabel)}
      ${card.walkthrough ? link(card.walkthrough.href, card.walkthrough.label) : ""}
      ${product ? link(github + "/" + card.repo, "GitHub repository") : "<strong>Private coursework (Georgia Tech OMSCS Honor Code)</strong>"}
    </div>
    <dl>
      <dt>What it is</dt><dd>${escape(spec.overview)}</dd>
      <dt>Approach</dt><dd>${escape(spec.approach)}</dd>
      <dt>Trade-offs</dt><dd>${escape(spec.tradeoffs)}</dd>
      <dt>Verification</dt><dd>${escape(spec.verified)}</dd>
    </dl>
    ${product ? proofList(spec.proof) : ""}
  </article>`;
}

const devFont = (family) =>
  `/node_modules/@fontsource-variable/${family}/files/${family}-latin-standard-normal.woff2`;

export function renderWorkIndexHtml(font = devFont) {
  const name = escape(resume.person.displayName);
  const title = name + " • Work Index";
  const description = `Explore ${name}’s independent projects and Georgia Tech OMSCS coursework, with demos, engineering decisions and test results.`;
  const canonical = "https://derekhertzell.dev/work/";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="canonical" href="${canonical}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta name="description" content="${description}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${canonical}" />
  <meta name="twitter:card" content="summary_large_image" />
  ${['property="og:', 'name="twitter:']
    .map(
      (prefix) => `<meta ${prefix}title" content="${title}" />
  <meta ${prefix}description" content="${description}" />
  <meta ${prefix}image" content="https://derekhertzell.dev/og-card.png" />
  <meta ${prefix}image:alt" content="${name} beside a cherry-red pocket pet with three cat charms." />`,
    )
    .join("\n  ")}
  <style>
    @font-face { font-family: Hubot; src: url("${font("hubot-sans")}") format("woff2"); font-display: swap }
    @font-face { font-family: Mona; src: url("${font("mona-sans")}") format("woff2"); font-display: swap }
    body { --ink: #2e1a40; --ruby: #a11040; color: var(--ink); background: #fffaf2; max-width: 68rem; margin: auto; padding: clamp(1rem, 4vw, 3rem); font: 1rem/1.55 Mona, sans-serif; overflow-wrap: anywhere }
    h1, h2, h3, h4, p, dd { margin: 0 }
    h1, h2, h3, h4, .links a, nav > a, .stamp { font-family: Hubot, sans-serif; font-variation-settings: "wdth" 125; line-height: 1.15 }
    a { color: var(--ruby); font-weight: 680; text-underline-offset: .2em }
    a:hover { text-decoration-thickness: 2px }
    a:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px }
    .stamp, .stack { color: var(--ruby); font-weight: 770; font-size: .875rem }
    .stamp { display: flex; gap: .8rem; align-items: center; letter-spacing: .1em; text-transform: uppercase }
    h1 { margin: .3em 0 .1em; font-size: clamp(1.75rem, 7vw, 3.8rem); letter-spacing: -.035em }
    header strong, .pitch { font-size: 1.125rem }
    header strong { display: block; text-wrap: balance }
    header p { margin: .5rem 0 }
    .links { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem 1.2rem; font-size: .925rem }
    .links a { padding-block: .55rem }
    @media (max-width: 30rem) {
      .links { font-size: .85rem; column-gap: .85rem }
      header .links a[href^="mailto:"] { flex-basis: 100% }
    }
    main { border-top: 3px solid; margin-top: 1.4rem; padding-top: 1.6rem; display: grid; gap: 2rem }
    nav > a { display: block; margin: 1.2rem 0 .45rem }
    nav ol { list-style: decimal-leading-zero; padding-left: 1.7rem; margin: 0; font-size: .95rem }
    nav li { padding: .25rem 0 .25rem .25rem }
    nav li::marker { color: var(--ruby); font-variant-numeric: tabular-nums; font-size: .85em }
    nav li a, h3 a { color: inherit; text-decoration: none }
    nav li a:hover, h3 a:hover { text-decoration: underline }
    h2 { font-size: clamp(1.35rem, 4.9vw, 1.85rem) }
    section, article { scroll-margin-top: 1rem }
    section + section { margin-top: 2rem }
    article { border-top: 1px solid #aa99ad; padding: 1.5rem 0; margin-top: 1rem }
    h3 { font-size: clamp(1.25rem, 4vw, 1.65rem); margin: .35rem 0 }
    h3 a::after { content: " #"; color: var(--ruby); font-size: .8em }
    dt { font-weight: 750 }
    dd { margin-bottom: .8rem }
    aside { background: #f9ece7; border-left: .25rem solid var(--ruby); padding: 1rem 1.25rem }
    aside ul { margin: .5rem 0 0; padding-left: 1.1rem }
    aside li + li { margin-top: .45rem }
    @media (min-width: 48rem) {
      main { grid-template-columns: 16rem minmax(0, 1fr); gap: 4vw }
      dl { display: grid; grid-template-columns: 8.5rem 1fr; column-gap: 1rem }
    }
    @media (min-width: 48rem) and (min-height: 38rem) {
      nav { position: sticky; top: 1.5rem; align-self: start }
    }
    @media print {
      body { background: white; color: black; padding: 0; font-size: 10pt }
      main { display: block }
      nav, h3 a::after { display: none }
      article { break-inside: avoid; padding: .75rem 0 }
      h2, dt { break-after: avoid }
      h1 { font-size: 24pt }
      aside { padding: .5rem 1rem }
    }
  </style>
</head>
<body>
  <header>
    <div class="stamp"><img src="/favicon.svg" width="56" height="32" alt="" /> Work Index</div>
    <h1>${name}</h1>
    <strong>Software Engineer · ${escape(resume.person.location)} · Bay Area</strong>
    <p>I build AI and full-stack products, with a systems engineer’s eye for what can break.</p>
    <div class="links">
      ${link("/", "Interactive Desk")}
      ${link(resume.pdf.href, "Résumé PDF")}
      ${link("mailto:" + email, email)}
      ${link(github, "GitHub")}
      ${link(linkedin, "LinkedIn")}
    </div>
  </header>
  <main>
    <nav aria-label="Quick Jump">
      <h2>Quick Jump</h2>
      ${groups
        .map(
          (group) => `${link("#" + group.id, group.title)}
      <ol>${group.cards.map((card) => `<li>${link("#" + card.id, card.name)}</li>`).join("")}</ol>`,
        )
        .join("\n")}
    </nav>
    <div>
      ${groups
        .map(
          (group) => `<section id="${group.id}">
        <h2>${group.title}</h2>
        ${group.cards.map(article).join("\n")}
      </section>`,
        )
        .join("\n")}
    </div>
  </main>
</body>
</html>`;
}

export function workIndexPlugin() {
  return {
    name: "work-index",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url.split("?")[0];
        if (
          !["/work", "/work/"].includes(path) ||
          !["GET", "HEAD"].includes(req.method)
        )
          return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(req.method === "HEAD" ? undefined : renderWorkIndexHtml());
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = req.url.replace(/^\/work(?=\?|$)/, "/work/");
        next();
      });
    },
    generateBundle(_, bundle) {
      const font = (family) => {
        const asset = Object.values(bundle).find(
          (file) =>
            file.type === "asset" &&
            file.names.includes(`${family}-latin-standard-normal.woff2`),
        );
        if (!asset) throw new Error(`Missing Work Index font: ${family}`);
        return "/" + asset.fileName;
      };
      this.emitFile({
        type: "asset",
        fileName: "work/index.html",
        source: renderWorkIndexHtml(font),
      });
    },
  };
}
