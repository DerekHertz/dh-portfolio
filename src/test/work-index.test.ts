// @vitest-environment jsdom
import { expect, it } from "vitest";
import { email, github, linkedin, projectDeck } from "../content";
// @ts-expect-error The Node build script has no TypeScript declaration.
import { renderWorkIndexHtml } from "../../scripts/generate-work-index.mjs";

const html: string = renderWorkIndexHtml();
const doc = new DOMParser().parseFromString(html, "text/html");
const links = (root: Element) =>
  [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));

it("publishes a script-free Work Index with direct contact and résumé links", () => {
  expect(html).not.toMatch(
    /<script|@gmail\.com|\bgpa\b|\b\d{3}[-. )]+\d{3}[-. ]\d{4}\b/i,
  );
  expect(doc.title).toBe("Derek Hertzell • Work Index");
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
    "https://derekhertzell.dev/work/",
  );
  expect(doc.querySelector("h1")?.textContent).toBe("Derek Hertzell");
  const header = doc.querySelector("header")!;
  expect(header.textContent).toContain(
    "Software Engineer · Berkeley, CA · Bay Area",
  );
  expect(header.textContent).toContain(
    "I build AI and full-stack products, with a systems engineer’s eye for what can break.",
  );
  expect(links(header)).toEqual(
    expect.arrayContaining([
      "/",
      "/resume/derek-hertzell.pdf",
      "mailto:" + email,
      github,
      linkedin,
    ]),
  );
});

it("indexes every card in deck order with its permalink and spec", () => {
  const jump = links(doc.querySelector('nav[aria-label="Quick Jump"]')!);
  for (const [id, kind] of [
    ["independent-projects", "product"],
    ["omscs-coursework", "coursework"],
  ]) {
    expect(jump).toContain("#" + id);
    const cards = projectDeck.filter((card) => card.kind === kind);
    const articles = [...doc.querySelectorAll("#" + id + " article")];
    expect(articles.map((a) => a.id)).toEqual(cards.map((card) => card.id));
    cards.forEach((card, i) => {
      const article = articles[i];
      expect(jump).toContain("#" + card.id);
      expect(links(article)).toContain("#" + card.id);
      for (const text of [card.name, card.fullTitle, card.stack, card.pitch])
        expect(article.textContent).toContain(text);
      expect(
        [...article.querySelectorAll("dl > *")].map((item) => item.textContent),
      ).toEqual([
        "What it is",
        card.spec.overview,
        "Approach",
        card.spec.approach,
        "Trade-offs",
        card.spec.tradeoffs,
        "Verification",
        card.spec.verified,
      ]);
    });
  }
});

it("keeps demos, repositories, walkthroughs and regression evidence with their products", () => {
  for (const card of projectDeck) {
    if (card.kind !== "product") continue;
    const article = doc.getElementById(card.id)!;
    const urls = links(article);
    expect(urls).toContain(card.page);
    expect(urls).toContain(github + "/" + card.repo);
    if ("walkthrough" in card) expect(urls).toContain(card.walkthrough.href);
    expect(article.textContent).toContain(card.spec.headline);
    for (const proof of card.spec.proof) {
      expect(article.textContent).toContain(proof.receipt);
      if ("href" in proof) expect(urls).toContain(proof.href);
    }
  }
});

it("links coursework only to its anchor and public Georgia Tech overview", () => {
  const section = doc.getElementById("omscs-coursework")!;
  expect(section.querySelector("pre, code")).toBeNull();
  expect(section.innerHTML).not.toMatch(/github|[a-z]:[\\/](?!\/)/i);
  for (const card of projectDeck) {
    if (card.kind !== "coursework") continue;
    const article = doc.getElementById(card.id)!;
    expect(links(article)).toEqual(["#" + card.id, card.page]);
    expect(article.textContent).toContain(
      "Private coursework (Georgia Tech OMSCS Honor Code)",
    );
  }
});
