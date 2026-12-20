# Maintaining DH-2001

This repo is the source of truth for Derek’s portfolio. Use pstack and poteto-mode when available. Check the working tree first, preserve unrelated work and read the [design guide](design/README.md). Before substantial visual changes, use Product Design’s `get-context` if the reference is unclear or outdated. Record Derek’s lasting design decisions here.

Keep Derek’s early-2000s collection personal. Use his stories, working hardware with small signs of wear, illustrated notes and a fan of project cards. Keep the cat-ear DH mark and chrome wordmark without a pixel heart. Set navigation and actions in wide Hubot Sans, prose in Mona Sans and handwriting in Kalam.

Match the camera and floppy to the pocket pet’s translucent cherry red. Keep the Together arrangement on every screen. The jade ring overlaps the camera above and Fuji overlaps the disk below. Preserve the embroidered charms. Momo is a clever grump with two brows, one raised. Gojo is the energetic baby. Fuji is a chatty worrier with no visible tail.

Build UI in `src/` and update the [catalog](src/system/System.tsx) with shared controls. Keep drafts local. For composer, selection or limit changes, follow [verify-draft](.agents/skills/verify-draft/SKILL.md). Use pstack’s `maintain-formal-verification-skill` when covered behavior changes.

Run the local server and open the browser yourself. Inspect changed routes on desktop and mobile, including reduced motion. Keep studies and captures outside the repo. Run `npm run verify` before handoff. After geometry changes, run `npm run test:motion` against the latest build.

Before deploying, run `npm run test:perf` against the latest build. After deployment, run `npm run test:prod -- --lighthouse` for read-only checks and live scores.

Preserve `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs` and `tests/sites-worker.test.mjs`. Before a Sites handoff, run `npm run build` and `npm run test:sites`.
