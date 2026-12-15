# DH-2001

[Derek Hertzell's interactive engineering portfolio](https://derekhertzell.dev) recreates an early-2000s desk with translucent cherry-red hardware.

## Desk routes

| Route                                                       | What you can do                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Home](https://derekhertzell.dev/) `/`                      | Choose a charm on the cherry-red pocket pet. Momo, Gojo, and Fuji each have a mini-game on the LCD. Nine illustrated sticky notes rotate as the desk lighting follows live Berkeley weather.                                      |
| [Projects](https://derekhertzell.dev/#projects) `#projects` | Browse ten holographic acrylic cards with a cracked-diamond finish, `DH-001` through `DH-010`. Open modal spec sheets for shipped software products and Georgia Tech OMSCS coursework. Flip the product cards to see screenshots. |
| [About](https://derekhertzell.dev/#about) `#about`          | Browse the digital camera roll, read Derek's engineering biography, and sign the Visitors Log notebook.                                                                                                                           |
| [Résumé](https://derekhertzell.dev/#resume) `#resume`       | Use the floppy disk to load Experience, Education, or Projects. Open the embedded viewer for the one-page PDF typeset in LaTeX.                                                                                                   |
| [Contact](https://derekhertzell.dev/#contact) `#contact`    | Slide open the Sidekick and type on its QWERTY keyboard. Drafts stay local. Email opens your mail app with the note addressed to [hello@derekhertzell.dev](mailto:hello@derekhertzell.dev).                                       |

## Architecture

React 19 and TypeScript render the desk. CSS View Transitions animate route changes. [`OpticalLight`](src/scenes/OpticalLight.tsx) uses WebGL2 to cast light and shadows across the desk as live Berkeley weather changes.

Weather data comes from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The desk uses rounded Berkeley observations and translates forecast codes into lighting and precipitation. It never requests your location.

Vite 6 builds the client for Cloudflare Workers Static Assets. The Sites build packages [`worker/index.js`](worker/index.js) and [`.openai/hosting.json`](.openai/hosting.json) alongside it. The Worker serves `index.html` for unmatched page requests.

## Local development

Use Node.js 22.23.5 and npm. Run these commands, then open the URL Vite prints.

```sh
npm ci
npm run dev
```

| Command                 | Purpose                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm run verify`        | Run `verify:formal`, check TypeScript, build with Vite, prepare the Sites package, then run Vitest and the Worker tests. |
| `npm run test:motion`   | Run the Playwright Chromium suite on the GPU against the latest build.                                                   |
| `npm run test:sites`    | Test the Worker and the Sites package.                                                                                   |
| `npm run sync:photos`   | Convert photos in `photos-inbox/` to WebP, strip metadata, and update the camera roll.                                   |
| `npm run export:public` | Check and export allowlisted files from the Git index for a public snapshot with fresh history.                          |

[`verification/draft.mjs`](verification/draft.mjs) exhaustively checks the draft editor's bounded state space, including selections, character limits, and Unicode edits.

See the [design guide](design/README.md) and [project card guide](design/making-project-cards.md) for artwork and layout. The [browser guide](.agents/skills/verify-dh-2001/SKILL.md) covers Chromium setup and test journeys. The [draft verification guide](.agents/skills/verify-draft/SKILL.md) defines the model and its limits.

## License

The [MIT License](LICENSE) applies only to source code under `src/`, `scripts/`, `worker/`, `tests/`, and `verification/`.

Derek Hertzell reserves all rights to his personal prose, biography, résumé PDF and data, brand marks, and artwork under `public/`, even when embedded in source files.
