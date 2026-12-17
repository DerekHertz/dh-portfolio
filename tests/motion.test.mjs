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
    args: ["--enable-gpu", "--disable-software-rasterizer"],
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

test("Work Index exposes all ten projects and their evidence without JavaScript", async (t) => {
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
    assert.equal(articles.length, 10);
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
  if (index < 3) return `Independent 0${index + 1} / 03`;
  const course = index < 6 ? "CS 6200 · GIOS" : "CS 6210 · AOS";
  return `${course} 0${index - 2} / 07`;
}

async function selectCollection(page, index) {
  if (index !== 0 && index !== 3) return;
  const name = index === 0 ? "Independent Projects" : "OMSCS Coursework";
  await page.getByRole("tab", { name }).click();
}

for (const motion of ["reduce", "no-preference"]) {
  test(`fixed-pointer project paging cycles all ten cards (${motion})`, async (t) => {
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
          [0, 3],
          [3, 7],
        ]) {
          await selectCollection(page, start);
          for (let i = 0; i <= count; i++) {
            if (i) await page.mouse.click(x + width / 2, y + height / 2);
            const label = projectLabel(start + (i % count));
            assert.equal(
              await page.locator(".card-front > svg").count(),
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

test("all ten backs keep actions reachable and only products offer proof", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of deskViewports) {
    await page.setViewportSize(viewport);
    for (let i = 0; i < 10; i++) {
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
      assert.deepEqual(
        await dialog.getByRole("tab").allTextContents(),
        i < 3 ? ["90-Second Spec", "Inspect Proof"] : ["90-Second Spec"],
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
      if (i < 3) {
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
    } while (turn.getAnimations().some((a) => a.playState === "running"));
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
  }, index < 3);
  assert.deepEqual(
    issues,
    [],
    "Back " + (index + 1) + ": " + issues.join(", "),
  );
}

async function nightCorners(front) {
  const shot = await front.screenshot({
    style: `.trading-card[data-offset="0"] {background:#151634; border-radius:0}
    .trading-card[data-offset="0"] .card-front {box-shadow:none;outline:none}`,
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

test("full-bleed fronts turn in place and focused flip-back clears every title", async (t) => {
  const page = await opticalPage(t);
  await page.goto(server.resolvedUrls.local[0] + "#projects");
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of viewerViewports) {
    await page.setViewportSize(viewport);
    for (const time of ["Day", "Night"]) {
      await setSky(page, time, "clear");
      assert.ok(await page.locator("#card-prism polygon").count());
      for (const reducedMotion of ["reduce", "no-preference"]) {
        await page.emulateMedia({ reducedMotion });
        for (let index = 0; index < 10; index++) {
          await selectCollection(page, index);
          const fronts = page.locator(".card-front");
          assert.equal(await fronts.count(), index < 3 ? 3 : 7);
          const front = fronts.nth(index < 3 ? index : index - 3);
          assert.equal(await front.locator("img,image").count(), 0);
          assert.equal(await front.getAttribute("aria-pressed"), "true");
          const fit = await front.evaluate((el, index) => {
            const art = el.querySelector("svg");
            const root = document.documentElement;
            const tags = [...art.querySelectorAll(".card-tags text")];
            const frontBox = el.getBoundingClientRect();
            const artBox = art.getBoundingClientRect();
            const badge = art.querySelector(".card-number");
            const pill = badge.previousElementSibling.getBoundingClientRect();
            const mark = art.querySelector("g").getBoundingClientRect();
            const badgeBox = badge.getBoundingClientRect();
            const lines = [...art.querySelectorAll(".card-lettering text")];
            const title = document.querySelector(".orbit-title");
            return (
              root.scrollWidth === root.clientWidth &&
              root.scrollHeight === root.clientHeight &&
              Math.abs(artBox.width - frontBox.width) < 1 &&
              Math.abs(artBox.height - frontBox.height) < 1 &&
              art.querySelector('[fill="url(#card-prism)"]') &&
              art.querySelector(".card-scene path") &&
              badge.textContent ===
                (index < 3
                  ? "DH-00" + (index + 1)
                  : index < 6
                    ? "CS 6200"
                    : "CS 6210") &&
              badgeBox.left > pill.left &&
              badgeBox.right < pill.right &&
              badgeBox.top > pill.top &&
              badgeBox.bottom < pill.bottom &&
              lines.length > 0 &&
              lines.every((line) => {
                const box = line.getBoundingClientRect();
                const unit = artBox.width / 529;
                return (
                  !line.hasAttribute("textLength") &&
                  !line.hasAttribute("lengthAdjust") &&
                  getComputedStyle(line).fill === "rgb(255, 250, 242)" &&
                  box.left >= artBox.left + 52 * unit &&
                  box.right <= artBox.left + 477 * unit &&
                  (box.top > mark.bottom || box.left > mark.right) &&
                  (box.top > pill.bottom || box.right < pill.left)
                );
              }) &&
              tags.length === 2 &&
              tags.every(
                (tag) =>
                  tag.textContent &&
                  tag.getBoundingClientRect().bottom <= artBox.bottom,
              ) &&
              art.querySelector(".card-lettering").getBoundingClientRect()
                .bottom <
                art.querySelector(".card-orbit").getBoundingClientRect().top &&
              [...title.querySelectorAll("span")].every(
                (line) =>
                  line.offsetHeight <
                  1.5 * parseFloat(getComputedStyle(line).lineHeight),
              ) &&
              title.getBoundingClientRect().right <=
                document.documentElement.clientWidth
            );
          }, index);
          assert.ok(
            fit,
            (await front.getAttribute("aria-label")) + " at " + viewport.width,
          );
          if (
            time === "Night" &&
            viewport.width === 390 &&
            reducedMotion === "reduce"
          )
            await nightCorners(front);
          // Moving focus up from the weather controls can scroll the phone.
          await front.focus();
          const flip = await flipInPlace(page);
          await checkBack(page.locator("[data-back=true] .card-back"), index);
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
  // At phone width the After Class spec scrolls and its proof fits.
  await page.getByRole("button", { name: "Next project" }).click();
  await page.locator(".paging .spec-key").click();
  await page.getByRole("dialog", { name: "After Class" }).waitFor();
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
      if (route === "projects")
        await page.getByRole("button", { name: "Next project" }).click();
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
        for (let i = 0; i < 2; i++) {
          trigger.click();
          do {
            await new Promise(requestAnimationFrame);
            samples.push(read());
          } while (
            document
              .getAnimations()
              .some(
                (a) => a instanceof CSSTransition && a.playState === "running",
              )
          );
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
      assert.ok(mask.includes(plate + ".webp"), selector);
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
