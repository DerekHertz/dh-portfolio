---
name: verify-dh-2001
description: Drive the DH-2001 Pocket portfolio in headless Chromium on the GPU. Use after changes to the desk, camera, résumé, projects, slider, lighting or catalog to prove a visitor journey and retain evidence.
---

# Verify DH-2001

Choose the affected [journeys](features/README.md). Work from the repo root with Node 22.23.5. Run `npm ci` in a fresh checkout. If Chromium is missing, run `npx playwright install chromium --only-shell`.

## Launch and Doctor

Run `npm run build` first. Run one browser at a time on the GPU. Never reuse another preview or switch to software rendering. No accounts, credentials or database setup needed.

Run this standalone check after rebuilding. If `Doctor passed` is missing, check the build, Chromium installation and hardware renderer.

```sh
node --input-type=module -e "import {drive} from './.agents/skills/verify-dh-2001/drive.mjs'; await drive('Doctor', async ({record}) => record('Home ready'))"
```

## Drive

Run both [About](features/about.md) journeys in sequence.

```sh
node .agents/skills/verify-dh-2001/about.mjs
node .agents/skills/verify-dh-2001/about.mjs --mobile
```

For other journeys, pass JavaScript on standard input to `node --input-type=module`. This example feeds Momo at phone width with reduced motion.

```js
import { drive } from "./.agents/skills/verify-dh-2001/drive.mjs";
await drive("Home", async ({ page, button, record }) => {
  await button("Meet Momo").click();
  await record("Select Momo");
  await button("Feed pet").click();
  await page.getByText("Momo +1 HP", { exact: true }).waitFor();
  await page.getByText("LV. 04", { exact: true }).waitFor();
  await record("Feed Momo → +1 HP and LV. 04");
}, { mobile: true, reduced: true });
```

## Evidence and cleanup

Use dummy data. Mock only Open-Meteo. Never submit messages. Watch requests before claiming drafts stayed local. Verify side effects separately.

Inspect the PNGs and accessibility snapshots in the printed evidence directory for clipping and focus. Confirm they remain outside Git after shutdown. Leave unrelated processes alone.

## Checks

- For geometry, build before `npm run test:motion`. For Contact edits follow [verify-draft](../verify-draft/SKILL.md).
- Run `node scripts/test-staleness.mjs --self-test` for fixtures or `node scripts/test-staleness.mjs` for this checkout.
- Run `npm run merge-gate` once on a clean committed PR head containing the latest `origin/main`. For substantial test growth, include `Prune-note:` in a commit or pass a saved PR body outside Git with `npm run merge-gate -- --pr-body <path>`.
- Use `/maintain-verification-skill` when routes, controls or outcomes change.
