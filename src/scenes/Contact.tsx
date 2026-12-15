import { useRef, useState } from "react";
import {
  ArrowUpRight,
  CaretDown,
  CaretUp,
  Copy,
  EnvelopeSimple,
} from "@phosphor-icons/react";
import { email, linkedin } from "../content";
import { useSound } from "../system/sound";
import { DeskTitle } from "./Desk";
import { editDraft } from "./editDraft";
import "./contact.css";

const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const symbols = ["1234567890", "*#$%&()-+", "/:;'\"_="];
const limit = 240;

export function Contact() {
  const [expanded, expand] = useState(true);
  const [draft, setDraft] = useState({ name: "", note: "" });
  const [status, setStatus] = useState("");
  const [uppercase, shift] = useState(true);
  const [fn, setFn] = useState(false);
  const [active, activate] = useState<"note" | "name">("note");
  const note = useRef<HTMLTextAreaElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const start = useRef<number | null>(null);
  const { play } = useSound();

  function slide(value: boolean) {
    expand(value);
    play(value ? 620 : 320);
  }
  function update(field: "name" | "note", value: string) {
    setDraft({ ...draft, [field]: value });
    setStatus("");
    shift(!value);
  }
  function key(value: string) {
    const id = active;
    const field = id === "note" ? note.current : name.current;
    if (!field) return;
    if (id === "name" && value === "\n") {
      if (document.activeElement === field) note.current?.focus();
      activate("note");
      shift(!draft.note);
      return;
    }
    const edit = editDraft(
      field.value,
      field.selectionStart ?? 0,
      field.selectionEnd ?? 0,
      value,
      field.maxLength,
    );
    if (!edit) return;
    field.value = edit.value;
    field.setSelectionRange(edit.caret, edit.caret);
    if (edit.caret === edit.value.length) field.scrollTop = field.scrollHeight;
    update(id, edit.value);
    play(value === "Backspace" ? 460 : 590);
  }
  const signature = draft.name.trim();
  const message = draft.note + (signature ? "\n\n" + signature : "");
  // Encode line breaks for mail clients without changing the clipboard text.
  const body = encodeURIComponent(
    message.replace(/\r?\n/g, "\r\n").replace(/[\uD800-\uDFFF]/gu, "\uFFFD"),
  );
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email);
      setStatus("Email address copied.");
    } catch {
      setStatus("Select and copy the address manually.");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setStatus("Copied! Paste your note on LinkedIn.");
    } catch {
      note.current?.focus();
      note.current?.select();
      setStatus(
        "Copy the selected note manually and add your name on LinkedIn.",
      );
    }
  }
  return (
    <section className="hero">
      <div className="intro">
        <DeskTitle label="Contact" name="Say hello" />
        <div className="direct-links">
          <a href={"mailto:" + email}>{email}</a>
          <button aria-label="Copy email address" onClick={copyEmail}>
            <Copy weight="bold" /> Copy email
          </button>
          <a href={linkedin} target="_blank" rel="noreferrer">
            LinkedIn <ArrowUpRight weight="bold" />
          </a>
        </div>
        <p className="tagline">
          Write a note, then open your email app or copy it to LinkedIn.
        </p>
        <button
          className="slide-toggle"
          onClick={() => slide(!expanded)}
          aria-expanded={expanded}
          aria-controls="keyboard"
        >
          <span aria-hidden={!expanded}>
            <CaretDown /> Close keyboard
          </span>
          <span aria-hidden={expanded}>
            <CaretUp /> Slide open
          </span>
        </button>
        <p className="draft-status" role="status">
          {status}
        </p>
      </div>
      <div className="phone" data-open={expanded}>
        <div className="handset">
          <div
            className="slider"
            onTouchStart={(e) => {
              start.current = (e.target as HTMLElement).closest(".composer")
                ? null
                : e.touches[0].clientY;
            }}
            onTouchCancel={() => {
              start.current = null;
            }}
            onTouchEnd={(e) => {
              if (start.current !== null) {
                const dy = e.changedTouches[0].clientY - start.current;
                if (Math.abs(dy) > 35) slide(dy < 0);
              }
              start.current = null;
            }}
          >
            <img
              src="/art/slider.webp"
              width="1254"
              height="627"
              style={{ height: "auto" }}
              alt="Ruby red slider phone with a chrome paw and pixel harbor"
              draggable={false}
            />
            <button
              className="pad"
              aria-label={expanded ? "Slide screen down" : "Slide screen up"}
              onClick={() => slide(!expanded)}
            />
            <button
              hidden={expanded}
              aria-label="Open phone"
              className="lock"
              onClick={() => slide(true)}
            >
              {!expanded && (
                <img
                  src="/art/portrait.webp"
                  alt="Momo on the lock screen"
                  draggable={false}
                />
              )}
            </button>
            <div
              hidden={!expanded}
              className="composer"
              data-field={active}
              role="group"
              aria-label="New message"
            >
              <div className="recipient">
                <EnvelopeSimple weight="fill" /> To Derek{" "}
                <span>
                  {draft.note.length}/{limit}
                </span>
              </div>
              <input
                ref={name}
                maxLength={48}
                value={draft.name}
                placeholder="Name (optional)"
                aria-label="Your name"
                autoComplete="name"
                onFocus={() => {
                  activate("name");
                  shift(!draft.name);
                }}
                onChange={(e) => update("name", e.target.value)}
              />
              <span aria-hidden="true" className="name-hint">
                Name <small>(optional)</small>
              </span>
              <textarea
                ref={note}
                aria-label="Draft a note"
                maxLength={limit}
                placeholder="Hi Derek…"
                value={draft.note}
                onFocus={() => {
                  activate("note");
                  shift(!draft.note);
                }}
                onChange={(e) => update("note", e.target.value)}
              />
              <div className="message-actions">
                <button onClick={copy} disabled={!draft.note.trim()}>
                  <Copy weight="bold" /> Copy note
                </button>
                <a
                  aria-label="Open email"
                  href={"mailto:hello@derekhertzell.dev?subject=Hello%20Derek&body=" + body}
                  onClick={() => play()}
                >
                  <EnvelopeSimple weight="bold" /> Email
                </a>
                <a
                  href={linkedin}
                  aria-label="Open LinkedIn"
                  target="_blank"
                  rel="noreferrer"
                >
                  LinkedIn <ArrowUpRight weight="bold" />
                </a>
              </div>
            </div>
          </div>
          <div className="keybed" id="keyboard" inert={!expanded}>
            <img
              alt=""
              src="/art/keyboard.webp"
              width="1254"
              height="627"
              style={{ height: "auto" }}
              draggable={false}
            />
            <div
              className="qwerty"
              onPointerDown={(e) => {
                if (
                  document.activeElement === note.current ||
                  document.activeElement === name.current
                )
                  e.preventDefault();
              }}
            >
              {rows.map((row, i) => (
                <div key={row}>
                  {i === 2 && (
                    <button
                      aria-label="Shift"
                      aria-pressed={uppercase}
                      onClick={() => shift(!uppercase)}
                    >
                      ⇧
                    </button>
                  )}
                  {Array.from(row).map((c, k) => {
                    const letter = c.toUpperCase(),
                      symbol = symbols[i][k];
                    return (
                      <button
                        key={c}
                        aria-label={fn ? symbol : letter}
                        onClick={() =>
                          key(fn ? symbol : uppercase ? letter : c)
                        }
                      >
                        {fn ? symbol : letter}
                        <small>{fn ? letter : symbol}</small>
                      </button>
                    );
                  })}
                  {i === 1 && (
                    <button
                      aria-label="Backspace"
                      onClick={() => key("Backspace")}
                    >
                      ⌫
                    </button>
                  )}
                  {i === 2 && (
                    <>
                      <button onClick={() => key("?")}>?</button>
                      <button aria-label="Line break" onClick={() => key("\n")}>
                        ↵
                      </button>
                    </>
                  )}
                </div>
              ))}
              <div>
                <button aria-pressed={fn} onClick={() => setFn(!fn)}>
                  Fn
                </button>
                <button onClick={() => key("@")}>@</button>
                <button aria-label="Insert heart" onClick={() => key("♥")}>
                  ♥
                </button>
                <button onClick={() => key("(")}>(</button>
                <button aria-label="Space" onClick={() => key(" ")}>
                  ␣
                </button>
                <button onClick={() => key(")")}>)</button>
                {[",", ".", "!", "…"].map((c) => (
                  <button key={c} onClick={() => key(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
