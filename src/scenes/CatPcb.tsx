import { WindowPanel } from "../system/ui";
import "./cat-pcb.css";

const buildNotes = [
  {
    title: "Architecture & Craft",
    bullets: [
      "I kept the translucent shells and embroidered charms in separate image layers so the window light can move without washing out the stitching.",
      "All five routes pan across one desk backed by the Pocket design guide (shared tokens, 44 px targets, reduced-motion overrides), and live Berkeley weather degrades cleanly to CSS skies if the GPU context or forecast fails.",
    ],
  },
  {
    title: "Agent Workflow",
    bullets: [
      "Locked design constraints and small scoped tickets guide parallel implementer agents in isolated branches, with a second reviewer triggered only on large, risky, or architectural diffs.",
      "Every commit passes one automated merge gate (exhaustive draft verification, TypeScript, build, component tests, GPU browser motion checks, and a stale-test scan) that issues a commit-bound receipt before merge.",
    ],
  },
  {
    title: "Verification Design",
    bullets: [
      "I measure layout in a GPU browser throughout card flips and phone slides at phone and desktop widths. For Contact’s editor, I compare edits against an independent oracle and run a mutation check that fails if a broken edit slips through.",
      "Browser checks also catch rain outside the window panes and dialogs that lose keyboard focus. An offline check keeps private details out of the résumé.",
    ],
  },
];

export function CatPcb({ close }: { close: () => void }) {
  return (
    <WindowPanel title="Under the Hood" close={close}>
      <div className="workbench">
        <p className="label">How DH-2001 is built</p>
        <div className="hood-callout">
          <p>
            I wanted the desk to feel tactile. Layered 2.5D renders, WebGL2
            window light, and spring physics let you play with the gadgets
            without downloading a full 3D scene.
          </p>
        </div>
        {buildNotes.map(({ title, bullets }) => (
          <section key={title}>
            <h3>{title}</h3>
            <ul>
              {bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </WindowPanel>
  );
}
