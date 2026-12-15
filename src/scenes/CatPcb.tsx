import { WindowPanel } from "../system/ui";
import "./cat-pcb.css";

const buildNotes = [
  {
    title: "Architecture & Craft",
    bullets: [
      "Layered 2.5D renders, WebGL2 window light, and damped-spring physics keep translucent plastic and plush embroidery crisp without heavy 3D downloads or mobile GPU cost.",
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
      "Because agents write and maintain the tests, checks target real user invariants on GPU-rendered pages (layout stability across card flips and phone slides, weather clipped to window panes, contrast and focus return across phone and desktop widths) rather than fragile internals.",
      "High-risk logic (like Contact's Unicode/emoji editor) is checked against an independent oracle with a mutation step that breaks edge cases on purpose so weak tests fail loudly, paired with a staleness check that rejects silently skipped or dead tests and an offline résumé check that confirms personal details stay stripped.",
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
            DH-2001 is a portfolio you explore through the early-2000s gadgets
            on a single desk.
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
