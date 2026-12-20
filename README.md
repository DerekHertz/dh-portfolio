<a id="top"></a>

<h1 align="center">
  <a href="https://derekhertzell.dev"><img src="public/art/wordmark-chrome.webp" width="320" alt="DH-2001 chrome wordmark"/></a>
</h1>

<p align="center"><strong>DH-2001 · Derek Hertzell’s engineering portfolio</strong><br/>An early-2000s desk with a view of Berkeley.</p>

<p align="center">
  <a href="https://derekhertzell.dev"><img src="https://img.shields.io/badge/Desk-Open-df265e?style=flat-square&amp;labelColor=2e1a40" alt="Open the desk"/></a>
  <img src="https://img.shields.io/badge/React-19-79f2ff?style=flat-square&amp;labelColor=2e1a40" alt="React 19"/>
  <img src="https://img.shields.io/badge/Graphics-WebGL2-2e1a40?style=flat-square&amp;labelColor=df265e" alt="WebGL2 graphics"/>
</p>

<a href="https://derekhertzell.dev"><img src="docs/readme/hero-day.webp" width="100%" alt="Daylight on Derek’s desk, with a cherry-red pocket pet, three embroidered cats, a camera, a floppy disk and a handwritten note"/></a>

## 01 · What this is

I built my portfolio around the translucent cherry-red gadgets on one desk. Pick up the floppy disk to read my résumé, open the Sidekick to write me a note, or choose one of my cats to play a game. Momo, Gojo and Fuji hang from the pocket pet as embroidered charms.

The project deck holds 10 holographic acrylic cards with a cracked-diamond finish. The light across them changes with live Berkeley weather. When it rains here, a WebGL2 shader projects raindrops through the window onto the desk.

## 02 · Tour of the desk

| Route                                           | What to try                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Home](https://derekhertzell.dev/#home)         | Pick a charm, feed the pet or switch the desk to Night.                                                 |
| [Projects](https://derekhertzell.dev/#projects) | Flip a card for a closer look, then open its Hardware Spec Sheet.                                       |
| [About](https://derekhertzell.dev/#about)       | Browse the camera roll, read how I went from biotech to software and sign the Visitors Log.             |
| [Résumé](https://derekhertzell.dev/#resume)     | Load Experience, Education or Projects from the floppy. Open the one-page PDF to download it.           |
| [Contact](https://derekhertzell.dev/#contact)   | Type on the Sidekick’s QWERTY keyboard. Your draft stays local until you copy it or open your mail app. |

<table>
  <tr>
    <td width="50%">
      <a href="docs/readme/home-night.webp"><img src="docs/readme/home-night.webp" width="100%" alt="Blue window light and rain streaks across the desk at night"/></a><br/>
      <sub><strong>Home</strong> · A rainy night in Berkeley</sub>
    </td>
    <td width="50%">
      <a href="docs/readme/projects.webp"><img src="docs/readme/projects.webp" width="100%" alt="Rewind Rumble at the front of the acrylic card fan"/></a><br/>
      <sub><strong>Projects</strong> · Rewind Rumble, card DH-001</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="docs/readme/about.webp"><img src="docs/readme/about.webp" width="100%" alt="Engineering biography beside a digital camera and the open Visitors Log notebook"/></a><br/>
      <sub><strong>About</strong> · The camera roll and Visitors Log</sub>
    </td>
    <td width="50%">
      <a href="docs/readme/contact.webp"><img src="docs/readme/contact.webp" width="100%" alt="Cherry-red Sidekick slid open to reveal the LCD and QWERTY keyboard"/></a><br/>
      <sub><strong>Contact</strong> · Room for 240 characters</sub>
    </td>
  </tr>
</table>

## 03 · The crew & pocket mini-games

Choose a charm on Home, then press **Play** on the LCD. Each game keeps its own high score in your browser.

| Cat  | Game          | How to play                                                          |
| ---- | ------------- | -------------------------------------------------------------------- |
| Momo | Guard Main    | Swat the bugs. Let the checks pass.                                  |
| Gojo | Harbor Runner | Jump over boxes as the harbor speeds by.                             |
| Fuji | Dough Kneader | Alternate paws four times, then bake before the dough rises too far. |

Nine illustrated sticky notes rotate on the desk. Turn on sound to hear the hardware clicks made with Web Audio. The weather button lets you preview a different sky or return to live observations from Open-Meteo. Tap the cat-shaped circuit board ([`CatPcb`](src/scenes/CatPcb.tsx)) to open the **Under the Hood** drawer.

## 04 · Featured projects

| Project                                                          | Stack              | What I built                                                                                                               |
| ---------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| [Rewind Rumble](https://github.com/DerekHertz/RewindRumble#demo) | Rust + React       | A living-room game where friends use their phones as buzzers over local Wi-Fi and guess what happens next in a video clip. |
| [After Class](https://useafterclass.com)                         | Bun + SQLite       | An invite-only study tool for YouTube lectures. Explain an idea in your own words, then check the exact frame or caption.  |
| [Under Wraps](https://underwraps-family.vercel.app/demo)         | Next.js + Postgres | A shared wishlist where everyone except the recipient can see that a gift is taken.                                        |

The other seven cards cover my Georgia Tech OMSCS systems coursework. CS 6200 covers multithreaded file transfers, a proxy cache and a distributed file system. CS 6210 covers virtual CPU scheduling and memory management, synchronization barriers, an asynchronous gRPC store and MapReduce.

## 05 · Stack & architecture

| Layer        | Tech                                                        | Why                                                                                                                  |
| ------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Desk         | React 19, TypeScript, CSS View Transitions                  | Keep controls and text in HTML as the view moves between gadgets.                                                    |
| Light        | WebGL2, WebP, SVG                                           | Cast window light over the hardware and keep the card illustrations sharp.                                           |
| Hosting      | Vite 6, Cloudflare Workers Static Assets                    | Build the client and serve it alongside the Visitors Log API.                                                        |
| Visitors Log | Cloudflare D1, Turnstile                                    | Store signed notes and check submissions before writing to D1.                                                       |
| Verification | Vitest, Playwright, [draft checker](verification/draft.mjs) | Test interactions in components and Chromium. Exhaustively compare bounded keyboard edits with an independent model. |

```mermaid
flowchart TD
  Worker["Cloudflare Worker"] -->|Static assets| Desk["React + TypeScript"]
  Weather["Open-Meteo (Berkeley)"] --> Desk
  Desk --> Light["WebGL2 window light"]
  Desk -->|"/api/visitors"| Worker
  Worker -->|Verify submissions| Turnstile["Turnstile"]
  Worker -->|Read and write notes| DB["D1 (Visitors Log)"]
  Desk --> Draft["Sidekick draft (local)"]
  Model["Exhaustive draft verification"] -.->|Checks editor| Draft
```

## 06 · Map of the repo

| Directory                            | Contents                                                           |
| ------------------------------------ | ------------------------------------------------------------------ |
| [`src/`](src/)                       | Desk scenes, shared controls and [project content](src/content.ts) |
| [`worker/`](worker/)                 | Static asset routing and the Visitors Log API                      |
| [`migrations/`](migrations/)         | D1 schema                                                          |
| [`scripts/`](scripts/)               | Build, photo import, verification and public export tools          |
| [`verification/`](verification/)     | Draft editor model and exhaustive checks                           |
| [`tests/`](tests/)                   | Chromium journeys and Worker tests                                 |
| [`design/`](design/)                 | Pocket design guide and card artwork process                       |
| [`docs/`](docs/)                     | Scene engineering notes and gallery captures                       |
| [`.agents/skills/`](.agents/skills/) | Browser and draft verification guides                              |

## 07 · Run it locally

Use Node.js 22.23.5 and npm. Open the URL Vite prints.

```sh
npm ci
npm run dev
```

Vite alone runs the desk. Without the Worker, Visitors Log entries stay in your browser.

| Command                                             | What it does                                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run verify`                                    | Check draft edits and types, build the site, then run component and Worker tests.                                  |
| `npm run test:motion`                               | Run GPU Chromium checks against the latest build. See the [browser guide](.agents/skills/verify-dh-2001/SKILL.md). |
| `npm run test:sites`                                | Test the Worker and Sites package.                                                                                 |
| `npm run sync:photos`                               | Convert images in `photos-inbox/` to WebP, strip metadata and update the camera roll.                              |
| `npm run export:public -- --out ../public-snapshot` | Check the Git index for private data and export allowed files to an empty directory outside the repo.              |

### Production verification

Run `npx playwright install chromium` once on a machine with a hardware GPU. Set `DH_GPU_LOCK` to a shared lock file path when several checkouts share the GPU.

- Before deployment, run `npm run build` and `npm run test:perf`. The latter serves `dist/client` on loopback with gzip and public cache rules. Lighthouse 13.9.1 checks Home and Projects on desktop and mobile. Each needs at least 90 for performance, 100 for accessibility, best practices and SEO, CLS at or below 0.02 and no errors. Raw entry limits are 320 kB JS and 45 kB CSS. Override individual budgets with `--min-performance`, `--min-accessibility`, `--min-best-practices`, `--min-seo`, `--max-cls`, `--max-js-bytes` or `--max-css-bytes`.
- After deployment, run `npm run test:prod -- --lighthouse` to check live headers, read-only visitor journeys and edge scores. Omit `--lighthouse` for a smoke test. Use `--url <origin>` for a preview, `--skip-api` for a static build and `--expect-turnstile` to require the widget locally.

Both commands accept `--out <directory>` after `--` and otherwise print a temporary report directory. Each writes `summary.json`. Lighthouse runs also write `table.md` and a JSON report per profile.

### Cloudflare Workers and D1

1. Copy [`wrangler.example.jsonc`](wrangler.example.jsonc) to `wrangler.jsonc`. Choose a Worker name and a numeric namespace ID for `VISITORS_LIMITER`.
2. Run `npx wrangler d1 create visitors-log` in your Cloudflare account. Put the returned database ID in the `DB` binding.
3. Apply the [Visitors Log schema](migrations/0001_visitors_log.sql) to local D1, build the assets and start the Worker.

```sh
npx wrangler d1 execute visitors-log --local --file=migrations/0001_visitors_log.sql
npm run build
npx wrangler dev
```

For a public deployment, register your hostname with Turnstile. Set `VITE_TURNSTILE_SITE_KEY` before rebuilding the client and put `TURNSTILE_HOSTNAME` in the Worker’s `vars`. Store `TURNSTILE_SECRET_KEY` and `VISITORS_ADMIN_TOKEN` as [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Only the site key belongs in the client.

Apply the schema once to the new [remote D1 database](https://developers.cloudflare.com/d1/get-started/) by replacing `--local` with `--remote` in the command above. Run `npm run build`, then `npx wrangler deploy`.

## 08 · Credits & license

[Open-Meteo](https://open-meteo.com/) provides Berkeley weather under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The desk rounds readings and translates weather codes into light and precipitation. It never requests your location.

The [MIT License](LICENSE) applies only to code in `src/`, `scripts/`, `worker/`, `tests/` and `verification/`. Derek Hertzell reserves all rights to personal prose, biography, résumé PDF and data, brand marks and artwork under `public/`, including those works embedded in source files.

<p align="center">
  <strong>Connect</strong><br/>
  <a href="https://derekhertzell.dev">derekhertzell.dev</a> ·
  <a href="https://github.com/DerekHertz">GitHub</a> ·
  <a href="https://www.linkedin.com/in/derekhertzell/">LinkedIn</a> ·
  <a href="mailto:hello@derekhertzell.dev">Email</a>
</p>

<p align="center"><a href="#top">Back to the desk</a></p>
