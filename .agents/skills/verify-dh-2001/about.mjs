#!/usr/bin/env node
import assert from "node:assert/strict";
import { drive } from "./drive.mjs";

const mobile = process.argv.includes("--mobile");
await drive(
  "About",
  async ({ page, button, link, role, go, record }) => {
    const board = "Cat circuit board";
    const crew = "Momo, Gojo and Fuji";
    const frame = async (action, title) => {
      await role("region", "About").waitFor();
      const image = role(
        "img",
        title === board ? /cat circuit board/ : /plush portraits/,
      );
      await image.waitFor();
      const position = title === board ? "01/02" : "02/02";
      await page.getByText("BERKELEY, CA · F/2.8 · " + position).waitFor();
      const photos = image.locator("img");
      assert.equal(await photos.count(), title === board ? 1 : 3);
      await photos.evaluateAll((images) =>
        Promise.all(images.map((img) => img.decode())),
      );
      await image.evaluate((el) =>
        Promise.all(el.parentElement.getAnimations().map((a) => a.finished)),
      );
      await record(action + " → " + title);
    };
    await link("Camera · About Derek").click();
    await frame("Home camera", board);
    for (const [control, title] of [
      ["Next photo", crew],
      ["Camera right", board],
      ["Camera left", crew],
      ["Previous photo", board],
    ]) {
      await button(control).click();
      await frame(control, title);
    }
    const grid = button("Photo index");
    const strip = role("group", "Film strip");
    await grid.click();
    assert.equal(await strip.getByRole("button").count(), 2);
    assert.equal(await button(board).getAttribute("aria-pressed"), "true");
    await record("Photo index → board selected");
    await button(crew).click();
    await strip.waitFor({ state: "hidden" });
    assert.ok(await grid.evaluate((el) => el === document.activeElement));
    await frame("Photo index", crew);
    const log = role("region", "Visitors Log");
    const sign = button("Sign the log");
    const note = "LCD test 😸";
    const requests = [];
    const observe = (request) => {
      if (
        request.resourceType() === "fetch" ||
        request.resourceType() === "xhr" ||
        request.method() !== "GET"
      )
        requests.push(request.method());
    };
    page.on("request", observe);
    await sign.click();
    await role("dialog", "Sign the Visitors Log").waitFor();
    await button("Save preview").click();
    await role("alert").waitFor();
    const name = role("textbox", "Name");
    assert.ok(await name.evaluate((el) => el === document.activeElement));
    await name.fill("Test visitor");
    await role("textbox", "From").fill("Test desk");
    await role("textbox", "Note").fill(note);
    await role("radio", "Paw").press("ArrowRight");
    assert.ok(await role("radio", "Star").isChecked());
    await page.getByText(`${140 - note.length} remaining`).waitFor();
    await record("Sign the log → Star and remaining characters");
    await button("Save preview").click();
    const pending = log.getByRole("article").filter({ hasText: note });
    await pending.getByText("Pending approval").waitFor();
    assert.ok(await sign.evaluate((el) => el === document.activeElement));
    await record("Local preview → Pending approval");
    page.off("request", observe);
    await page.reload();
    await pending.getByText("Pending approval").waitFor();
    assert.match(await pending.innerText(), /Test visitor · Test desk/);
    await button("Remove note from Test visitor").click();
    await page.reload();
    await sign.waitFor();
    assert.equal(await pending.count(), 0);
    assert.equal(await log.getByRole("article").count(), 0);
    await log
      .getByText("First page is open. Leave a note on Derek’s desk.", {
        exact: true,
      })
      .waitFor();
    await log.getByText("Nº 00", { exact: true }).waitFor();
    assert.deepEqual(requests, []);
    await log.scrollIntoViewIfNeeded();
    await record("Remove preview → empty notebook and Nº 00 after reload");
    await link("See my projects").click();
    await role("region", "Project cards").waitFor();
    await record("See my projects → Project cards");
    await link("About").click();
    await frame("Main navigation", board);
    await go("system");
    await link("Camera · About Derek").click();
    await frame("Catalog camera", board);
    await go("system");
    await button("Digital camera").click();
    await role("region", "Objects")
      .getByRole("link", { name: "About" })
      .click();
    await frame("Catalog Objects link", board);
    for (const route of ["about", "desktop"]) {
      await go("home");
      await button("Feed pet").waitFor();
      await go(route);
      await frame("#" + route, board);
      assert.equal(new URL(page.url()).hash, "#" + route);
    }
  },
  { mobile, reduced: mobile },
);
