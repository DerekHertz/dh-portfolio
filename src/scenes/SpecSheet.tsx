import { useState } from "react";
import { ArrowUpRight, GithubLogo } from "@phosphor-icons/react";
import { github, type ProjectCard } from "../content";
import { WindowPanel } from "../system/ui";
import "./spec-sheet.css";

function sections(project: ProjectCard) {
  if (project.kind === "product")
    return [
      ["Problem", project.problem],
      ["Approach", project.approach],
      ["Trade-off", project.tradeoff],
      ["How it was built · " + project.stack, project.spec.built],
      ["What broke / caught", project.spec.caught],
      ["What's next", project.spec.next],
    ];
  if (project.courseGroup === "GIOS")
    return [
      ["Problem & task", project.problemTask],
      ["Tradeoff", project.tradeoff],
      ["What I learned", project.learned],
    ];
  return [
    ["Pitch", project.pitch],
    ["Systems idea", project.systemsIdea],
    ["What I built", project.whatIBuilt],
    ["Tradeoff", project.tradeoff],
  ];
}

export function SpecSheet({
  project,
  close,
}: {
  project: ProjectCard;
  close: () => void;
}) {
  const [tab, setTab] = useState(0);
  const spec = project.kind === "product" ? project.spec : null;
  const tabs = spec ? ["90-Second Spec", "Inspect Proof"] : ["90-Second Spec"];
  return (
    <WindowPanel title={project.name} close={close}>
      <div className="spec-sheet">
        <div role="tablist" aria-label="Hardware Spec Sheet">
          {tabs.map((label, index) => (
            <button
              key={label}
              role="tab"
              id={"spec-tab-" + index}
              aria-selected={tab === index}
              aria-controls="spec-panel"
              tabIndex={tab === index ? 0 : -1}
              onClick={() => setTab(index)}
              onKeyDown={(event) => {
                if (
                  !spec ||
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - tab;
                setTab(next);
                document.getElementById("spec-tab-" + next)?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          key={tab}
          role="tabpanel"
          id="spec-panel"
          aria-labelledby={"spec-tab-" + tab}
          tabIndex={0}
        >
          {tab === 0 || project.kind === "coursework" ? (
            <>
              {spec && <p className="spec-outcome">{spec.outcome}</p>}
              <div className="spec-links">
                <a href={project.page} target="_blank" rel="noreferrer">
                  {project.linkLabel} <ArrowUpRight weight="bold" />
                </a>
                <strong>{spec?.headline ?? project.stack}</strong>
              </div>
              {spec && <p>{spec.metric}</p>}
              {sections(project).map(([label, copy]) => (
                <section key={label}>
                  <h3>{label}</h3>
                  <p>{copy}</p>
                </section>
              ))}
            </>
          ) : (
            <>
              <p className="spec-outcome">Off-happy-path proof</p>
              {project.spec.proof.map(({ label, receipt }) => (
                <section key={label}>
                  <h3>{label}</h3>
                  <p>{receipt}</p>
                </section>
              ))}
              <a
                href={github + "/" + project.repo}
                target="_blank"
                rel="noreferrer"
              >
                <GithubLogo weight="fill" /> {project.repo}{" "}
                <ArrowUpRight weight="bold" />
              </a>
            </>
          )}
        </div>
      </div>
    </WindowPanel>
  );
}
