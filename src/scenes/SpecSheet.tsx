import { useState } from "react";
import { ArrowUpRight, GithubLogo } from "@phosphor-icons/react";
import { github, type ProjectCard } from "../content";
import { WindowPanel } from "../system/ui";
import "./spec-sheet.css";

const sections = [
  ["What it is", "overview"],
  ["Approach", "approach"],
  ["Trade-offs", "tradeoffs"],
  ["Verification", "verified"],
] as const;

export function SpecSheet({
  project,
  close,
}: {
  project: ProjectCard;
  close: () => void;
}) {
  const [tab, setTab] = useState(0);
  const productSpec = project.kind === "product" ? project.spec : null;
  const tabs = productSpec
    ? ["90-Second Spec", "Inspect Proof"]
    : ["90-Second Spec"];
  return (
    <WindowPanel title={project.fullTitle} close={close}>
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
                  !productSpec ||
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
              <div className="spec-links">
                <a href={project.page} target="_blank" rel="noreferrer">
                  {project.linkLabel} <ArrowUpRight weight="bold" />
                </a>
                {"walkthrough" in project && (
                  <a
                    href={project.walkthrough.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {project.walkthrough.label} <ArrowUpRight weight="bold" />
                  </a>
                )}
                <strong>{productSpec?.headline ?? project.stack}</strong>
              </div>
              {sections.map(([label, field]) => (
                <section key={label}>
                  <h3>{label}</h3>
                  <p>{project.spec[field]}</p>
                </section>
              ))}
              {project.kind === "coursework" && (
                <p className="evidence-note">{project.evidenceNote}</p>
              )}
            </>
          ) : (
            <>
              <p className="spec-outcome">Off-happy-path proof</p>
              {project.spec.proof.map((proof) => (
                <section key={proof.label}>
                  <h3>{proof.label}</h3>
                  <p>{proof.receipt}</p>
                  {"href" in proof && (
                    <a href={proof.href} target="_blank" rel="noreferrer">
                      {proof.linkText} <ArrowUpRight weight="bold" />
                    </a>
                  )}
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
