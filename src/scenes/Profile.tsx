import "@fontsource/kalam/latin-400.css";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
} from "@phosphor-icons/react";
import "@fontsource/kalam/latin-700.css";
import roll from "../data/camera-roll.json";
import resume from "../data/resume.generated.json";
import { month, projectId } from "../data/resume";
import { cats, linkedin, projects } from "../content";
import { useSound } from "../system/sound";
import { JellyButton, WindowPanel } from "../system/ui";
import { CatPcb } from "./routeModules";
import { VisitorsLog } from "./VisitorsLog";
import "./profile.css";

type Photo = {
  id: string;
  title: string;
  alt: string;
  kind: "photo" | "board" | "crew";
  src?: string;
  exif?: string;
};

const photos = roll as Photo[];

function Frame({ kind, alt, src }: Photo) {
  return (
    <div className={"capture " + kind} role="img" aria-label={alt}>
      {kind === "photo" && (
        <img
          src={src}
          alt=""
          className="photo-img"
          width="840"
          height="764"
          decoding="async"
        />
      )}
      {kind === "board" && <img src="/art/cat-pcb.webp" alt="" />}
      {kind === "crew" &&
        cats.map(({ name }) => (
          <img
            key={name}
            src={"/art/charm-" + name.toLowerCase() + ".webp"}
            alt=""
          />
        ))}
    </div>
  );
}

export function About() {
  const [hoodOpen, setHoodOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const grid = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [revealing, setRevealing] = useState(false);
  const { play } = useSound();
  const photo = photos[index];
  const current = String(index + 1).padStart(2, "0");
  const total = String(photos.length).padStart(2, "0");
  function show(next: number) {
    const target = (next + photos.length) % photos.length;
    setRevealing(
      target !== index &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    );
    setIndex(target);
    setIndexOpen(false);
    play("shutter");
  }
  return (
    <section className="profile-stage" aria-label="About">
      <div className="story">
        <div className="story-intro">
          <p className="label">
            <Camera weight="fill" />
            Camera roll / {current} · {total}
          </p>
          <h1>Hi, I’m Derek.</h1>
          <p className="about-summary">
            Production software for biotech scientists → AI products and
            systems work → Georgia Tech OMSCS.
          </p>
        </div>

        <div className="biography">
          <h2>Work</h2>
          <p>
            I'm a software engineer and Georgia Tech MSCS student focused on
            Computing Systems. Day to day, I build full-stack software with AI
            agents—bringing systems thinking, automated verification, and
            product craft into how that software gets made.
          </p>
          <p>
            I started in biotech with a biological sciences degree from ASU,
            where a programming-for-biologists class (and later Harvard's CS50)
            got me hooked on software. While running high-throughput lab
            experiments at Terray Therapeutics and studying programming at
            night, I shipped my first production web app to replace our filing
            cabinet of paper lab forms, built computer vision tools for barcode
            scanning and microarray chip reading, and grew into a Process
            Engineer role before diving into systems engineering full-time.
          </p>
          <p>
            I'm based in Berkeley and open to full-time software engineering
            roles (backend/systems, applied AI, or full-stack) as well as Summer
            2027 graduate internships. Even if you aren't hiring, I'm always
            happy to talk shop about systems and agent workflows—or grab coffee
            in the Bay Area.
          </p>
          <h2>Life</h2>
          <p>
            Offline, I play everything from MMOs to MOBAs, bake bread and
            cookies, and hunt for good coffee and hikes. I also live with
            roughly 100 tropical plants (anthuriums and monsteras), an outdoor
            garden, and three very opinionated cats who show up throughout this
            site.
          </p>
        </div>

        <div className="story-actions">
          <a href="#projects" className="story-projects">
            See my projects <ArrowUpRight weight="bold" />
          </a>
          <button
            aria-haspopup="dialog"
            onClick={() => CatPcb.open(() => setHoodOpen(true))}
          >
            Under the Hood
          </button>
        </div>
      </div>
      <div className="photo-browser">
        <div className="roll-camera">
          <img src="/art/camera.webp" alt="" />
          <button
            ref={grid}
            className="dial grid"
            aria-label="Photo index"
            aria-expanded={indexOpen}
            title="Photo index"
            onClick={() => {
              setIndexOpen(!indexOpen);
              play();
            }}
          />
          <div className="camera-frame" aria-live="polite">
            <div
              key={photo.id}
              className={revealing ? "exposure aperture" : "exposure"}
              onAnimationEnd={() => setRevealing(false)}
            >
              <Frame {...photo} />
              <span className="exif telemetry">
                {photo.exif ?? "BERKELEY, CA · F/2.8"} · {current}/{total}
              </span>
            </div>
            {indexOpen && (
              <div
                className="film-strip"
                role="group"
                aria-label="Film strip"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setIndexOpen(false);
                    grid.current?.focus({ preventScroll: true });
                  }
                }}
              >
                {photos.map((frame, i) => (
                  <button
                    key={frame.id}
                    aria-label={frame.title}
                    aria-pressed={index === i}
                    onClick={() => {
                      show(i);
                      grid.current?.focus({ preventScroll: true });
                    }}
                  >
                    <Frame {...frame} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            className="dial left"
            aria-label="Camera left"
            title="Previous photo"
            onClick={() => show(index - 1)}
          />
          <button
            className="dial right"
            aria-label="Camera right"
            title="Next photo"
            onClick={() => show(index + 1)}
          />
        </div>
        <div className="profile-actions">
          <button onClick={() => show(index - 1)}>
            <ArrowLeft weight="bold" /> Previous photo
          </button>
          <button onClick={() => show(index + 1)}>
            Next photo <ArrowRight weight="bold" />
          </button>
        </div>
      </div>
      <VisitorsLog />
      {hoodOpen && <CatPcb close={() => setHoodOpen(false)} />}
    </section>
  );
}

const sections = [
  {
    name: "Experience",
    body: (
      <>
        <h2>{resume.experience[0].employer}</h2>
        {resume.experience.map((job) => (
          <div className="resume-entry" key={job.id}>
            <strong>{job.role}</strong>
            <small>
              {month(job.start)} – {month(job.end)}
            </small>
            {job.bullets.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        ))}
      </>
    ),
  },
  {
    name: "Education",
    body: resume.education.map((degree) => (
      <div className="resume-entry" key={degree.id}>
        <h2>
          {degree.id === "georgia-tech" ? "Georgia Tech" : degree.institution}
        </h2>
        <p>
          {degree.degree} {degree.field}
        </p>
        <small>
          {degree.expectedEnd
            ? "In progress · Expected " + month(degree.expectedEnd)
            : "Completed " + month(degree.end!)}
        </small>
        {degree.topics.length > 0 && <p>{degree.topics.join(" · ")}</p>}
      </div>
    )),
  },
  {
    name: "Projects",
    body: resume.projectIds.map((id) => {
      const project = projects.find((p) => projectId(p.name) === id)!;
      return (
        <div className="resume-entry" key={id}>
          <p>
            <a href={project.page} target="_blank" rel="noopener noreferrer">
              {project.name} <ArrowUpRight />
            </a>{" "}
            · {project.stack}
          </p>
          <p>{project.resumePitch}</p>
        </div>
      );
    }),
  },
];

export function Resume() {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selection, select] = useState<number | null>(null);
  const section = selection ?? 0;
  const { name } = sections[section];
  const number = String(section + 1).padStart(2, "0");
  const { play } = useSound();
  function show(i: number) {
    if (i === section) return;
    select(i);
    play("seek");
  }
  function next() {
    show((section + 1) % sections.length);
  }
  return (
    <section className="profile-stage" aria-label="Resume">
      <div
        className="disk-stack"
        role="group"
        aria-label="Floppy drive"
        data-loaded={selection !== null}
      >
        <button
          className="drive-slot"
          aria-label="Next resume section"
          title="Next resume section"
          onClick={next}
        >
          <span className="telemetry">DH-35 / AUTO LOAD</span>
          <span key={section} className="drive-led" />
          <span className="drive-eject" />
        </button>
        <button
          className="disk-guide"
          aria-label={name + " disk"}
          aria-pressed="true"
          title="Load next disk"
          onClick={next}
        >
          <span className="resume-disk" key={section} aria-hidden="true">
            <img src="/art/floppy.webp" alt="" draggable="false" />
            <span className="disk-label">
              <b>{name}</b>
              <span>
                {number} · {resume.person.displayName}
              </span>
            </span>
          </span>
        </button>
      </div>
      <div className="story">
        <h1>Resume</h1>
        <span className="print-name">
          {resume.person.displayName} · {resume.person.location}
        </span>
        <p className="disk-prompt telemetry">Choose a disk to load</p>
        <div className="resume-index" role="group" aria-label="Resume sections">
          {sections.map(({ name }, i) => (
            <button
              key={name}
              aria-pressed={section === i}
              onClick={() => show(i)}
            >
              {name}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="resume-content">
          {sections.map(({ name, body }, i) => (
            <section key={name} hidden={i !== section}>
              <h3>{name}</h3>
              {body}
            </section>
          ))}
        </div>
        <p className="disk-location telemetry">
          A: {number} / {name}
        </p>
        <div className="resume-actions">
          <JellyButton
            aria-haspopup="dialog"
            onClick={() => setViewerOpen(true)}
          >
            See full resume <ArrowUpRight weight="bold" />
          </JellyButton>
          <a href={linkedin}>
            LinkedIn <ArrowUpRight weight="bold" />
          </a>
        </div>
      </div>
      {viewerOpen && (
        <WindowPanel
          title="Full Resume"
          className="resume-viewer-dialog"
          close={() => setViewerOpen(false)}
        >
          <div className="resume-pdf-actions">
            <a href={resume.pdf.href} download="Derek-Hertzell-Resume.pdf">
              Download PDF
            </a>
            <a href={resume.pdf.href} target="_blank" rel="noopener noreferrer">
              Open in new tab
            </a>
          </div>
          <iframe
            className="resume-pdf-frame"
            src={resume.pdf.href + "#view=FitH&toolbar=0&navpanes=0"}
            title="Derek Hertzell full resume PDF"
          />
        </WindowPanel>
      )}
    </section>
  );
}
