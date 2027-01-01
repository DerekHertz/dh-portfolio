import sharp from "sharp";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { github, linkedin, projectDeck } from "../src/content.ts";

let server, browser;
before(async () => {
  server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  browser = await chromium.launch({
    ignoreDefaultArgs: ["--hide-scrollbars", "--enable-unsafe-swiftshader"],
    args: [
      "--enable-gpu",
      "--disable-software-rasterizer",
      // Windows headless shell lacks dxil.dll. Use Dawn's hardware FXC path.
      ...(process.platform === "win32"
        ? ["--disable-dawn-features=use_dxc"]
        : []),
    ],
  });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

const publicRoutes = ["#home", "#projects", "#about", "#resume", "#contact"];

test("the direct system reference keeps the five public links on one line", async (t) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0] + "#system");
  await page
    .getByRole("heading", { level: 1, name: "Design system" })
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  const main = page.getByRole("navigation", { name: "Main" });
  for (const width of [320, 390, 760, 761, 1440, 2858]) {
    await page.setViewportSize({ width, height: 844 });
    const { routes, fits } = await main.evaluate((nav) => {
      const links = [...nav.querySelectorAll("a")];
      const { left, right } = nav.getBoundingClientRect();
      return {
        routes: links.map((a) => a.hash),
        fits:
          left >= 0 &&
          right <= document.documentElement.clientWidth &&
          nav.scrollWidth <= nav.clientWidth &&
          links.every((a) => a.offsetTop === links[0].offsetTop),
      };
    });
    assert.deepEqual(routes, publicRoutes);
    assert.ok(fits, "Main navigation at " + width);
  }
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
]) {
  test(`Projects restores its layout after going offline at ${width}px`, async (t) => {
    const page = await opticalPage(t);
    await page.setViewportSize({ width, height });
    await page.goto(server.resolvedUrls.local[0]);
    const contact = page.locator('nav a[href="#contact"]');
    const projects = page.locator('nav a[href="#projects"]');
    await contact.hover();
    await page.waitForLoadState("networkidle");
    const stage = await page.locator(".scene-stage").elementHandle();
    const assets = "**/assets/**";
    await page.route(assets, (route) => route.abort());
    await Promise.all([
      ...["stylesheet", "script"].map((type) =>
        page.waitForEvent("requestfailed", (request) =>
          request.resourceType() === type && request.url().includes("/assets/"),
        ),
      ),
      projects.hover(),
    ]);
    await projects.click();
    await page.locator("main.projects [role=alert] button").waitFor();
    await contact.click();
    await page.locator("main.contact h1").waitFor();
    await page.unroute(assets);
    await projects.click();

    async function deckHeight() {
      await page.locator(".deck").waitFor();
      await page.evaluate(() => document.fonts.ready);
      return page.locator(".deck").evaluate((deck) => deck.offsetHeight);
    }
    const recovered = await deckHeight();
    assert.ok(await stage.evaluate((el) => el.isConnected));
    await page.reload();
    assert.equal(recovered, await deckHeight());
  });
}

test("Projects recovers from a failed preload without reloading the page", async (t) => {
  const page = await opticalPage(t);
  const chunk = /\/Deck-[^/]+\.js(?:\?|$)/;
  await page.route(chunk, (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0]);
  const projects = page.locator('nav a[href="#projects"]');
  const failed = page.waitForEvent("requestfailed", (r) => chunk.test(r.url()));
  await projects.hover();
  await failed;
  // Let both the modulepreload and the import finish failing.
  await page.waitForLoadState("networkidle");
  await page.unroute(chunk);
  const stage = await page.locator(".scene-stage").elementHandle();
  async function visitProjects() {
    await projects.click();
    return page
      .locator("main.projects :is(h1, [role=alert])")
      .first()
      .textContent();
  }
  const first = await visitProjects();
  await page.locator('nav a[href="#contact"]').click();
  await page.locator("main.contact h1").waitFor();
  assert.equal(await visitProjects(), "Rewind Rumble");
  assert.equal(first, "Rewind Rumble");
  assert.ok(await stage.evaluate((el) => el.isConnected));
});

test("a route that failed to render can be revisited after reconnecting", async (t) => {
  const page = await opticalPage(t);
  const chunk = /\/Deck-[^/]+\.js(?:\?|$)/;
  await page.route(chunk, (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.getByText(/Page unavailable/).waitFor({ timeout: 5000 });
  const stage = await page.locator(".scene-stage").elementHandle();
  await page.unroute(chunk);
  await page.locator('nav a[href="#contact"]').click();
  await page.locator("main.contact h1").waitFor();
  await page.locator('nav a[href="#projects"]').click();
  assert.equal(
    await page
      .locator("main.projects :is(h1, [role=alert])")
      .first()
      .textContent(),
    "Rewind Rumble",
  );
  assert.ok(await stage.evaluate((el) => el.isConnected));
});

async function holdChunk(page, pattern) {
  const { promise, resolve } = Promise.withResolvers();
  await page.route(pattern, async (route) => {
    await promise;
    await route.continue();
  });
  return resolve;
}

for (const fromBack of [false, true]) {
  test(
    "a slow spec sheet keeps the requested project after paging from " +
      (fromBack ? "the card back" : "the toolbar"),
    async (t) => {
      const page = await opticalPage(t);
      if (!fromBack) await page.setViewportSize({ width: 390, height: 844 });
      const release = await holdChunk(page, /\/SpecSheet-[^/]+\.js$/);
      await page.goto(server.resolvedUrls.local[0] + "#projects");
      const paging = page.locator(".paging .spec-key");
      if (fromBack) {
        await page.getByRole("button", { name: "Flip card" }).click();
        await page.locator('[data-back="true"] .spec-key').click();
      } else await paging.click();
      await page.getByRole("button", { name: "Next project" }).click();
      await page
        .getByRole("heading", { name: "Under Wraps", level: 1 })
        .waitFor();
      release();
      const dialog = page.getByRole("dialog");
      const title = await dialog.locator("h2").innerText();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.equal(title, "Rewind Rumble");
      assert.ok(await paging.evaluate((el) => el === document.activeElement));
    },
  );
}

test("a slow Cat PCB restores focus to Under the Hood", async (t) => {
  const page = await opticalPage(t);
  const release = await holdChunk(page, /\/CatPcb-[^/]+\.js$/);
  await page.goto(server.resolvedUrls.local[0]);
  const trigger = page.locator(".cat-pcb");
  await trigger.click();
  await page.getByRole("button", { name: "Feed pet" }).click();
  release();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(await trigger.evaluate((el) => el === document.activeElement));
});

test("phone dialogs keep their frame and controls within reach", async (t) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  const dialog = page.getByRole("dialog");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(server.resolvedUrls.local[0] + "#home");
    async function checkDialog(trigger) {
      await trigger.click();
      await dialog.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const fits = await dialog.evaluate((panel) => {
        const box = panel.getBoundingClientRect();
        return (
          box.left >= 0 &&
          box.right <= document.documentElement.clientWidth &&
          box.top >= 0 &&
          box.bottom <= innerHeight &&
          [
            panel,
            ...panel.querySelectorAll(
              ".window-content, [role=tabpanel], [role=tab], button",
            ),
          ].every((el) => el.scrollWidth <= el.clientWidth)
        );
      });
      assert.ok(
        fits,
        (await dialog.locator("h2").innerText()) + " at " + width,
      );
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.ok(await trigger.evaluate((el) => el === document.activeElement));
    }
    await checkDialog(page.locator(".weather-key"));
    await checkDialog(page.locator(".cat-pcb"));
    await checkDialog(page.getByRole("button", { name: /See .* up close/ }));
    await page.locator('nav a[href="#projects"]').click();
    await checkDialog(page.locator(".paging .spec-key"));
  }
});
test("narrow Home puts the intro above the hardware and the notes below", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  await page.locator("main h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [701, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const [intro, pile, notes, nav, pcb] = await Promise.all(
      [
        ".home .intro",
        ".home .collection",
        ".desk-notes",
        ".nav",
        ".cat-pcb",
      ].map((s) => page.locator(s).boundingBox()),
    );
    assert.ok(
      intro.y + intro.height <= pile.y + 4,
      "intro before pile at " + width,
    );
    assert.ok(pile.y + pile.height <= notes.y + 4);
    assert.ok(pcb.y >= nav.y + nav.height);
    const location = await page.locator(".home .location").boundingBox();
    assert.ok(location.x >= 0 && location.x + location.width <= width);
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    );
  }
});

function luminance(rgb) {
  const [r, g, b] = Array.from(rgb, (n) => n / 255).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const navViewports = [
  [320, 568],
  [320, 900],
  [390, 844],
  [701, 900],
  [760, 900],
  [761, 900],
  [1440, 900],
  [2858, 1800],
];

test("Work Index exposes all nine projects and their evidence without JavaScript", async (t) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(server.resolvedUrls.local[0] + "work");
  assert.equal(await page.title(), "Derek Hertzell • Work Index");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const response = await page.goto(server.resolvedUrls.local[0] + "work/");
    assert.equal(response.status(), 200);
    assert.equal(await page.locator("h1").innerText(), "Derek Hertzell");
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      0,
      "Work Index overflow at " + width,
    );
    const articles = await page.locator("article").evaluateAll((items) =>
      items.map((item) => ({
        id: item.id,
        title: item.querySelector("h3").innerText,
        text: item.innerText,
        links: [...item.querySelectorAll("a")].map((a) =>
          a.getAttribute("href"),
        ),
      })),
    );
    assert.equal(articles.length, 9);
    for (const [i, card] of projectDeck.entries()) {
      const { id, title, text, links } = articles[i];
      assert.equal(id, card.id);
      assert.equal(title, card.name);
      assert.ok(links.includes("#" + id));
      assert.ok(links.includes(card.page));
      if (card.kind === "coursework") {
        assert.ok(
          text.includes("Private coursework (Georgia Tech OMSCS Honor Code)"),
        );
      } else {
        assert.ok(links.includes(github + "/" + card.repo));
        if (card.walkthrough) assert.ok(links.includes(card.walkthrough.href));
        for (const proof of card.spec.proof)
          if (proof.href) assert.ok(links.includes(proof.href));
      }
    }
  }
});

test("a slow Projects import cannot replace a newer route or steal focus", async (t) => {
  const page = await opticalPage(t, "no-preference");
  page.setDefaultTimeout(8000);
  const pending = Promise.withResolvers();
  const requested = page.waitForRequest("**/assets/Deck-*.js");
  await page.route("**/assets/Deck-*.js", async (route) => {
    await pending.promise;
    await route.continue();
  });
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const heading = page.locator(".home h1");
  await heading.waitFor();
  const projects = page.locator('nav a[href="#projects"]');
  const response = page.waitForResponse("**/assets/Deck-*.js");
  try {
    await projects.click();
    await requested;
    assert.ok(await heading.isVisible());
    await page.locator('nav a[href="#contact"]').click();
    await page.locator(".contact h1:focus").waitFor();
  } finally {
    pending.resolve();
  }
  await (await response).finished();
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished),
    ),
  );
  assert.ok(await page.locator(".contact h1:focus").isVisible());
});

test("Work Index and social links fit beside the desk controls on every route", async (t) => {
  const page = await opticalPage(t);
  for (const route of publicRoutes) {
    await page.goto(server.resolvedUrls.local[0] + route);
    await page.locator(`[data-focus="${route.slice(1)}"]`).waitFor();
    await page.evaluate(() => document.fonts.ready);
    if (route === "#projects")
      assert.ok(
        await page
          .locator('.intro .work-index-link[href="/work/"]')
          .isVisible(),
      );
    const socials = page.locator(".foot .socials");
    assert.deepEqual(
      await socials
        .locator("a")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
      ["/work/", github, linkedin],
    );
    for (const [width, height] of [
      ...navViewports,
      [960, 900],
      [961, 900],
      [1025, 900],
    ]) {
      await page.setViewportSize({ width, height });
      const fits = await socials.evaluate((group) => {
        const footer = group.closest("footer");
        const bounds = footer.getBoundingClientRect();
        const controls = [
          ...footer.querySelectorAll(".level, .weather-group, .socials a"),
        ];
        const boxes = controls.map((el) => el.getBoundingClientRect());
        return boxes.every(
          (box, i) =>
            box.width > 0 &&
            box.left >= 0 &&
            box.right <= document.documentElement.clientWidth &&
            box.top >= bounds.top &&
            box.bottom <= bounds.bottom &&
            boxes
              .slice(i + 1)
              .every(
                (other) =>
                  box.bottom <= other.top ||
                  other.bottom <= box.top ||
                  box.right + 6 <= other.left ||
                  other.right + 6 <= box.left,
              ),
        );
      });
      assert.ok(fits, route + " footer at " + width);
    }
  }
});

test("Night navigation keeps both edge insets and Day link positions", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const nav = page.getByRole("navigation", { name: "Main" });
  const positions = () =>
    nav.locator("a").evaluateAll((links) =>
      links.map((a) => {
        const { x, y } = a.getBoundingClientRect();
        return [a.hash, x, y];
      }),
    );
  await setSky(page, "Day", "clear");
  await page.locator('main[data-light="sun"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => scrollTo(0, 0));
  const day = [];
  for (const [width, height] of navViewports) {
    await page.setViewportSize({ width, height });
    day.push(await positions());
  }
  await setSky(page, "Night", "clear");
  await page.locator('main[data-light="night"]').waitFor();
  await page.evaluate(() => scrollTo(0, 0));
  for (const [i, [width, height]] of navViewports.entries()) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await positions(), day[i], "Day/Night shift at " + width);
    const { left, right, oneLine, overflow } = await nav.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const links = [...el.querySelectorAll("a")];
      const home = el.querySelector('a[href="#home"]').getBoundingClientRect();
      const contact = el
        .querySelector('a[href="#contact"]')
        .getBoundingClientRect();
      const root = document.documentElement;
      return {
        left: home.left - box.left,
        right: box.right - contact.right,
        oneLine: links.every(
          (a) =>
            a.getClientRects().length === 1 &&
            a.offsetTop === links[0].offsetTop,
        ),
        overflow:
          el.scrollWidth !== el.clientWidth ||
          root.scrollWidth !== root.clientWidth,
      };
    });
    const inset = width >= 701 ? 16 : 10;
    assert.ok(
      left >= inset && right >= inset,
      `${width}px insets ${left}, ${right}`,
    );
    assert.ok(oneLine && !overflow, "Main navigation at " + width);
  }
});

test("Night navigation clears 5.5:1 over every camera position", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  await setSky(page, "Night", "clear");
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator(".nav nav");
  for (const [width, height] of navViewports) {
    await page.setViewportSize({ width, height });
    for (const hash of publicRoutes) {
      await nav.locator('a[href="' + hash + '"]').click();
      await page
        .locator("[data-light=night]" + hash.replace("#", "."))
        .waitFor();
      const links = await nav.locator("a").evaluateAll((links) =>
        links.map((a) => {
          const { left, right, top, height } = a.getBoundingClientRect();
          return {
            left,
            right,
            y: Math.floor(top + height / 2),
            rgb: getComputedStyle(a).color.match(/\d+/g),
          };
        }),
      );
      assert.equal(links.length, 5);
      assert.ok(
        links.every(
          (link) =>
            link.y === links[0].y && link.left >= 0 && link.right <= width,
        ),
      );
      const png = await page.screenshot({
        style:
          ".nav nav a { color: transparent !important; text-shadow: none; }",
        clip: { x: 0, y: links[0].y, width, height: 1 },
      });
      const pixels = await sharp(png).removeAlpha().raw().toBuffer();
      let min = Infinity;
      for (const { left, right, rgb } of links) {
        for (let x = Math.ceil(left); x < Math.floor(right); x++) {
          const bg = luminance(pixels.subarray(3 * x, 3 * x + 3));
          min = Math.min(min, (luminance(rgb) + 0.05) / (bg + 0.05));
        }
      }
      t.diagnostic(width + " " + hash + " minimum " + min.toFixed(2));
      assert.ok(min >= 5.5);
    }
  }
});

test("course artwork matches the acrylic slab and has transparent corners", async () => {
  const { width, height } = await sharp(
    "public/art/RewindRumble.webp",
  ).metadata();
  for (const name of ["cs-6210", "cs-6200"]) {
    const plate = sharp(`public/art/${name}.webp`);
    const meta = await plate.metadata();
    assert.deepEqual(
      [meta.width, meta.height, meta.hasAlpha],
      [width, height, true],
    );
    const alpha = await plate.extractChannel("alpha").raw().toBuffer();
    for (const y of [0, height - 1]) {
      for (const x of [0, width - 1])
        assert.equal(alpha[y * width + x], 0, name);
    }
    assert.equal(
      alpha[Math.floor(height / 2) * width + Math.floor(width / 2)],
      255,
    );
  }
});

function projectLabel(index) {
  if (index < 2) return `Independent 0${index + 1} / 02`;
  const course = index < 5 ? "CS 6200 · GIOS" : "CS 6210 · AOS";
  return `${course} 0${index - 1} / 07`;
}

test("phone project actions stay on one line and clear the footer", async (t) => {
  const page = await opticalPage(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  const flip = page.locator(".intro .jelly");
  await flip.waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const label of ["Flip card", "Show front"]) {
    if (label === "Show front") await flip.click();
    const actions = page.locator(".intro .jelly, .paging button");
    const row = await actions.evaluateAll((buttons) => {
      const footer = document.querySelector("footer").getBoundingClientRect();
      return buttons.map((button) => {
        const { top, bottom } = button.getBoundingClientRect();
        const text = [...button.childNodes].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
        );
        const range = document.createRange();
        if (text) range.selectNodeContents(text);
        return {
          top,
          gap: footer.top - bottom,
          lines: range.getClientRects().length,
          fits: button.scrollWidth <= button.clientWidth,
        };
      });
    });
    assert.deepEqual(
      row.map((b) => b.lines),
      [1, 0, 0, 1],
      label,
    );
    assert.ok(row.every((b) => b.top === row[0].top && b.fits), label);
    assert.ok(row.every((b) => b.gap >= 12), JSON.stringify(row));
  }
});

async function selectCollection(page, index) {
  if (index !== 0 && index !== 2) return;
  const name = index === 0 ? "Independent Projects" : "OMSCS Coursework";
  await page.getByRole("tab", { name }).click();
}

for (const motion of ["reduce", "no-preference"]) {
  test(`fixed-pointer project paging cycles all nine cards (${motion})`, async (t) => {
    const page = await opticalPage(t, motion);
    await page.goto(server.resolvedUrls.local[0] + "#projects");
    const next = page.getByRole("button", { name: "Next project" });
    await next.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const controls = page.locator(
      ".intro, .project-tabs, .intro .jelly, .paging, .paging button, .tagline, .front-hook, .deck, footer",
    );
    const boxes = () =>
      controls.evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON()),
      );
    const heading = page.getByRole("heading", { level: 1 });
    for (const viewport of viewerViewports) {
      for (const time of ["Day", "Night"]) {
        await setSky(page, time, "clear");
        // The desktop Next position would hover Flip card after resizing to mobile.
        await page.mouse.move(0, 0);
        await page.setViewportSize(viewport);
        await next.scrollIntoViewIfNeeded();
        const { x, y, width, height } = await next.boundingBox();
        const initial = await boxes();
        assert.equal(initial.length, 11);
        const tabs = page
          .getByRole("tablist", { name: "Project collections" })
          .getByRole("tab");
        assert.deepEqual(await tabs.allTextContents(), [
          "Independent Projects",
          "OMSCS Coursework",
        ]);
        assert.ok(
          await tabs.evaluateAll((buttons) =>
            buttons.every(
              (el) => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth,
            ),
          ),
        );
        for (const [start, count] of [
          [0, 2],
          [2, 7],
        ]) {
          await selectCollection(page, start);
          for (let i = 0; i <= count; i++) {
            if (i) await page.mouse.click(x + width / 2, y + height / 2);
            const label = projectLabel(start + (i % count));
            assert.equal(
              await page.locator(".card-front > .card-plate").count(),
              Math.min(count, 5),
            );
            assert.equal(
              (await page.locator(".intro .label").textContent())
                .replace(/\s+/g, " ")
                .trim(),
              label,
            );
            assert.deepEqual(
              await boxes(),
              initial,
              label + " at " + viewport.width,
            );
            assert.equal(await heading.count(), 1);
            assert.ok(
              await heading.evaluate(
                (h) => h === document.querySelector("main h1"),
              ),
            );
            const name = await page
              .locator('.card-front[aria-pressed="true"]')
              .getAttribute("aria-label");
            assert.ok(
              await page
                .getByRole("heading", { level: 1, name, exact: true })
                .isVisible(),
            );
          }
        }
      }
    }
  });
}

test("About introduces Derek before the camera on phones and restores focus after the build notes", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#about");
  const trigger = page.getByRole("button", { name: "Under the Hood" });
  const dialog = page.getByRole("dialog", { name: "Under the Hood" });
  for (const viewport of [
    ...viewerViewports,
    { width: 320, height: 720 },
    { width: 760, height: 900 },
    { width: 761, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      await page.evaluate(() => document.fonts.ready);
      const summary = page.locator(".about-summary");
      assert.equal(await summary.isVisible(), viewport.width <= 760);
      if (viewport.width <= 760) {
        const rows = [
          ".story-intro",
          ".photo-browser",
          ".biography",
          ".story-actions",
          ".visitors-log",
        ];
        let bottom = -Infinity;
        for (const row of rows) {
          const box = await page.locator(row).boundingBox();
          assert.ok(box.y >= bottom, row + " out of order at " + viewport.width);
          bottom = box.y + box.height;
        }
        const lines = await summary.evaluate((el) =>
          Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)),
        );
        assert.ok(lines <= 2);
      }
      const scene = page.locator(".about .scene-content");
      assert.equal(await scene.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
      const box = await trigger.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
      await trigger.click();
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.ok(await trigger.evaluate((el) => el === document.activeElement));
    }
  }
});

test("Night About scrolls vertically without drifting sideways over Work", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#about");
  page.setDefaultTimeout(8000);
  await setSky(page, "Night", "clear");
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 761, height: 900 },
    { width: 1440, height: 900 },
    { width: 2858, height: 1800 },
  ]) {
    await page.setViewportSize(viewport);
    if (viewport.width === 390) {
      await page.getByRole("heading", { name: "Work", exact: true }).hover();
      const scroller = page.locator(".about .scene-content");
      const top = await scroller.evaluate((el) => el.scrollTop);
      await page.mouse.wheel(100, 160);
      await page.waitForFunction(
        (y) => document.querySelector(".about .scene-content").scrollTop > y,
        top,
      );
      assert.equal(await scroller.evaluate((el) => el.scrollLeft), 0);
    }
    for (const selector of [
      "html",
      ".about .scene-content",
      ".about .story",
      ".about .biography",
    ]) {
      const overflow = await page
        .locator(selector)
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(
        overflow <= 0,
        `${selector} overflows by ${overflow}px at ${viewport.width}`,
      );
    }
  }
});

test("all nine backs keep actions reachable and only products offer proof", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.locator("main h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of deskViewports) {
    await page.setViewportSize(viewport);
    for (let i = 0; i < 9; i++) {
      await selectCollection(page, i);
      assert.equal(
        (await page.locator(".intro .label").textContent())
          .replace(/\s+/g, " ")
          .trim(),
        projectLabel(i),
      );
      await page.locator(".intro .jelly").click();
      const back = page.getByRole("region", { name: / details$/ });
      await checkBack(back, i);
      await back.getByRole("button", { name: "Hardware Spec Sheet" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert.deepEqual(
        await dialog.getByRole("tab").allTextContents(),
        i < 2 ? ["90-Second Spec", "Inspect Proof"] : ["90-Second Spec"],
      );
      const panel = dialog.getByRole("tabpanel", { name: "90-Second Spec" });
      assert.deepEqual(await panel.locator("h3").allTextContents(), [
        "What it is",
        "Approach",
        "Trade-offs",
        "Verification",
      ]);
      const { overview, approach, tradeoffs, verified } = projectDeck[i].spec;
      assert.deepEqual(await panel.locator("section p").allTextContents(), [
        overview,
        approach,
        tradeoffs,
        verified,
      ]);
      assert.equal(
        await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
        0,
      );
      const summary = await panel.innerText();
      assert.ok(summary.trim().split(/\s+/).length < 150, summary);
      if (i < 2) {
        await dialog.getByRole("tab", { name: "Inspect Proof" }).click();
        assert.equal(await dialog.locator("section").count(), 3);
      } else {
        assert.equal(await panel.getByRole("link").count(), 1);
        assert.match(summary, /kept private per Georgia Tech OMSCS Honor Code/);
      }
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Next project" }).click();
    }
  }
});

const deskViewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

async function flipInPlace(page) {
  const anchors = page.locator(".intro, .deck, .paging, footer");
  const before = await anchors.evaluateAll((nodes) =>
    nodes.map((el) => el.getBoundingClientRect().toJSON()),
  );
  await page.keyboard.press("Enter");
  const back = page.locator("[data-back=true] .card-turn");
  const shifted = await anchors.evaluateAll(async (nodes, initial) => {
    const turn = document.querySelector("[data-back=true] .card-turn");
    do {
      await new Promise(requestAnimationFrame);
      for (const [i, el] of nodes.entries()) {
        const box = el.getBoundingClientRect();
        if (
          ["x", "y", "width", "height"].some(
            (key) => box[key] !== initial[i][key],
          )
        )
          return {
            element: el.className,
            before: initial[i],
            after: box.toJSON(),
          };
      }
    } while (
      turn.getAnimations().some((a) => a.playState === "running") ||
      document.querySelector(
        '.deck[data-gpu="ready"] canvas:is([data-moving],:not([data-side="back"]))',
      )
    );
    await Promise.all(
      turn.getAnimations({ subtree: true }).map((a) => a.finished),
    );
    return null;
  }, before);
  assert.equal(shifted, null, JSON.stringify(shifted));
  const flip = back.locator(".flip-back:focus-visible");
  const box = await flip.boundingBox({ timeout: 2000 });
  const halo = await flip.evaluate((el) => {
    const style = getComputedStyle(el);
    const outline =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const [, y, blur, spread] = style.boxShadow
      .match(/-?[\d.]+px/g)
      ?.map(parseFloat) ?? [0, 0, 0, 0];
    return Math.max(0, outline, y + blur + spread);
  });
  const title = await back.locator(".card-back .card-title").boundingBox();
  const gap = title.y - (box.y + box.height + halo);
  assert.ok(box.width >= 44 && box.height >= 44);
  assert.ok(gap >= 0, JSON.stringify({ gap, halo }));
  return flip;
}

async function checkBack(card, index) {
  const issues = await card.evaluate(async (back, product) => {
    const errors = [];
    const capture = back.querySelector("img");
    if (product !== !!capture) errors.push("wrong capture count");
    if (capture) {
      await capture.decode();
      if (
        !capture.src.endsWith(".webp") ||
        !capture.naturalWidth ||
        !capture.offsetHeight
      )
        errors.push("missing demo");
    }
    const frame = back.getBoundingClientRect();
    const elements = back.querySelectorAll(
      ".card-face,.card-print,.card-title,.serial,img,p,a,button",
    );
    for (const el of elements) {
      const box = el.getBoundingClientRect();
      if (
        el.scrollHeight > el.clientHeight ||
        el.scrollWidth > el.clientWidth ||
        box.left < frame.left ||
        box.right > frame.right ||
        box.top < frame.top ||
        box.bottom > frame.bottom
      )
        errors.push("clipped " + (el.className || el.tagName));
      if (!el.matches("a,button")) continue;
      if (
        box.width < 44 ||
        box.height < 44 ||
        !el.contains(
          document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          ),
        )
      )
        errors.push("unreachable " + el.textContent);
    }
    const rows = [...back.querySelectorAll(".card-print > *")].map((el) =>
      el.getBoundingClientRect(),
    );
    for (const [i, box] of rows.entries()) {
      for (const other of rows.slice(i + 1)) {
        if (Math.max(other.top - box.bottom, other.left - box.right) < 7)
          errors.push("crowded rows " + i);
      }
    }
    return errors;
  }, index < 2);
  assert.deepEqual(
    issues,
    [],
    "Back " + (index + 1) + ": " + issues.join(", "),
  );
}

async function nightCorners(face) {
  const shot = await face.screenshot({
    // Keep the mobile navigation shadow off the color reference.
    style: `.nav {visibility:hidden}
    .trading-card[data-offset="0"]::before {content:"";position:absolute;inset:-4px;background:#151634}
    .trading-card[data-offset="0"] :is(.card-front,.card-back) {box-shadow:none;outline:none}`,
  });
  const { data, info } = await sharp(shot)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (const y of [2, info.height - 3])
    for (const x of [2, info.width - 3]) {
      const start = (y * info.width + x) * 3;
      assert.deepEqual([...data.subarray(start, start + 3)], [21, 22, 52]);
    }
}

test("active foil renders on low-power WebGPU, follows tilt and recovers after device loss", async (t) => {
  const page = await opticalPage(t, "no-preference");
  await page.addInitScript(() => {
    const adapter = GPU.prototype.requestAdapter;
    GPU.prototype.requestAdapter = function (options) {
      window.preference = options?.powerPreference;
      return adapter.call(this, options);
    };
    const device = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (options) {
      window.foilDevice = await device.call(this, options);
      return window.foilDevice;
    };
  });
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  const canvas = page.locator(
    '.deck[data-gpu="ready"] .card-gpu[data-backend="webgpu"]',
  );
  await canvas.waitFor({ timeout: 8000 });
  assert.equal(await page.evaluate(() => window.preference), "low-power");
  assert.equal(await canvas.getAttribute("data-card"), "RewindRumble");
  const sample = () =>
    canvas.evaluate(async (el) => {
      // Read the drawing buffer before presentation, independent of CSS transforms.
      await new Promise(requestAnimationFrame);
      const copy = document.createElement("canvas");
      copy.width = 48;
      copy.height = 72;
      const ctx = copy.getContext("2d");
      ctx.drawImage(el, 0, 0, 48, 72);
      return [...ctx.getImageData(0, 0, 48, 72).data];
    });
  const anchors = page.locator(".intro,.deck,.paging,footer");
  const boxes = () =>
    anchors.evaluateAll((nodes) =>
      nodes.map((el) => el.getBoundingClientRect().toJSON()),
    );
  async function checkTilt(side) {
    assert.equal(await canvas.getAttribute("data-side"), side);
    assert.equal(await page.locator(".card-gpu").count(), 1);
    const box = await page.locator(".deck").boundingBox();
    const initial = await boxes();
    await canvas.evaluate((el) => {
      window.resizes = 0;
      window.resizeWatch = new MutationObserver(
        (records) => (window.resizes += records.length),
      );
      window.resizeWatch.observe(el, { attributeFilter: ["width", "height"] });
    });
    const before = await sample();
    assert.equal(before[(36 * 48 + 24) * 4 + 3], 255);
    for (const pixel of [0, 47, 48 * 71, 48 * 72 - 1])
      assert.equal(before[pixel * 4 + 3], 0);
    await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.18);
    await page.waitForTimeout(450);
    const after = await sample();
    const delta =
      before.reduce((sum, v, i) => sum + Math.abs(v - after[i]), 0) /
      before.length;
    assert.ok(delta > 4, "mean canvas channel change " + delta);
    assert.deepEqual(await boxes(), initial);
    assert.equal(
      await page.evaluate(() => {
        window.resizeWatch.disconnect();
        return window.resizes;
      }),
      0,
    );
    t.diagnostic(side + " mean channel change " + delta.toFixed(2));
  }
  const original = await canvas.elementHandle();
  await checkTilt("front");
  await page.getByRole("button", { name: "Flip card" }).click();
  await page
    .locator('.deck[data-gpu="ready"] canvas[data-side="back"]')
    .waitFor();
  await page
    .locator("[data-back=true] .card-turn")
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await checkTilt("back");
  assert.ok(
    await original.evaluate((el) => el === document.querySelector(".card-gpu")),
  );
  const box = await page.locator(".deck").boundingBox();
  for (const edge of [0.01, 0.99]) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * edge);
    await page.waitForTimeout(450);
    const pixels = await sample();
    // A scissoring front exposes a band of pearl paper inside the dark back.
    for (let y = 12; y < 60; y++) {
      let white = 0;
      for (let x = 19; x < 29; x++) {
        const i = (y * 48 + x) * 4;
        assert.equal(pixels[i + 3], 255);
        if (Math.min(...pixels.slice(i, i + 3)) > 190) white++;
      }
      assert.ok(white < 7, "exposed front at row " + y);
    }
  }
  await page.evaluate(() => window.foilDevice.destroy());
  await page.waitForFunction((el) => !el.isConnected, original);
  await canvas.waitFor();
  assert.equal(await canvas.getAttribute("data-side"), "back");
  await checkBack(page.locator("[data-back=true] .card-back"), 0);
  await page.getByRole("button", { name: "Next project" }).click();
  await page
    .locator('canvas[data-card="UnderWraps"][data-side="front"]')
    .waitFor();
  await page.evaluate(() => window.foilDevice.destroy());
  await page
    .locator(
      '.deck[data-gpu="ready"] canvas[data-backend="webgl2"][data-card="UnderWraps"]',
    )
    .waitFor();
});

test("swipes, inspect orbit and sound follow the active stack and pause for the spec", async (t) => {
  const page = await opticalPage(t, "no-preference");
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => {
    window.bursts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.bursts++;
      return start.apply(this, args);
    };
    window.frames = 0;
    const submit = GPUQueue.prototype.submit;
    GPUQueue.prototype.submit = function (...args) {
      window.frames++;
      return submit.apply(this, args);
    };
  });
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  const surface = page.locator('.deck[data-gpu="ready"] canvas');
  await surface.waitFor();
  const front = page.locator('.card-front[aria-pressed="true"]');
  const { x, y, width, height } = await front.boundingBox();
  const center = () => page.mouse.move(x + width / 2, y + height / 2);
  for (const id of ["UnderWraps", "RewindRumble"]) {
    await center();
    await page.mouse.down();
    await page.mouse.move(x + width * 0.14, y + height * 0.4, { steps: 4 });
    await page.mouse.up();
    await page
      .locator('canvas[data-card="' + id + '"][data-side="front"]')
      .waitFor();
    assert.equal(await front.getAttribute("aria-hidden"), "false");
  }
  assert.equal(await page.evaluate(() => window.bursts), 0);
  await page.getByRole("button", { name: "Sound", exact: true }).click();
  await center();
  await page.mouse.down();
  const inspect = page.locator(".inspect-key");
  await page.locator('.inspect-key[aria-pressed="true"]').waitFor();
  await page.mouse.move(x + width * 0.7, y + height * 0.25, { steps: 5 });
  await page.mouse.up();
  assert.equal(await inspect.getAttribute("aria-pressed"), "true");
  assert.ok((await page.evaluate(() => window.bursts)) > 0);
  await page.keyboard.press("Escape");
  assert.equal(await inspect.getAttribute("aria-pressed"), "false");
  await page.keyboard.press("i");
  assert.equal(await inspect.getAttribute("aria-pressed"), "true");
  await inspect.click();
  await page.locator(".paging .spec-key").click();
  await page.locator("dialog[open]").waitFor();
  const paused = await page.evaluate(() => window.frames);
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => window.frames), paused);
  await page.keyboard.press("Escape");
  await page.waitForFunction((count) => window.frames > count, paused);
});

function disable3d() {
  Object.defineProperty(navigator, "gpu", { value: undefined });
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
    if (kind === "webgl2" && this.classList.contains("card-gpu")) return null;
    return context.call(this, kind, ...options);
  };
}

async function openDeck(
  t,
  renderer,
  viewport = { width: 1440, height: 900 },
  init,
) {
  const page = await browser.newPage({
    viewport,
    hasTouch: true,
    reducedMotion: renderer === "reduced" ? "reduce" : "no-preference",
  });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  if (init) await page.addInitScript(init, renderer);
  if (renderer === "fallback") await page.addInitScript(disable3d);
  if (renderer === "webgl2")
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "gpu", { value: undefined }),
    );
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  const gpu = renderer === "webgpu" || renderer === "webgl2";
  await page
    .locator(
      gpu
        ? `.deck[data-gpu="ready"] canvas[data-backend="${renderer}"]`
        : `.deck[data-gpu="${renderer}"]`,
    )
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const packViewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

function readPack(deck) {
  const cards = [...deck.querySelectorAll(".trading-card:not([hidden])")];
  const front = deck.querySelector('[data-slot="0"] .card-front');
  const ring = getComputedStyle(front.querySelector(".card-rim"), "::before");
  const visible = (selector) =>
    front.querySelector(selector)?.checkVisibility({ opacityProperty: true });
  return {
    painted: deck.dataset.painted,
    finish: {
      shadow: getComputedStyle(front).boxShadow,
      serial: getComputedStyle(front.querySelector(".card-number small"))
        .textTransform,
      stamp: visible(".card-stamp"),
      crest: visible(".card-crest"),
      ring: ring.borderColor,
      bold: parseFloat(ring.borderWidth) >= Math.floor(front.offsetWidth * 0.01),
      ground: getComputedStyle(deck, "::after").opacity,
    },
    cards: cards.map((card) => {
      const rim = card.querySelector(".card-rim");
      const frame = card.querySelector(".card-frame");
      const style = getComputedStyle(rim);
      const matrix = new DOMMatrix(getComputedStyle(card).transform);
      return {
        rect: card.getBoundingClientRect().toJSON(),
        angle: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
        framed:
          frame?.checkVisibility({ opacityProperty: true }) &&
          getComputedStyle(frame).borderStyle === "solid" &&
          getComputedStyle(frame).outlineStyle === "solid",
        silver:
          deck.dataset.painted === "false"
            ? style.boxShadow.includes("rgb(200, 208, 224)") &&
              style.backgroundImage === "none"
            : style.backgroundImage.includes("rgb(188, 200, 220)") &&
              style.backgroundImage.includes("rgb(184, 220, 232)"),
        slab: getComputedStyle(rim, "::after").display,
      };
    }),
  };
}

function envelope(rects) {
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  assert.ok(right - left <= 1.2 * rects[0].width);
  return {
    left,
    right,
    top: Math.min(...rects.map((r) => r.top)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  };
}

function checkPack(pack, count) {
  assert.equal(pack.cards.length, count);
  assert.deepEqual(pack.finish, {
    shadow: "none",
    serial: "none",
    stamp: true,
    crest: true,
    ring: "rgb(22, 18, 36)",
    bold: true,
    ground: "1",
  });
  for (const card of pack.cards) {
    assert.ok(Math.abs(card.angle) <= 6);
    assert.ok(card.framed && card.silver, JSON.stringify(card));
    assert.equal(card.slab, "none");
  }
  return envelope(pack.cards.map(({ rect }) => rect));
}

for (const viewport of packViewports) {
  for (const renderer of ["fallback", "reduced"]) {
    test(`tight Projects pack at ${viewport.width}px (${renderer})`, async (t) => {
      const page = await openDeck(t, renderer, viewport);
      const deck = page.locator('.deck[data-painted="true"]');
      checkPack(await deck.evaluate(readPack), 2);
      await selectCollection(page, 2);
      assert.equal(await page.locator(".trading-card").count(), 7);
      checkPack(await deck.evaluate(readPack), 5);
      assert.equal(await deck.getAttribute("data-gpu"), renderer);
    });
  }
}

// Record the first front planes sent to WebGPU, before idle sway or a pointer
// can change the pose. The transparent HTML buttons do not move with the GPU.
function recordFronts() {
  const write = GPUQueue.prototype.writeBuffer;
  window.fronts = [];
  GPUQueue.prototype.writeBuffer = function (buffer, offset, data, ...args) {
    if (data instanceof Float32Array && data.length === 64)
      window.fronts[data[36]] ??= { mvp: data.slice(0, 16), depth: data[40] };
    return write.call(this, buffer, offset, data, ...args);
  };
}

function projectedFronts(canvas) {
  const box = canvas.getBoundingClientRect();
  return window.fronts.map(({ mvp, depth }) => {
    const matrix = new DOMMatrix(mvp);
    const xs = [],
      ys = [];
    for (const x of [-1.07, 1.07])
      for (const y of [-1.65, 1.65]) {
        const p = matrix.transformPoint({ x, y, z: 0.014 * depth });
        xs.push(box.left + (box.width * (1 + p.x / p.w)) / 2);
        ys.push(box.top + (box.height * (1 - p.y / p.w)) / 2);
      }
    return new DOMRect(
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    ).toJSON();
  });
}

test("Projects flight clears the intro without blocking controls", async (t) => {
  const page = await openDeck(t, "webgpu");
  const layers = await page.evaluate(() => {
    const z = (selector) =>
      getComputedStyle(document.querySelector(selector)).zIndex;
    return {
      hero: z(".projects .hero"),
      intro: z(".projects .hero .intro"),
      deck: z(".projects .hero .deck"),
      nav: z(".nav"),
      foot: z(".foot"),
    };
  });
  assert.deepEqual(layers, {
    hero: "1",
    intro: "1",
    deck: "2",
    nav: "2",
    foot: "2",
  });
  for (const control of [
    page.getByRole("tab", { name: "OMSCS Coursework" }),
    page.locator(".intro").getByRole("link", { name: "Work Index" }),
  ]) {
    assert.ok(
      await control.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(x + width / 2, y + height / 2),
        );
      }),
    );
  }
});

function observeTransitions() {
  const start = document.startViewTransition.bind(document);
  window.groups = [];
  document.startViewTransition = (...args) => {
    const transition = start(...args);
    transition.ready.then(() => {
      window.groups.push(
        document.getAnimations().map((a) => a.effect?.pseudoElement),
      );
    });
    return transition;
  };
}

function rootOverflow() {
  const root = document.documentElement;
  // Mobile Home stacks the collection below the intro and scrolls vertically.
  const home = document.querySelector("main.home");
  return [
    root.scrollWidth - root.clientWidth,
    root.scrollHeight - (home?.offsetHeight ?? root.clientHeight),
  ];
}

for (const viewport of packViewports) {
  for (const light of ["sun", "night"]) {
    for (const entry of ["direct", "click", "cta"]) {
      test(`Projects handoff ${entry} at ${viewport.width}px (${light})`, async (t) => {
        const page = await browser.newPage({ viewport });
        page.setDefaultTimeout(10000);
        t.after(() => page.close());
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(msg.text());
        });
        await page.route("https://api.open-meteo.com/**", (route) =>
          route.fulfill({
            json: {
              current: {
                temperature_2m: 65,
                weather_code: 0,
                cloud_cover: 0,
                wind_speed_10m: 3,
                is_day: Number(light === "sun"),
                time: "2026-06-01T12:00",
              },
            },
          }),
        );
        await page.addInitScript(recordFronts);
        await page.addInitScript(observeTransitions);
        // Observe the insertion itself. A warmed stage can finish before a
        // Playwright round trip, particularly during a view transition.
        await page.addInitScript(`{
          window.navLongTasks = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (window.navStart && entry.startTime >= window.navStart)
                window.navLongTasks.push(entry.duration);
            }
          }).observe({ type: "longtask" });
          const observer = new MutationObserver(() => {
            const deck = document.querySelector(".deck");
            if (!deck) return;
            observer.disconnect();
            window.initialPack = (${readPack})(deck);
            const front = deck.querySelector('[data-slot="0"] .card-front');
            function sample() {
              const stage = deck.querySelector(".deck-stage");
              const opacity = stage && Number(getComputedStyle(stage).opacity);
              if (opacity > 0 && opacity < 1 &&
                  stage.querySelector('canvas[data-card="RewindRumble"]') &&
                  front.checkVisibility({ opacityProperty: true })) {
                window.sawOverlap = true;
              }
              if (deck.dataset.gpu !== "ready") requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          });
          observer.observe(document, { childList: true, subtree: true });
        }`);
        await page.goto(
          server.resolvedUrls.local[0] +
            (entry === "direct" ? "#projects" : "#home"),
        );
        if (entry !== "direct") {
          await page.waitForFunction(() => {
            const [paint] = performance.getEntriesByName("first-contentful-paint");
            return paint && performance.now() >= paint.startTime + 560;
          });
          const projects =
            entry === "cta"
              ? page.getByRole("button", { name: "Open projects" })
              : page.locator('nav a[href="#projects"]');
          await Promise.all([
            page.waitForResponse(/\/assets\/Deck3dStage-[\w-]+\.js$/),
            projects.hover(),
          ]);
          // Click at the hovered point. Locator retries can scroll the animated
          // CTA to the bottom of Home, opting into the scrolled deck layout.
          assert.equal(await page.evaluate(() => scrollY), 0);
          await page.evaluate(() => {
            window.navStart = performance.now();
            window.navLongTasks = [];
          });
          await page.mouse.down();
          await page.mouse.up();
        }
        const canvas = page.locator(
          `main[data-light="${light}"] .deck[data-gpu="ready"] canvas[data-backend="webgpu"]`,
        );
        await canvas.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const css = await page.evaluate(() => window.initialPack);
        assert.equal(css.painted, String(entry !== "direct"));
        const pack = checkPack(css, 2);
        const { finish } = await page.locator(".deck").evaluate(readPack);
        assert.deepEqual(finish, {
          ...css.finish,
          stamp: false,
          crest: false,
          ground: "0",
        });
        assert.equal(await page.evaluate(() => window.sawOverlap), true);
        if (entry !== "direct") {
          const maxTask = await page.evaluate(() =>
            Math.max(0, ...window.navLongTasks),
          );
          t.diagnostic("Longest Projects task (50ms or more): " + maxTask + "ms");
          assert.ok(maxTask < 150, "Projects route long task " + maxTask + "ms");
        }
        const gpu = await canvas.evaluate(projectedFronts);
        assert.equal(gpu.length, 2);
        const delta = (a, b) =>
          Math.max(
            ...["left", "right", "top", "bottom", "width", "height"]
              .filter((k) => k in a)
              .map((k) => Math.abs(a[k] - b[k])),
          );
        const topDelta = delta(css.cards[0].rect, gpu[0]);
        const packDelta = delta(pack, envelope(gpu));
        t.diagnostic(JSON.stringify({ topDelta, packDelta }));
        assert.ok(topDelta <= 3 && packDelta <= 3);
        await page.evaluate(() => document.activeViewTransition?.finished);
        assert.deepEqual(await page.evaluate(rootOverflow), [0, 0]);
        if (entry !== "direct") {
          await page.locator('nav a[href="#home"]').click();
          await page.locator(".home .project-fan").waitFor();
          await page.evaluate(() => document.activeViewTransition?.finished);
          assert.deepEqual(await page.evaluate(rootOverflow), [0, 0]);
          const groups = await page.evaluate(() => window.groups);
          assert.equal(groups.length, 2);
          for (const names of groups) {
            assert.ok(names.includes("::view-transition-group(foreground)"));
            assert.ok(!names.includes("::view-transition-group(cards)"));
          }
        }
        assert.deepEqual(errors, []);
      });
    }
  }
}

// Read the first card's actual draw uniforms independently of the DOM transform.
function recordSlab(renderer) {
  if (renderer === "webgpu") {
    const write = GPUQueue.prototype.writeBuffer;
    GPUQueue.prototype.writeBuffer = function (buffer, offset, data, ...args) {
      if (data instanceof Float32Array && data.length === 64 && data[36] === 0)
        window.slab = {
          mvp: data.slice(0, 16),
          depth: data[40],
          ornate: data[47],
        };
      return write.call(this, buffer, offset, data, ...args);
    };
  } else {
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      if (this.canvas.classList.contains("card-gpu")) {
        const program = this.getParameter(this.CURRENT_PROGRAM);
        const read = (name) => {
          const location = this.getUniformLocation(program, name);
          return location && this.getUniform(program, location);
        };
        if (read("uCardId") === 0)
          window.slab = {
            mvp: read("uMvp"),
            depth: read("uThickness"),
            ornate: read("uOrnateAmt"),
          };
      }
      return draw.apply(this, args);
    };
  }
}

async function sampleSlab(page, pixels = false) {
  return page.locator(".card-gpu").evaluate(async (canvas, pixels) => {
    await new Promise(requestAnimationFrame);
    const { mvp, depth, ornate } = window.slab;
    const matrix = new DOMMatrix(mvp);
    const rect = canvas.getBoundingClientRect();
    function project(u, v) {
      const { x, y, w } = matrix.transformPoint({
        x: (0.5 - u) * 2.14,
        y: (0.5 - v) * 3.3,
        z: -0.014 * depth,
      });
      return [(1 + x / w) / 2, (1 - y / w) / 2];
    }
    if (pixels) {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext("2d");
      ctx.drawImage(canvas, 0, 0);
      const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
      // Both horizontal strokes of the banner are gold in the same columns.
      // Isolated gold flecks also occur in the unprinted Voronoi foil.
      function goldAt(x, y) {
        const [u, v] = project(x / 600, y / 925);
        const i =
          (Math.floor(v * copy.height) * copy.width +
            Math.floor(u * copy.width)) * 4;
        return data[i] > 190 && data[i + 1] > 155 && data[i] - data[i + 2] > 30;
      }
      let gold = 0;
      for (let x = 160; x < 440; x++) {
        if (goldAt(x, 82) && goldAt(x, 122)) gold++;
      }
      return { ornate, gold };
    }
    const back = document.querySelector('[data-back="true"] .card-back');
    const marker = document.createElement("i");
    marker.style.cssText = "position:absolute;width:0;height:0";
    back.append(marker);
    const errors = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([u, v]) => {
      marker.style.left = u * 100 + "%";
      marker.style.top = v * 100 + "%";
      const point = marker.getBoundingClientRect();
      const [x, y] = project(u, v);
      return Math.hypot(
        point.x - rect.left - rect.width * x,
        point.y - rect.top - rect.height * y,
      );
    });
    marker.remove();
    return { transform: getComputedStyle(back).transform, errors };
  }, pixels);
}

for (const renderer of ["webgpu", "webgl2"]) {
  test(`${renderer} flipped controls follow all four slab corners on hover`, async (t) => {
    const page = await openDeck(t, renderer, undefined, recordSlab);
    await page.locator('.card-front[aria-pressed="true"]').tap();
    await page.locator('canvas[data-side="back"]').waitFor();
    const box = await page.locator(".deck").boundingBox();
    const rest = await sampleSlab(page);
    await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.18);
    await page.waitForTimeout(450);
    const tilt = await sampleSlab(page);
    for (const { transform, errors } of [rest, tilt]) {
      assert.ok(Math.max(...errors) <= 2, JSON.stringify(errors));
      assert.match(transform, /^matrix3d\(/);
    }
    assert.notEqual(tilt.transform, rest.transform);
    t.diagnostic(
      "max corner error " +
        Math.max(...rest.errors, ...tilt.errors).toFixed(3) +
        "px",
    );
  });

  test(`${renderer} flipped foil reveals the gold banner only in Inspect`, async (t) => {
    const page = await openDeck(t, renderer, undefined, recordSlab);
    await page.locator('.card-front[aria-pressed="true"]').tap();
    await page.locator('canvas[data-side="back"]').waitFor();
    await page.waitForTimeout(350);
    const rest = await sampleSlab(page, true);
    await page.locator(".inspect-key").press("Enter");
    await page.locator("canvas.card-gpu[data-moving]").waitFor();
    await page.waitForTimeout(350);
    const orbit = await sampleSlab(page, true);
    t.diagnostic(JSON.stringify({ rest, orbit }));
    assert.equal(rest.gold, 0);
    assert.ok(orbit.gold > 50);
    assert.equal(rest.ornate, 0);
    assert.equal(orbit.ornate, 1);
  });

  test(`${renderer} drag and inspect leave no stationary front shadow`, async (t) => {
    const page = await openDeck(t, renderer);
    const front = page.locator('.card-front[aria-pressed="true"]');
    const shadow = () =>
      front.evaluate((el) => getComputedStyle(el, "::before").opacity);
    const { x, y, width, height } = await front.boundingBox();
    const cx = x + width / 2;
    const cy = y + height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 175, cy);
    await page.locator(".deck canvas[data-moving]").waitFor();
    const drag = await shadow();
    await page.mouse.up();
    await page
      .locator('.deck canvas[data-card="UnderWraps"]:not([data-moving])')
      .waitFor();
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.locator('.inspect-key[aria-pressed="true"]').waitFor();
    await page.mouse.move(cx + 105, cy - 65, { steps: 5 });
    const orbit = await shadow();
    await page.mouse.up();
    assert.deepEqual({ drag, orbit }, { drag: "0", orbit: "0" });
  });

  test(`${renderer} vertical drag hides flipped controls until settled`, async (t) => {
    const page = await openDeck(t, renderer);
    await page.getByLabel("Next project").click();
    await page
      .locator('canvas[data-card="UnderWraps"]:not([data-moving])')
      .waitFor();
    await page.locator('.card-front[aria-pressed="true"]').tap();
    const back = page.locator('[data-back="true"] .card-back');
    const settled = () =>
      page.waitForFunction(() => {
        const el = document.querySelector('[data-back="true"] .card-back');
        return (
          document.querySelector(
            '.deck canvas[data-side="back"]:not([data-moving])',
          ) &&
          getComputedStyle(el).opacity === "1" &&
          getComputedStyle(el).pointerEvents === "auto"
        );
      });
    await settled();
    const { x, y, width, height } = await back
      .locator(".card-demo")
      .boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2, y + height / 2 + 175, { steps: 4 });
    const during = await back.evaluate(async (el) => {
      await new Promise(requestAnimationFrame);
      const { opacity, pointerEvents } = getComputedStyle(el);
      return {
        moving: !!document.querySelector(".deck canvas[data-moving]"),
        opacity,
        pointerEvents,
      };
    });
    await page.mouse.up();
    assert.deepEqual(during, {
      moving: true,
      opacity: "0",
      pointerEvents: "none",
    });
    await settled();
    const link = back.getByRole("link").first();
    const destination = await link.evaluate((a) => a.href);
    await page.context().route(destination, (r) => r.fulfill({ body: "OK" }));
    const [popup] = await Promise.all([page.waitForEvent("popup"), link.tap()]);
    assert.equal(popup.url(), destination);
    await popup.close();
    await back.locator(".spec-key").tap();
    await page.getByRole("dialog").waitFor();
  });
}

for (const renderer of ["webgpu", "webgl2", "fallback", "reduced"]) {
  test(`${renderer} touch swipes from Rewind Rumble at 390px follow deck order`, async (t) => {
    const page = await openDeck(t, renderer, { width: 390, height: 844 });
    const touch = await page.context().newCDPSession(page);
    const active = page.locator('.trading-card[data-offset="0"]');
    const { x, y, width, height } = await active.boundingBox();
    const start = { x: x + width / 2, y: y + height / 2 };
    async function swipe(dx) {
      assert.equal(await active.getAttribute("data-project"), "RewindRumble");
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [start],
      });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: start.x + dx, y: start.y }],
      });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page
        .locator('[data-project="RewindRumble"][data-offset="0"]')
        .waitFor({ state: "detached" });
      return active.getAttribute("data-project");
    }
    assert.equal(await swipe(-105), "UnderWraps");
    await page.getByLabel("Previous project").click();
    await page
      .locator('[data-project="RewindRumble"][data-offset="0"]')
      .waitFor();
    assert.equal(await swipe(105), "UnderWraps");
  });
}

for (const renderer of ["webgpu", "fallback"]) {
  test(
    "card back actions keep visible keyboard focus over " + renderer + " glass",
    async (t) => {
      const page = await opticalPage(t, "no-preference");
      if (renderer === "fallback") await page.addInitScript(disable3d);
      await page.goto(server.resolvedUrls.local[0] + "#projects");
      await page.locator("main h1").waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const viewport of deskViewports) {
        await page.setViewportSize(viewport);
        for (const time of ["Day", "Night"]) {
          await setSky(page, time, "clear");
          for (const index of [0, 2]) {
            await selectCollection(page, index);
            await page.mouse.move(0, 0);
            await page.locator('.card-front[aria-pressed="true"]').focus();
            const flip = await flipInPlace(page);
            if (renderer === "webgpu")
              await page
                .locator('.deck[data-gpu="ready"] canvas[data-side="back"]')
                .waitFor();
            const actions = page.locator(
              "[data-back=true] .card-print :is(a, .spec-key)",
            );
            assert.equal(await actions.count(), index === 0 ? 3 : 2);
            for (const action of [flip, ...(await actions.all())]) {
              if (action !== flip) await page.keyboard.press("Tab");
              assert.ok(
                await action.evaluate((el) => el.matches(":focus-visible")),
              );
              const { x, y, height } = await action.boundingBox();
              const offset = await action.evaluate((el) => {
                const style = getComputedStyle(el);
                return (
                  parseFloat(style.outlineOffset) +
                  parseFloat(style.outlineWidth) / 2
                );
              });
              // Compare the painted ring with the glass at the same five pixels.
              const clip = {
                x: Math.floor(x - offset),
                y: Math.floor(y + height / 2) - 2,
                width: 1,
                height: 5,
              };
              const sample = async (style) =>
                sharp(await page.screenshot({ clip, style }))
                  .removeAlpha()
                  .raw()
                  .toBuffer();
              const ring = await sample();
              const glass = await sample(
                ":focus-visible { outline-color: transparent !important }",
              );
              let min = Infinity;
              for (let i = 0; i < ring.length; i += 3) {
                const a = luminance(ring.subarray(i, i + 3)) + 0.05;
                const b = luminance(glass.subarray(i, i + 3)) + 0.05;
                min = Math.min(min, Math.max(a / b, b / a));
              }
              const result = `${viewport.width} ${time} ${(await action.getAttribute("aria-label")) || (await action.innerText())} ${min.toFixed(2)}:1`;
              t.diagnostic(result);
              assert.ok(min >= 6, result);
            }
          }
        }
      }
    },
  );
}
test("fallback tilt moves the reflection across the card back interior", async (t) => {
  const page = await opticalPage(t, "no-preference");
  await page.addInitScript(disable3d);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page
    .locator('.deck[data-gpu="fallback"] .card-front[aria-pressed="true"]')
    .focus();
  await page.evaluate(() => document.fonts.ready);
  await flipInPlace(page);
  const back = page.locator("[data-back=true] .card-back");
  await back.locator("img").evaluate((el) => el.decode());
  // Hold the angle steady so moving text and borders cannot fake a reflection.
  await page.addStyleTag({
    content: ".card-back { transform: rotateY(180deg) !important }",
  });
  const { x, y, width, height } = await back.boundingBox();
  const clip = {
    x: Math.round(x + width * 0.1),
    y: Math.round(y + height * 0.1),
    width: Math.round(width * 0.8),
    height: Math.round(height * 0.8),
  };
  const sample = async () =>
    sharp(await page.screenshot({ clip }))
      .removeAlpha()
      .raw()
      .toBuffer();
  const before = await sample();
  await page.mouse.move(x + width * 0.88, y + height * 0.18);
  await page.waitForFunction(
    () =>
      parseFloat(
        document.querySelector(".deck").style.getPropertyValue("--tilt-y"),
      ) > 6,
  );
  const after = await sample();
  const delta =
    before.reduce((sum, v, i) => sum + Math.abs(v - after[i]), 0) /
    before.length;
  t.diagnostic("fallback interior mean channel change " + delta.toFixed(2));
  assert.ok(delta > 4, "fallback interior mean channel change " + delta);
});

test("static plates survive unavailable WebGPU and reduced motion", async (t) => {
  const page = await opticalPage(t, "no-preference");
  await page.addInitScript(disable3d);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page
    .locator('.deck[data-gpu="fallback"] .card-plate')
    .first()
    .evaluate((el) => el.decode());
  const front = page.locator('.card-front[aria-pressed="true"]');
  await front.hover({ position: { x: 40, y: 60 } });
  await page.waitForFunction(() =>
    getComputedStyle(
      document.querySelector('.card-front[aria-pressed="true"]'),
    ).transform.startsWith("matrix3d"),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('.deck[data-gpu="reduced"]').waitFor();
  assert.equal(
    await front.evaluate((el) => getComputedStyle(el).transform),
    "none",
  );
  assert.equal(await page.locator(".card-gpu").count(), 0);
});

test("recessed fronts turn in place and focused flip-back clears every title", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.locator("main h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of viewerViewports) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      for (const reducedMotion of ["reduce", "no-preference"]) {
        await page.emulateMedia({ reducedMotion });
        for (let index = 0; index < 9; index++) {
          await selectCollection(page, index);
          const fronts = page.locator(".card-front");
          assert.equal(await fronts.count(), index < 2 ? 2 : 7);
          const front = fronts.nth(index < 2 ? index : index - 2);
          assert.equal(await front.locator("img.card-plate").count(), 1);
          assert.equal(await front.getAttribute("aria-pressed"), "true");
          const fit = await front.evaluate(async (el, card) => {
            const art = el.querySelector(".card-plate");
            await art.decode();
            const root = document.documentElement;
            const tags = [...el.querySelectorAll(".card-tags span")];
            const frontBox = el.getBoundingClientRect();
            const artBox = art.getBoundingClientRect();
            const badge = el.querySelector(".card-number");
            const badgeBox = badge.getBoundingClientRect();
            const lines = [...el.querySelectorAll(".card-lettering span")];
            const title = document.querySelector(".orbit-title");
            const strip = el
              .querySelector(".card-tags")
              .getBoundingClientRect();
            const rim = frontBox.width * 0.028;
            const inside = (box) =>
              box.left > frontBox.left + rim &&
              box.right < frontBox.right - rim &&
              box.top > frontBox.top + rim &&
              box.bottom < frontBox.bottom - rim;
            return (
              root.scrollWidth === root.clientWidth &&
              root.scrollHeight === root.clientHeight &&
              inside(artBox) &&
              Math.abs(artBox.width / frontBox.width - 524 / 600) < 0.005 &&
              Math.abs(artBox.height / frontBox.height - 556 / 925) < 0.005 &&
              badgeBox.bottom < artBox.top &&
              el.querySelector(".card-rank").textContent.includes(card.rank) &&
              el
                .querySelector(".card-effect")
                .textContent.includes(card.effectCopy) &&
              strip.top > artBox.bottom &&
              art.src.endsWith("/art/deck/" + card.id + ".webp") &&
              getComputedStyle(
                el.querySelector(".card-rim"),
              ).backgroundImage.includes("conic-gradient") &&
              badge.textContent === "No. " + card.slotNo &&
              inside(badgeBox) &&
              lines.length === card.artLines.length &&
              lines.every((line, i) => {
                const box = line.getBoundingClientRect();
                return (
                  line.textContent === card.artLines[i] &&
                  inside(box) &&
                  box.left > badgeBox.right &&
                  box.right <
                    el.querySelector(".card-rank").getBoundingClientRect()
                      .left &&
                  box.bottom < artBox.top
                );
              }) &&
              tags.length === 2 &&
              inside(strip) &&
              tags.every((tag, i) => {
                const box = tag.getBoundingClientRect();
                return (
                  tag.textContent === card.tags[i] &&
                  box.left >= strip.left &&
                  box.right <= strip.right &&
                  box.top >= strip.top &&
                  box.bottom <= strip.bottom
                );
              }) &&
              [...title.querySelectorAll("span")].every(
                (line) =>
                  line.offsetHeight <
                  1.5 * parseFloat(getComputedStyle(line).lineHeight),
              ) &&
              title.getBoundingClientRect().right <=
                document.documentElement.clientWidth
            );
          }, projectDeck[index]);
          assert.ok(
            fit,
            (await front.getAttribute("aria-label")) + " at " + viewport.width,
          );
          if (reducedMotion === "no-preference")
            await page
              .locator('.deck[data-gpu="ready"] canvas[data-side="front"]')
              .waitFor();
          if (time === "Night" && reducedMotion === "reduce")
            await nightCorners(front);
          // Moving focus up from the weather controls can scroll the phone.
          await front.focus();
          const flip = await flipInPlace(page);
          const back = page.locator("[data-back=true] .card-back");
          if (reducedMotion === "no-preference")
            await page
              .locator('.deck[data-gpu="ready"] canvas[data-side="back"]')
              .waitFor();
          if (reducedMotion === "reduce")
            assert.equal(
              await back.evaluate(
                (el) => getComputedStyle(el, "::after").display,
              ),
              "none",
            );
          await checkBack(back, index);
          if (time === "Night" && reducedMotion === "reduce")
            await nightCorners(back);
          await flip.press("ArrowRight");
          await page
            .locator(".deck")
            .evaluate((el) =>
              Promise.all(
                el.getAnimations({ subtree: true }).map((a) => a.finished),
              ),
            );
        }
      }
    }
  }
});

test("the spine follows native scroll, scrubs and hides on a short tab", async (t) => {
  const page = await opticalPage(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  // At phone width the Under Wraps spec scrolls and its proof fits.
  await page.getByRole("button", { name: "Next project" }).click();
  await page.locator(".paging .spec-key").click();
  await page.getByRole("dialog", { name: "Under Wraps" }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const thumb = page.locator(".spine-thumb");
  const panel = page.getByRole("dialog").getByRole("tabpanel");
  const fade = () => panel.evaluate((el) => getComputedStyle(el).maskImage);
  await thumb.waitFor();
  const start = await thumb.boundingBox({ timeout: 2000 });
  assert.notEqual(await fade(), "none");
  await panel.press("End");
  await page.locator("dialog [role=tabpanel]:not([data-more])").waitFor();
  assert.ok((await thumb.boundingBox()).y > start.y);
  assert.equal(await fade(), "none");
  const rail = await page.locator(".spine").boundingBox();
  await page.mouse.click(rail.x - 3, rail.y + 1);
  await page.locator("dialog [role=tabpanel][data-more]").waitFor();
  assert.equal(await panel.evaluate((el) => el.scrollTop), 0);
  await page.mouse.move(rail.x + 2, rail.y + 8);
  await page.mouse.down();
  await page.mouse.move(rail.x + 2, rail.y + rail.height);
  await page.mouse.up();
  assert.ok(await panel.evaluate((el) => el.scrollTop > 0));
  await page.getByRole("tab", { name: "Inspect Proof" }).click();
  await thumb.waitFor({ state: "hidden" });
  assert.equal(await fade(), "none");
  await page.setViewportSize({ width: 390, height: 480 });
  await thumb.waitFor();
  assert.notEqual(await fade(), "none");
});

const viewports = [{ width: 2858, height: 1600 }, ...deskViewports];

const viewerViewports = [...deskViewports, { width: 2858, height: 1800 }];

test("full resume loads in place and Escape returns to the same disk", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#resume");
  const trigger = page.getByRole("button", { name: "See full resume" });
  const dialog = page.getByRole("dialog", { name: "Full Resume" });
  for (const viewport of viewerViewports) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      await trigger.scrollIntoViewIfNeeded();
      const before = await trigger.boundingBox();
      const [response] = await Promise.all([
        page.waitForResponse("**/resume/derek-hertzell.pdf"),
        trigger.click(),
      ]);
      assert.equal(response.status(), 200);
      assert.match(response.headers()["content-type"], /application\/pdf/);
      await dialog.locator("iframe").waitFor();
      assert.deepEqual(await trigger.boundingBox(), before);
      assert.ok(
        await dialog.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const frame = el.querySelector("iframe").getBoundingClientRect();
          return (
            box.left >= 0 &&
            box.right <= innerWidth &&
            frame.left >= box.left &&
            frame.right <= box.right &&
            frame.bottom <= box.bottom &&
            [...el.querySelectorAll("a")].every((a) => a.offsetHeight >= 44) &&
            [
              document.documentElement,
              el,
              el.querySelector(".window-content"),
            ].every((node) => node.scrollWidth <= node.clientWidth)
          );
        }),
        time + " at " + viewport.width,
      );
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.ok(await trigger.evaluate((el) => el === document.activeElement));
      assert.deepEqual(await trigger.boundingBox(), before);
    }
  }
});

test("Say hello clears the y descender and balances the slider", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#contact");
  const title = page.getByRole("heading", { name: "Say hello" });
  const toggle = page.locator(".slide-toggle");
  for (const viewport of viewerViewports) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      const metrics = await title.evaluate(async (heading) => {
        await document.fonts.ready;
        const say = heading.querySelector("span");
        const font = getComputedStyle(say);
        const context = document.createElement("canvas").getContext("2d");
        context.font = font.fontSize + " " + font.fontFamily;
        const descent = context.measureText("y").actualBoundingBoxDescent;
        // An empty inline block sits directly on the text baseline.
        const marker = document.createElement("i");
        marker.style.display = "inline-block";
        say.append(marker);
        const baseline = marker.getBoundingClientRect().bottom;
        marker.remove();
        const box = heading.getBoundingClientRect();
        const phone = document.querySelector(".phone").getBoundingClientRect();
        return {
          clearance: say.getBoundingClientRect().bottom - baseline - descent,
          descent,
          fits:
            box.left >= 0 &&
            box.right <= innerWidth &&
            document.documentElement.scrollWidth <=
              document.documentElement.clientWidth,
          fontSize: parseFloat(font.fontSize),
          widthRatio: box.width / phone.width,
          gap: phone.left - box.right,
        };
      });
      assert.ok(
        metrics.descent > 0 && metrics.clearance >= 0,
        time + " " + viewport.width + "px clearance " + metrics.clearance,
      );
      assert.ok(metrics.fits);
      if (viewport.width > 700) {
        assert.ok(metrics.fontSize >= (viewport.width === 1440 ? 141 : 188));
        assert.ok(
          metrics.widthRatio >= 0.3 && metrics.gap > 0,
          JSON.stringify(metrics),
        );
      }
      const links = page.locator(".direct-links");
      const targets = links.locator("a, button");
      assert.equal(await targets.count(), 3);
      for (const target of await targets.all()) {
        const box = await target.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width);
      }
      const color = await links.evaluate((el) =>
        getComputedStyle(el).color.match(/\d+/g),
      );
      const background = await links.screenshot({
        style: ".direct-links > * { visibility: hidden }",
      });
      const pixels = await sharp(background).removeAlpha().raw().toBuffer();
      const fg = luminance(color) + 0.05;
      let minimum = Infinity;
      for (let i = 0; i < pixels.length; i += 3) {
        const bg = luminance(pixels.subarray(i, i + 3)) + 0.05;
        minimum = Math.min(minimum, Math.max(bg / fg, fg / bg));
      }
      t.diagnostic(
        time + " " + viewport.width + "px direct links " + minimum.toFixed(2),
      );
      assert.ok(minimum >= 5.5);
      const before = await title.boundingBox();
      const direct = await links.boundingBox();
      for (let i = 0; i < 2; i++) {
        await toggle.evaluate((el) => el.click());
        assert.deepEqual(await title.boundingBox(), before);
        assert.deepEqual(await links.boundingBox(), direct);
        const scene = page.locator(".contact .scene-content");
        assert.equal(await scene.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
      }
    }
  }
});

test("Under the Hood fits the viewport and its spine tracks the notes", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const dialog = page.getByRole("dialog", { name: "Under the Hood" });
  const panel = dialog.locator(".window-content");
  const thumb = dialog.locator(".spine-thumb");
  for (const viewport of deskViewports) {
    for (const time of ["Day", "Night"]) {
      await page.setViewportSize(viewport);
      await setSky(page, time, "clear");
      await page.locator(".cat-pcb").click();
      await dialog.waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await dialog.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return (
            box.left >= 0 &&
            box.right <= innerWidth &&
            [el, el.querySelector(".window-content")].every(
              (node) => node.scrollWidth <= node.clientWidth,
            )
          );
        }),
        time + " at " + viewport.width,
      );
      if (await panel.evaluate((el) => el.scrollHeight <= el.clientHeight)) {
        assert.ok(await thumb.isHidden());
        await page.setViewportSize({ ...viewport, height: 480 });
      }
      await thumb.waitFor({ timeout: 2000 });
      const start = await thumb.boundingBox();
      await panel.press("End");
      await dialog.locator(".window-content:not([data-more])").waitFor();
      const end = await thumb.boundingBox();
      const rail = await dialog.locator(".spine").boundingBox();
      assert.ok(end.y > start.y);
      assert.ok(Math.abs(end.y + end.height - rail.y - rail.height) < 1);
      await page.keyboard.press("Escape");
    }
  }
});

for (const viewport of viewports) {
  test("resume drive loads in place at " + viewport.width + "px", async (t) => {
    const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
    t.after(() => page.close());
    await page.route("https://api.open-meteo.com/**", (r) => r.abort());
    await page.goto(server.resolvedUrls.local[0] + "#resume");
    await page.locator(".drive-slot").waitFor();
    const motion = await page.evaluate(async () => {
      await document.querySelector(".resume-disk img").decode();
      await document.fonts.ready;
      const root = document.documentElement;
      const drive = document.querySelector(".disk-stack");
      const frames = new Set();
      let overflow = 0;
      function sample() {
        const fixed = [root.scrollHeight, root.clientWidth, window.scrollY];
        overflow = Math.max(overflow, root.scrollWidth - root.clientWidth);
        for (const el of document.querySelectorAll(
          ".drive-slot, .story h1, .resume-index button, .disk-location, .resume-actions > *, footer",
        )) {
          const { x, y, width, height } = el.getBoundingClientRect();
          fixed.push(x, y, width, height);
          overflow = Math.max(overflow, -x, x + width - root.clientWidth);
        }
        frames.add(JSON.stringify(fixed));
      }
      sample();
      const paths = [];
      for (const button of document.querySelectorAll(".resume-index button:not([aria-pressed=true])")) {
        const start = drive.querySelector(".resume-disk").getBoundingClientRect();
        button.click();
        await new Promise(requestAnimationFrame);
        const disk = drive.querySelector(".resume-disk");
        let travel = 0;
        do {
          await new Promise(requestAnimationFrame);
          sample();
          travel = Math.max(travel, start.y - disk.getBoundingClientRect().y);
        } while (drive.getAnimations({ subtree: true }).length);
        paths.push({ travel: travel / start.height, returned: start.y === disk.getBoundingClientRect().y });
      }
      return { paths, layouts: frames.size, overflow };
    });
    assert.equal(motion.paths.length, 2);
    for (const path of motion.paths) {
      assert.ok(path.travel > 0.85, "disk enters the slot");
      assert.ok(path.returned, "disk returns to the same position");
    }
    assert.equal(motion.layouts, 1);
    assert.equal(motion.overflow, 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".drive-slot").click();
    const instant = await page.locator(".disk-stack").evaluate((drive) => ({
      label: drive.querySelector(".disk-label b").textContent,
      animations: drive.getAnimations({ subtree: true }).length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    assert.deepEqual(instant, { label: "Experience", animations: 0, overflow: 0 });
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator(".resume-content section:visible").count(), 3);
  });

  test("desk framing stays in place at " + viewport.width + "px", async (t) => {
    const page = await browser.newPage({
      viewport,
      reducedMotion: "no-preference",
    });
    t.after(() => page.close());
    await page.route("https://api.open-meteo.com/**", (r) => r.abort());
    await page.goto(server.resolvedUrls.local[0] + "#home");
    await page.locator('[data-focus="home"]').waitFor();
    const result = await page.evaluate(async () => {
      // Start sampling after the home plates, type and initial layout have painted.
      await Promise.all([...document.images].map((image) => image.decode()));
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const root = document.documentElement;
      const plane = document.querySelector(".scene-plane");
      const nav = document.querySelector("nav");
      window.scrollTo(0, 80);
      const read = () => {
        const foot = document.querySelector("footer").getBoundingClientRect();
        return [
          root.scrollWidth,
          root.clientWidth,
          root.scrollHeight,
          scrollX,
          scrollY,
          foot.x,
          foot.y,
          foot.width,
          foot.height,
        ];
      };
      const initial = read();
      const transitions = [];
      for (const route of [
        "about",
        "resume",
        "projects",
        "home",
        "contact",
        "home",
      ]) {
        const transforms = new Set([getComputedStyle(plane).transform]);
        let settled = false;
        function finish(event) {
          if (event.target !== plane || event.propertyName !== "transform")
            return;
          settled = true;
          plane.removeEventListener("transitionend", finish);
        }
        plane.addEventListener("transitionend", finish);
        const start = performance.now();
        nav.querySelector(`a[href="#${route}"]`).click();
        do {
          await new Promise(requestAnimationFrame);
          const frame = read();
          if (frame.some((value, i) => value !== initial[i])) {
            throw new Error(`#${route} shifted: ${initial} -> ${frame}`);
          }
          if (performance.now() - start > 5000)
            throw new Error("Navigation stalled: " + route);
          transforms.add(getComputedStyle(plane).transform);
        } while (!settled);
        if (
          document.querySelector(".scene-stage").dataset.focus !== route ||
          transforms.size < 3
        ) {
          throw new Error(
            `Missing #${route} camera motion: ${[...transforms]}`,
          );
        }
        transitions.push(transforms.size);
      }
      const links = [...nav.querySelectorAll("a")];
      return {
        overflow: root.scrollWidth - root.clientWidth,
        routes: links.map((link) => link.hash),
        fits:
          nav.scrollWidth <= nav.clientWidth &&
          links.every(
            (link) =>
              link.offsetTop === links[0].offsetTop &&
              link.getBoundingClientRect().right <= root.clientWidth,
          ),
        transitions,
      };
    });
    assert.equal(result.overflow, 0);
    assert.deepEqual(result.routes, publicRoutes);
    assert.ok(result.fits, "All navigation links must fit on one line");
    t.diagnostic("Distinct camera frames: " + result.transitions.join(", "));
  });

  for (const [route, control] of [
    ["projects", ".intro .jelly"],
    ["contact", ".slide-toggle"],
  ]) {
    test(route + " stays in place at " + viewport.width + "px", async (t) => {
      const page = await browser.newPage({
        viewport,
        reducedMotion: "no-preference",
      });
      t.after(() => page.close());
      await page.route("https://api.open-meteo.com/**", (r) => r.abort());
      await page.goto(server.resolvedUrls.local[0] + "#" + route);
      if (route === "projects") {
        await page.getByRole("button", { name: "Next project" }).click();
        await page
          .locator('.deck[data-gpu="ready"] canvas[data-card="UnderWraps"]:not([data-moving])')
          .waitFor({ timeout: 8000 });
      }
      const button = page.locator(control);
      await button.waitFor();
      await page.evaluate(async () => {
        await Promise.all([...document.images].map((image) => image.decode()));
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        await Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        );
        window.scrollTo(0, 80);
      });
      // Sample during the turn too. A scrollbar can appear for just a few frames.
      const frames = await button.evaluate(async (trigger) => {
        const root = document.documentElement;
        const anchors = document.querySelectorAll(".intro, .direct-links, footer");
        const read = () => [
          root.scrollHeight,
          root.clientWidth,
          window.scrollY,
          ...Array.from(anchors).flatMap((el) => {
            const { x, y } = el.getBoundingClientRect();
            return [x, y];
          }),
        ];
        const samples = [read()];
        const canvas = document.querySelector(".deck .card-gpu");
        for (const side of ["back", "front"]) {
          let turning = false;
          const start = performance.now();
          trigger.click();
          do {
            await new Promise(requestAnimationFrame);
            samples.push(read());
            if (canvas?.dataset.side === "turning") turning = true;
            if (performance.now() - start > 5000)
              throw new Error("Transition did not settle on " + side);
          } while (
            (canvas && canvas.dataset.side !== side) ||
            document
              .getAnimations()
              .some(
                (a) => a instanceof CSSTransition && a.playState === "running",
              )
          );
          if (canvas && !turning)
            throw new Error("Missing intermediate turn to " + side);
        }
        return samples;
      });
      assert.ok(
        frames.length > 3,
        "Expected animated frames in both directions",
      );
      for (const frame of frames) assert.deepEqual(frame, frames[0]);
    });
  }
}

test("camera aperture stays in the LCD and cuts instantly with reduced motion", async (t) => {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0] + "#about");
  const lcd = page.locator(".camera-frame");
  await lcd.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const frame = await lcd.boundingBox();
  const next = page.getByRole("button", { name: "Next photo" });
  const reveal = await next.evaluate(async (button) => {
    button.click();
    await new Promise(requestAnimationFrame);
    const el = document.querySelector(".camera-frame");
    const animation = el
      .getAnimations({ subtree: true })
      .find((a) => a.effect.getKeyframes().some((frame) => frame.clipPath));
    return {
      overflow: getComputedStyle(el).overflow,
      shapes: animation?.effect.getKeyframes().map((key) => key.clipPath),
    };
  });
  assert.equal(reveal.overflow, "hidden");
  assert.match(reveal.shapes?.join(" ") ?? "", /circle\(35%.*circle\(75%/);
  assert.deepEqual(await lcd.boundingBox(), frame);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Previous photo" }).click();
  assert.equal(
    await lcd.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  assert.ok(
    await lcd.getByRole("img", { name: /Macro view of the traces/ }).isVisible(),
  );
});

test("signing the Visitors Log keeps the About desk and footer in place", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#about");
  const trigger = page.getByRole("button", { name: "Sign the log" });
  const dialog = page.getByRole("dialog", { name: "Sign the Visitors Log" });
  const layout = () =>
    page.evaluate(() => {
      const root = document.documentElement;
      if (root.scrollWidth !== root.clientWidth)
        throw new Error("About overflows");
      return [
        ".profile-stage",
        ".story",
        ".camera-frame",
        ".visitors-log",
        ".foot",
      ].map((selector) => {
        const el = document.querySelector(selector);
        const { left, right } = el.getBoundingClientRect();
        if (left < 0 || right > root.clientWidth)
          throw new Error(selector + " clipped");
        return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight];
      });
    });
  for (const viewport of [...viewerViewports, { width: 761, height: 900 }]) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      await page.evaluate(() => document.fonts.ready);
      const initial = await layout();
      await trigger.click();
      await dialog.getByLabel("Name").fill("Kit");
      await dialog.getByLabel("Note").fill("Hello, Fuji!");
      await dialog.getByText("Floppy", { exact: true }).click();
      assert.ok(await dialog.getByRole("radio", { name: "Floppy" }).isChecked());
      assert.ok(
        await dialog
          .locator(".window-content")
          .evaluate((el) => el.scrollWidth === el.clientWidth),
      );
      await dialog.getByRole("button", { name: "Save preview" }).click();
      await dialog.waitFor({ state: "detached" });
      await page.getByText("Pending approval", { exact: true }).waitFor();
      assert.ok(await trigger.evaluate((el) => el === document.activeElement));
      assert.deepEqual(await layout(), initial, time + " at " + viewport.width);
      await page.getByRole("button", { name: "Remove note from Kit" }).click();
    }
  }
});

test("shell reflections are masked and printing stays on tabs and bezels", async (t) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const layer = (selector, pseudo = "::before") =>
    page.locator(selector).evaluate((el, pseudo) => {
      const style = getComputedStyle(el, pseudo);
      return { mask: style.maskImage, ink: style.backgroundImage };
    }, pseudo);
  await page.locator(".weather-key").click();
  await page.getByRole("combobox", { name: "Weather" }).selectOption("clear");
  for (const time of ["Day", "Night"]) {
    await page.getByRole("combobox", { name: "Light" }).selectOption(time);
    for (const [selector, plate] of [
      [".device", "pocket-shell"],
      [".cat-pcb", "cat-pcb"],
    ]) {
      const { mask, ink } = await layer(selector);
      const src = await page
        .locator(selector + " > img")
        .evaluate((img) => img.currentSrc);
      assert.ok(src.includes("/art/" + plate) && mask.includes(src), selector);
      if (time === "Day") assert.match(ink, /linear-gradient/);
      else assert.match(ink, /58afff.*ff9867/i);
    }
  }
  await page.keyboard.press("Escape");
  await page.locator(".cat-pcb").click();
  assert.match(
    (await layer("dialog header", "::after")).ink,
    /radial-gradient/,
  );
  assert.match((await layer(".hood-callout")).ink, /radial-gradient/);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.locator(".paging .spec-key").click();
  await page.getByRole("tab", { name: "Inspect Proof" }).click();
  assert.match(
    (await layer('dialog [role="tab"][aria-selected="true"]')).ink,
    /radial-gradient/,
  );
  assert.equal(
    (await layer('dialog [role="tab"][aria-selected="false"]')).ink,
    "none",
  );
});

test("the hovered PCB clears Projects at the tablet breakpoint", async (t) => {
  const page = await browser.newPage({ viewport: { width: 701, height: 900 } });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const pcb = page.locator(".cat-pcb");
  await pcb.hover();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished),
    );
  });
  const projects = await page.locator('nav a[href="#projects"]').boundingBox();
  const board = await pcb.boundingBox();
  assert.ok(
    board.y > projects.y + projects.height,
    "PCB crosses into Projects",
  );
});

async function opticalPage(t, reducedMotion = "reduce") {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion,
  });
  t.after(() => page.close());
  await page.route("https://api.open-meteo.com/**", (r) => r.abort());
  return page;
}

async function setSky(page, time, sky) {
  await page.locator(".weather-key").click();
  await page.getByRole("combobox", { name: "Light" }).selectOption(time);
  await page.getByRole("combobox", { name: "Weather" }).selectOption(sky);
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await page.locator(".optical-light canvas[data-ready]").waitFor();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

for (const viewport of [...deskViewports, { width: 2858, height: 1800 }]) {
  test(
    "Pocket runner stays inside the LCD at " + viewport.width + "px",
    async (t) => {
      const page = await opticalPage(t);
      page.setDefaultTimeout(8000);
      await page.setViewportSize(viewport);
      const lcd = page.locator(".device .lcd");
      for (const time of ["Day", "Night"]) {
        const reduced = time === "Night";
        await page.emulateMedia({
          reducedMotion: reduced ? "reduce" : "no-preference",
        });
        await page.goto(server.resolvedUrls.local[0]);
        await setSky(page, time, reduced ? "rain" : "clear");
        await page.evaluate(async () => {
          await document.fonts.ready;
          scrollTo(0, 0);
        });
        assert.equal(await page.locator(".runner").count(), 0);
        const frames = await page.evaluateHandle(() => {
          const samples = new Set();
          function measure() {
            const root = document.documentElement;
            const pocket = innerWidth <= 700 ? ".collection" : ".device";
            const boxes = [".intro", pocket, "footer"].map((selector) =>
              document.querySelector(selector).getBoundingClientRect().toJSON(),
            );
            samples.add(
              JSON.stringify([root.scrollHeight, root.clientWidth, ...boxes]),
            );
            frame = requestAnimationFrame(measure);
          }
          let frame;
          measure();
          return () => {
            cancelAnimationFrame(frame);
            return [...samples];
          };
        });
        await lcd.getByRole("button", { name: "Play" }).click();
        await page.getByRole("button", { name: "Start" }).click();
        await lcd.locator(".runner").waitFor();
        assert.equal(await page.locator(".runner").count(), 1);
        assert.equal(await page.getByText(/live lcd/i).count(), 0);
        const hud = lcd.locator(".runner-hud");
        assert.match(await hud.innerText(), /SCORE\s*\d+\s*HI\s*\d+/);
        assert.match(await lcd.locator(".runner-track").innerText(), /1\.\dx/);
        const colors = await hud.evaluate((el) => {
          const style = getComputedStyle(el);
          return {
            font: style.fontFamily,
            fits: el.scrollWidth <= el.clientWidth,
            bg: style.backgroundColor.match(/\d+/g),
            ink: [el, ...el.querySelectorAll("b")].map((node) =>
              getComputedStyle(node).color.match(/\d+/g),
            ),
          };
        });
        assert.match(colors.font, /Press Start 2P/);
        assert.ok(colors.fits);
        for (const color of colors.ink)
          assert.ok(
            (luminance(color) + 0.05) / (luminance(colors.bg) + 0.05) >= 5.5,
          );
        if (reduced)
          assert.equal(
            await lcd.evaluate(
              (el) => el.getAnimations({ subtree: true }).length,
            ),
            0,
          );
        await page.waitForFunction(() => {
          const box = document.querySelector(".runner-box");
          return (
            parseFloat(getComputedStyle(box).left) <=
            box.parentElement.clientWidth * 0.37
          );
        });
        await page.keyboard.press("ArrowUp");
        await lcd.locator('[data-pose="jump"]').waitFor();
        await lcd.getByText("GAME OVER").waitFor();
        assert.match(
          await page.locator(".level").innerText(),
          /LV\. 04\s*HI 01\d\d/,
        );
        await lcd.getByRole("button", { name: "Retry on LCD" }).click();
        await page.locator(".key.next").click();
        await lcd.locator('[data-pose="duck"]').waitFor();
        await page.locator(".key.prev").click();
        await lcd.locator(".speech").waitFor();
        const samples = await frames.evaluate((finish) => finish());
        assert.equal(samples.length, 1, samples.join("\n"));
        t.diagnostic(
          time + " · 0 px shift through jump, level, impact, retry and exit",
        );
      }
    },
  );
}

test("rain and snow only change pixels in the projected glass", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  const pixels = async (time, sky) => {
    await setSky(page, time, sky);
    const png = await page.screenshot({
      style: ".scene-content,.nav,.foot {visibility:hidden}",
    });
    return sharp(png).removeAlpha().raw().toBuffer();
  };
  for (const time of ["Day", "Night"]) {
    const dry = await pixels(time, "clear");
    for (const sky of ["rain", "snow"]) {
      const wet = await pixels(time, sky);
      let changed = 0,
        outside = 0;
      for (let i = 0; i < wet.length; i += 3) {
        if (
          wet[i] === dry[i] &&
          wet[i + 1] === dry[i + 1] &&
          wet[i + 2] === dry[i + 2]
        )
          continue;
        const x = ((i / 3) % 1440) + 0.5,
          y = Math.floor(i / 3 / 1440) + 0.5;
        changed++;
        if (
          y >= 0.407 * x + 179 ||
          x + 0.88 * y >= 910 ||
          Math.abs(x - 102 + 0.074 * y) <= 20 ||
          Math.abs(x - 433 - 0.065 * y) <= 30 ||
          Math.abs(y - 0.437 * x - 122) <= 6
        )
          outside++;
      }
      t.diagnostic(
        time +
          " " +
          sky +
          ": " +
          changed +
          " changed, " +
          outside +
          " outside glass",
      );
      assert.ok(changed > 500);
      assert.equal(outside, 0);
    }
  }
});

test("optical grading leaves opaque embroidery unchanged in day and night rain", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#home");
  await page.locator("main h1").waitFor();
  await page.evaluate(() =>
    Promise.all([...document.images].map((image) => image.decode())),
  );
  const capture = async (style = "") =>
    sharp(await page.screenshot({ style }))
      .removeAlpha()
      .raw()
      .toBuffer();
  for (const time of ["Day", "Night"]) {
    await setSky(page, time, "rain");
    const filters = await page
      .locator(
        ".scene-content,.collection,.collection > *,.collection img,.charm",
      )
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).filter));
    for (const filter of filters)
      assert.doesNotMatch(
        filter,
        /saturate|hue-rotate|brightness|blur|contrast|sepia|grayscale|invert|opacity|url/,
      );
    // Hiding the desk for the opacity mask makes Chromium resample the
    // rotated charms. Take both scene captures after that repaint so the
    // mask and the comparison agree on which fur-edge pixels are opaque.
    const reference = (color) =>
      capture(`
      body { background: ${color} }
      main, main * { visibility:hidden !important }
      .charm img { visibility:visible !important }
    `);
    const black = await reference("black"),
      white = await reference("white");
    const actual = await capture();
    // Clear the WebGL pixels in place to keep the charm layers intact.
    await page.locator(".optical-light canvas").evaluate((canvas) => {
      const gl = canvas.getContext("webgl2");
      gl.clear(gl.COLOR_BUFFER_BIT);
    });
    const control = await capture();
    assert.notDeepEqual(actual.subarray(0, 3), control.subarray(0, 3));
    let opaque = 0,
      changed = 0;
    for (let i = 0; i < actual.length; i += 3) {
      if (
        black[i] !== white[i] ||
        black[i + 1] !== white[i + 1] ||
        black[i + 2] !== white[i + 2]
      )
        continue;
      opaque++;
      if (
        actual[i] !== control[i] ||
        actual[i + 1] !== control[i + 1] ||
        actual[i + 2] !== control[i + 2]
      )
        changed++;
    }
    t.diagnostic(
      time + ": " + changed + " of " + opaque + " opaque pixels changed",
    );
    assert.ok(opaque > 30000);
    assert.equal(changed, 0);
  }
});

async function assertFallback(page) {
  assert.equal(
    await page.locator(".optical-light canvas[data-ready]").count(),
    0,
  );
  assert.equal(await page.locator(".optical-light canvas").isVisible(), false);
  assert.match(
    await page
      .locator(".scene-plane")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /(?:night|satin)\.webp/,
  );
  assert.equal(
    await page
      .locator("main")
      .evaluate((el) => getComputedStyle(el, "::before").content),
    '""',
  );
}

test("desk falls back to the CSS plate without WebGL2", async (t) => {
  const page = await opticalPage(t);
  await page.addInitScript(() => {
    window.WebGL2RenderingContext = undefined;
  });
  await page.goto(server.resolvedUrls.local[0] + "#home");
  await page.locator(".optical-light canvas").waitFor({ state: "attached" });
  await assertFallback(page);
});

test("optical motion recovers after context loss, pauses when hidden or reduced and tracks the pointer without React commits", async (t) => {
  const page = await opticalPage(t, "no-preference");
  await page.addInitScript(() => {
    window.draws = window.commits = 0;
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawArrays;
    proto.drawArrays = function (...args) {
      window.draws++;
      return draw.apply(this, args);
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: () => window.commits++,
      onCommitFiberUnmount() {},
    };
  });
  await page.goto(server.resolvedUrls.local[0] + "#home");
  await page
    .getByRole("button", { name: /Berkeley weather .*Offline/ })
    .waitFor();
  await page.waitForFunction(() => window.draws > 2);
  const canvas = page.locator(".optical-light canvas");
  const loss = await canvas.evaluateHandle((c) =>
    c.getContext("webgl2").getExtension("WEBGL_lose_context"),
  );
  const recover = async () => {
    await loss.evaluate((ext) => ext.loseContext());
    await canvas.waitFor({ state: "hidden" });
    await assertFallback(page);
    const stopped = await page.evaluate(() => window.draws);
    await loss.evaluate((ext) => ext.restoreContext());
    await page
      .locator('.optical-light canvas[data-ready="true"]')
      .waitFor({ timeout: 5000 });
    return stopped;
  };
  const stopped = await recover();
  await page.waitForFunction((n) => window.draws > n + 2, stopped);
  const commits = await page.evaluate(() => window.commits);
  assert.ok(commits > 0);
  await page.mouse.move(200, 200, { steps: 12 });
  assert.deepEqual(
    await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const { style } = document.querySelector("main");
      return [
        window.commits,
        style.getPropertyValue("--pointer-x"),
        style.getPropertyValue("--pointer-y"),
      ];
    }),
    [commits, "", ""],
  );
  const visibility = (state) =>
    page.evaluate((state) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  const paused = async () => {
    const [before, after] = await page.evaluate(async () => {
      const frames = async () => {
        for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
      };
      await frames();
      const start = window.draws;
      await frames();
      return [start, window.draws];
    });
    assert.equal(after, before);
    return after;
  };
  await visibility("hidden");
  const hidden = await paused();
  await visibility("visible");
  await page.waitForFunction((n) => window.draws > n + 1, hidden);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setSky(page, "Night", "rain");
  // The taller Home intro now puts the filtered wordmark over the window.
  // Compare the same plate pixels without compositing the foreground glow.
  const windowPane = () =>
    page.screenshot({
      style: ".home .intro { visibility: hidden }",
      clip: { x: 0, y: 100, width: 400, height: 180 },
    });
  const beforeLoss = await windowPane();
  await recover();
  assert.ok(
    beforeLoss.equals(await windowPane()),
    "Restore the night rain plate",
  );
  await paused();
});

for (const motion of ["reduce", "no-preference"]) {
  test("narrow Contact targets and slider, motion " + motion, async (t) => {
    const page = await opticalPage(t, motion);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(server.resolvedUrls.local[0] + "#contact");
    const toggle = page.locator(".slide-toggle");
    const name = page.getByRole("textbox", { name: "Your name" });
    const note = page.getByRole("textbox", { name: "Draft a note" });
    const heart = page.getByRole("button", { name: "Insert heart" });
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      await page.locator(".phone").evaluate(async (phone) => {
        await document.fonts.ready;
        // The keyboard can finish reopening while the composer is still moving.
        await Promise.all(
          phone.getAnimations({ subtree: true }).map((a) => a.finished),
        );
        window.scrollTo(0, 0);
      });
      await name.click();
      await name.fill("Ad");
      await name.press("a");
      await note.click();
      await note.fill("Hi");
      await heart.click();
      assert.equal(await name.inputValue(), "Ada");
      assert.equal(await note.inputValue(), "Hi♥");

      const controls = [
        name,
        note,
        page.getByRole("button", { name: "Copy note" }),
        page.getByRole("link", { name: "Open email" }),
        page.getByRole("link", { name: "Open LinkedIn" }),
      ];
      const screen = await page
        .getByRole("group", { name: "New message" })
        .boundingBox();
      const boxes = await Promise.all(controls.map((el) => el.boundingBox()));
      for (const [i, box] of boxes.entries()) {
        assert.ok(
          box.width >= 44 &&
            box.height >= 44 &&
            box.x >= screen.x &&
            box.y >= screen.y &&
            box.x + box.width <= screen.x + screen.width &&
            box.y + box.height <= screen.y + screen.height,
          time + " " + controls[i] + " " + JSON.stringify(box),
        );
        for (const other of boxes.slice(i + 1)) {
          assert.ok(
            box.x + box.width + 2 <= other.x ||
              box.y + box.height + 2 <= other.y,
            time + " targets too close " + JSON.stringify([box, other]),
          );
        }
      }

      const open = await toggle.boundingBox();
      for (const label of ["Slide open", "Close keyboard"]) {
        await toggle.click();
        await page.getByRole("button", { name: label, exact: true }).waitFor();
        assert.deepEqual(await toggle.boundingBox(), open, time + " " + label);
      }
    }
  });
}

test("narrow Daylight navigation clears 5.5:1 over every camera position", async (t) => {
  for (const motion of ["reduce", "no-preference"]) {
    const page = await opticalPage(t, motion);
    await page.goto(server.resolvedUrls.local[0] + "#home");
    await setSky(page, "Day", "clear");
    await page.evaluate(() => document.fonts.ready);
    const nav = page.locator('[data-light="sun"] .nav nav');
    for (const [width, height] of navViewports) {
      if (width > 760) continue;
      await page.setViewportSize({ width, height });
      for (const hash of publicRoutes) {
        const label = `${motion} ${width}×${height} ${hash}`;
        await nav.locator(`a[href="${hash}"]`).click();
        await page.mouse.move(0, 0);
        await nav.locator(`a[href="${hash}"][aria-current="page"]`).waitFor();
        await page.evaluate(() => document.activeViewTransition?.finished);
        const links = await nav.locator("a").evaluateAll((anchors) =>
          anchors.map((a) => {
            const { left, right, top, bottom, height } =
              a.getBoundingClientRect();
            const style = getComputedStyle(a);
            return {
              hash: a.hash,
              left,
              right,
              bottom: Math.floor(bottom),
              y: Math.floor(top + height / 2),
              ink: style.color.match(/\d+/g),
              underline: style.textDecorationLine.includes("underline")
                ? style.textDecorationColor.match(/\d+/g)
                : null,
            };
          }),
        );
        assert.deepEqual(
          links.map((a) => a.hash),
          publicRoutes,
          label,
        );
        // Sample from the glyph center through the active underline.
        const { y, bottom } = links[0];
        const png = await page.screenshot({
          style:
            ".nav nav a { color: transparent !important; text-shadow: none; text-decoration: none !important; }",
          clip: { x: 0, y, width, height: bottom - y },
        });
        const pixels = await sharp(png).removeAlpha().raw().toBuffer();
        for (const link of links) {
          const { left, right, ink, underline } = link;
          assert.ok(link.y === y && left >= 0 && right <= width, label);
          assert.equal(Boolean(underline), link.hash === hash, label);
          let darkest = Infinity;
          for (let x = Math.ceil(left); x < Math.floor(right); x++) {
            for (let i = x * 3; i < pixels.length; i += width * 3) {
              darkest = Math.min(darkest, luminance(pixels.subarray(i, i + 3)));
            }
          }
          for (const rgb of underline ? [ink, underline] : [ink]) {
            const ratio = (darkest + 0.05) / (luminance(rgb) + 0.05);
            assert.ok(
              ratio >= 5.5,
              `${label} ${link.hash} ${ratio.toFixed(2)}:1`,
            );
          }
        }
      }
    }
  }
});

for (const viewport of viewerViewports) {
  test(`Fuji and Momo keep the LCD and desk steady at ${viewport.width}px`, async (t) => {
    const page = await opticalPage(t);
    page.setDefaultTimeout(8000);
    await page.setViewportSize(viewport);
    await page.goto(server.resolvedUrls.local[0] + "#home");
    await page.locator("main h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const lcd = page.locator(".device .lcd");
    for (const time of ["Day", "Night"]) {
      const reduced = time === "Night";
      await page.emulateMedia({
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      await setSky(page, time, "clear");
      for (const [cat, game] of [
        ["Fuji", "kneader"],
        ["Momo", "guard"],
      ]) {
        await page.locator(".charm." + cat).click();
        const frames = await page.evaluateHandle(() => {
          const samples = new Set();
          let frame;
          function measure() {
            const pocket = innerWidth <= 700
              ? [".collection"]
              : [".device", ".lcd", ".device .prev", ".device .feed", ".device .next"];
            const boxes = [".intro", ...pocket, "footer"].map((selector) => {
              const { x, y, width, height } = document
                .querySelector(selector)
                .getBoundingClientRect();
              return [x + scrollX, y + scrollY, width, height];
            });
            samples.add(JSON.stringify(boxes));
            frame = requestAnimationFrame(measure);
          }
          measure();
          return () => {
            cancelAnimationFrame(frame);
            return [...samples];
          };
        });
        await lcd.locator(".lcd-play").click();
        if (time === "Day") await page.getByRole("button", { name: "Start" }).click();
        assert.equal(await lcd.getAttribute("data-game"), game);
        assert.equal(
          await lcd.evaluate((el) => getComputedStyle(el).overflow),
          "hidden",
        );
        const backdrop = lcd.locator(
          game === "guard" ? ".code-rain" : ".kitchen",
        );
        assert.equal(
          await backdrop.evaluate(
            (el) => el.getAnimations({ subtree: true }).length > 0,
          ),
          !reduced,
        );
        if (reduced)
          assert.equal(
            await lcd.evaluate(
              (el) => el.getAnimations({ subtree: true }).length,
            ),
            0,
          );
        assert.ok(
          await lcd
            .locator(".runner-hud")
            .evaluate(
              (el) =>
                el.scrollWidth <= el.clientWidth &&
                el.scrollHeight <= el.clientHeight,
            ),
        );
        if (game === "kneader") {
          for (const key of ["prev", "next", "prev", "next", "feed"])
            await page.locator(".device .key." + key).click();
          assert.match(await lcd.innerText(), /0100/);
          await page.locator(".runner-exit").click();
        } else {
          const momo = lcd.locator(".terminal .pixel-cat");
          const score = lcd.locator(".runner-hud b").first();
          const position = async () => (await momo.boundingBox()).x;
          async function settledPosition(facing) {
            await lcd.locator(".patrol").evaluate((el) =>
              Promise.all(
                el.getAnimations()
                  .filter((a) => a.playState === "running")
                  .map((a) => a.finished),
              ),
            );
            assert.equal(
              await momo.evaluate((el) => Math.sign(el.getScreenCTM().a)),
              facing,
            );
            return position();
          }
          const before = await position();
          await page.waitForTimeout(350);
          assert.equal(await position(), before);
          await lcd.getByRole("button", { name: "Lane 1 on LCD" }).click();
          assert.equal(await score.textContent(), "0025");
          const lane1 = await settledPosition(1);
          assert.ok(lane1 < before - 10);
          await page.waitForTimeout(200);
          assert.equal(await position(), lane1);

          const check = lcd.locator('[data-kind="check"]');
          assert.equal(await check.count(), 0);
          await page.keyboard.press("ArrowRight");
          const lane3 = await settledPosition(-1);
          assert.ok(lane3 > before + 10);
          assert.equal(await lcd.locator(".game-over").count(), 0);
          await page.keyboard.press("ArrowDown");
          const lane2 = await settledPosition(1);
          assert.ok(Math.abs(lane2 - before) < 2);
          await page.waitForTimeout(150);
          assert.equal(await position(), lane2);

          await check.waitFor();
          await page.locator(".device .key.next").click();
          await lcd.getByText("GAME OVER").waitFor();
          await lcd.getByRole("button", { name: "Retry on LCD" }).click();
          assert.equal(await score.textContent(), "0000");
          await page.keyboard.press("Escape");
        }
        await lcd.locator(".lcd-play:focus").waitFor();
        const samples = await frames.evaluate((finish) => finish());
        assert.equal(samples.length, 1, samples.join("\n"));
        t.diagnostic(`${time} · ${game} · 0 px shift`);
      }
    }
  });
}

for (const viewport of deskViewports) {
  for (const motion of ["reduce", "no-preference"]) {
    test(`LCD keyboard focus at ${viewport.width}px, motion ${motion}`, async (t) => {
      const page = await opticalPage(t, motion);
      page.setDefaultTimeout(10000);
      await page.setViewportSize(viewport);
      await page.goto(server.resolvedUrls.local[0] + "#home");
      const button = (name) => page.getByRole("button", { name, exact: true });
      const press = (key) => page.keyboard.press(key);
      const score = page.locator(".runner-hud b").first();
      const over = page.locator(".game-over");
      async function retry() {
        await over.waitFor();
        await page.mouse.click(5, 400);
        assert.ok(await page.evaluate(() => document.activeElement === document.body));
        await press("Enter");
        assert.equal(await over.isVisible(), false);
        assert.ok(await score.isVisible());
      }
      async function exit() {
        await press("Escape");
        assert.ok(await page.locator(".lcd-play:focus").isVisible());
      }

      await button("Play").click();
      await button("Start").click();
      await page.keyboard.down("Space");
      assert.equal(await page.locator(".runner-cat").getAttribute("data-pose"), "jump");
      await page.keyboard.up("Space");
      await button("Duck").click();
      await retry();
      await exit();

      await button("Meet Momo").click();
      for (const key of ["Space", "Enter"]) {
        await button("Play").click();
        if (key === "Space") await button("Start").click();
        await button("Lane 1 on LCD").focus();
        await press(key);
        assert.equal(await score.textContent(), "0025");
        if (key === "Enter") {
          await page.locator('[data-kind="check"]').waitFor();
          await button("Lane 3").click();
          await retry();
        }
        await exit();
      }

      await button("Meet Fuji").click();
      await button("Play").click();
      await button("Start").click();
      await press("Space");
      assert.equal(await score.textContent(), "0005");
      assert.ok(await page.getByLabel("3 hearts").isVisible());
      await press("Enter");
      assert.equal(await score.textContent(), "0010");
      await press("ArrowLeft");
      assert.equal(await score.textContent(), "0015");
      const bake = button("Bake");
      for (let i = 0; i < 3; i++) await bake.click();
      await retry();
      for (const control of [button("Left Paw on LCD"), button("Left Paw")]) {
        await control.focus();
        for (const modifier of ["Control", "Alt", "Meta", "Shift"]) {
          await press(modifier + "+Space");
          await press(modifier + "+Enter");
          await control.click({ modifiers: [modifier] });
        }
        assert.equal(await score.textContent(), "0000");
        assert.ok(await page.getByLabel("3 hearts").isVisible());
      }
      await press("Space");
      assert.equal(await score.textContent(), "0005");
      assert.ok(await page.getByLabel("3 hearts").isVisible());
      await exit();

      await button("Play").click();
      for (let i = 0; i < 3; i++) await press("w");
      await over.waitFor();
      if (viewport.width === 390) await exit();
      const projects = page.locator('nav a[href="#projects"]:focus');
      for (let i = 0; i < 30 && !(await projects.count()); i++)
        await press("Shift+Tab");
      assert.ok(await projects.isVisible());
      await press("Enter");
      await page.waitForURL("**/#projects");
    });
  }
}

async function checkGameTargets(stage, count) {
  const targets = await stage
    .locator("button:visible:enabled")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height, right, bottom } =
          button.getBoundingClientRect();
        const center = document.elementFromPoint(x + width / 2, y + height / 2);
        return {
          x,
          y,
          width,
          height,
          right,
          bottom,
          name: button.ariaLabel || button.textContent,
          reachable: button.contains(center),
        };
      }),
    );
  assert.equal(targets.length, count);
  for (const [i, target] of targets.entries()) {
    const { x, y, width, height, right, bottom, reachable } = target;
    assert.ok(reachable && width >= 44 && height >= 44, JSON.stringify(target));
    assert.ok(
      x >= 0 && y >= 0 && right <= 390 && bottom <= 844,
      JSON.stringify(target),
    );
    for (const other of targets.slice(i + 1)) {
      assert.ok(
        x >= other.right + 2 ||
          other.x >= right + 2 ||
          y >= other.bottom + 2 ||
          other.y >= bottom + 2,
        JSON.stringify([target, other]),
      );
    }
  }
  assert.ok(
    await stage.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  );
}

for (const motion of ["reduce", "no-preference"]) {
  test(`Enlarged games restore the desk at 390px, motion ${motion}`, async (t) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: motion,
    });
    t.after(() => page.close());
    await page.route("https://api.open-meteo.com/**", (route) => route.abort());
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator("main h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const geometry = () =>
      page.evaluate(() => [
        scrollX,
        scrollY,
        document.documentElement.scrollHeight,
        ...[
          ".intro",
          ".collection",
          ".device",
          ".lcd",
          ".lcd-play",
          "footer",
        ].map((selector) =>
          document.querySelector(selector).getBoundingClientRect().toJSON(),
        ),
      ]);
    for (const cat of ["Gojo", "Fuji", "Momo"]) {
      await button("Meet " + cat).tap();
      await page.evaluate(() => scrollTo(0, 40));
      const before = await geometry();
      const lcd = page.locator(".device .lcd");
      const width = (await lcd.boundingBox()).width;
      await button("Play").tap();
      const stage = page.getByRole("dialog", { name: cat + " game" });
      assert.deepEqual(await stage.boundingBox(), {
        x: 0,
        y: 0,
        width: 390,
        height: 844,
      });
      assert.ok(
        await stage.evaluate((el) =>
          el.contains(document.elementFromPoint(30, 30)),
        ),
      );
      assert.ok(await page.locator(".game-guide button:focus").isVisible());
      await checkGameTargets(stage, 2);
      await button("Start").tap();
      const enlarged = (await lcd.boundingBox()).width;
      assert.ok(enlarged >= 195 && enlarged > width);
      await checkGameTargets(stage, cat === "Momo" ? 8 : 6);
      await button("How to play").tap();
      await checkGameTargets(stage, 2);
      await button("Resume").tap();
      assert.ok(await stage.locator(".runner-field:focus").isVisible());
      await button("Exit").tap();
      assert.ok(await page.locator(".lcd-play:focus").isVisible());
      assert.deepEqual(await geometry(), before);
    }
  });
}
