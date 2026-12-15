import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  FloppyDisk,
  PawPrint,
  PencilSimple,
  Star,
  Trash,
} from "@phosphor-icons/react";
import { JellyButton, WindowPanel } from "../system/ui";
import "./visitors-log.css";

const stamps = { Paw: PawPrint, Star, Floppy: FloppyDisk };
type Stamp = keyof typeof stamps;
type Entry = { name: string; from: string; note: string; stamp: Stamp };
type Published = Entry & { id: string };
const endpoint = "/api/visitors";
const storage = "dh-2001:visitors-log-pending";
let memory: Entry[] | undefined;

function isEntry(entry: Entry): boolean {
  return (
    typeof entry?.name === "string" &&
    typeof entry.from === "string" &&
    typeof entry.note === "string" &&
    typeof entry.stamp === "string" &&
    Object.hasOwn(stamps, entry.stamp)
  );
}

function readEntries(): Entry[] {
  if (memory) return memory;
  try {
    const entries = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return Array.isArray(entries) ? entries.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function usePublishedNotes() {
  // undefined while connecting, null for a browser-only preview.
  const [published, setPublished] = useState<Published[] | null>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    let interval: number | undefined;
    let live = false;
    function fallback() {
      // Keep a private draft private even if the connection comes back.
      // Once live, keep the last page through transient poll failures.
      if (live) return;
      document.removeEventListener("visibilitychange", visibility);
      setPublished(null);
    }
    async function refresh() {
      if (document.visibilityState !== "visible" || pending.current) return;
      const controller = new AbortController();
      pending.current = controller;
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data = response.ok && (await response.json());
        if (controller.signal.aborted) return;
        if (
          data?.live === true &&
          Array.isArray(data.entries) &&
          data.entries.every(isEntry)
        ) {
          setPublished(data.entries);
          live = true;
          interval ??= window.setInterval(refresh, 15_000);
        } else fallback();
      } catch {
        if (!controller.signal.aborted) fallback();
      } finally {
        if (pending.current === controller) pending.current = null;
      }
    }
    function pause() {
      window.clearInterval(interval);
      interval = undefined;
      pending.current?.abort();
      pending.current = null;
    }
    function visibility() {
      if (document.visibilityState !== "visible") return pause();
      if (live) interval ??= window.setInterval(refresh, 15_000);
      void refresh();
    }
    void refresh();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      pause();
    };
  }, []);
  function prepend(entry: Published) {
    pending.current?.abort();
    pending.current = null;
    setPublished((current) =>
      [entry, ...(current ?? []).filter((item) => item.id !== entry.id)].slice(
        0,
        50,
      ),
    );
  }
  return { published, prepend };
}

type Turnstile = {
  render: (
    element: HTMLElement,
    options: { sitekey: string; action: string; size: string },
  ) => string;
  remove: (id: string) => void;
};

function Verification({ site }: { site: string }) {
  const target = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const host = window as Window & { turnstile?: Turnstile };
    let id: string | undefined;
    function render() {
      if (!host.turnstile || !target.current) return setFailed(true);
      id = host.turnstile.render(target.current, {
        sitekey: site,
        action: "visitors_sign",
        size: "compact",
      });
    }
    const src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    const script =
      document.querySelector<HTMLScriptElement>(`script[src="${src}"]`) ??
      document.createElement("script");
    function fail() {
      script.remove();
      setFailed(true);
    }
    if (host.turnstile) render();
    else {
      script.addEventListener("load", render);
      script.addEventListener("error", fail);
      if (!script.isConnected) {
        script.src = src;
        document.head.append(script);
      }
    }
    return () => {
      script.removeEventListener("load", render);
      script.removeEventListener("error", fail);
      if (id !== undefined) host.turnstile?.remove(id);
    };
  }, [site]);
  return failed ? (
    <p role="alert">Verification couldn’t load. Please try again.</p>
  ) : (
    <div ref={target} className="log-verification" />
  );
}

function StampMark({ stamp }: { stamp: Stamp }) {
  const Icon = stamps[stamp];
  return (
    <span className="log-stamp" data-stamp={stamp} aria-hidden="true">
      <Icon weight="fill" />
    </span>
  );
}

function SignForm({
  live,
  save,
}: {
  live: boolean | undefined;
  save: (entry: Entry | Published) => void;
}) {
  const site = live && import.meta.env.VITE_TURNSTILE_SITE_KEY;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const submission = useRef<AbortController | null>(null);
  useEffect(() => () => submission.current?.abort(), []);
  const [remaining, setRemaining] = useState(140);
  const [invalid, setInvalid] = useState<"name" | "note">();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || live === undefined) return;
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    const name = field("name");
    const note = field("note");
    if (!name || !note) {
      const missing = name ? "note" : "name";
      setInvalid(missing);
      form.querySelector<HTMLElement>(`[name="${missing}"]`)?.focus();
      return;
    }
    const entry = {
      name,
      note,
      from: field("from"),
      stamp: field("stamp") as Stamp,
    };
    if (!live) return save(entry);
    const proof = field("cf-turnstile-response");
    if (site && !proof) {
      setError("Please complete verification.");
      return;
    }
    const controller = new AbortController();
    submission.current = controller;
    setSending(true);
    const retry = "Couldn’t publish your note. Please try again.";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          site ? { ...entry, turnstileToken: proof } : entry,
        ),
        signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (
        response.status === 201 &&
        isEntry(result?.entry) &&
        typeof result.entry.id === "string"
      ) {
        return save(result.entry);
      }
      setError(typeof result?.error === "string" ? result.error : retry);
    } catch {
      if (controller.signal.aborted) return;
      setError(retry);
    }
    setSending(false);
    setAttempt((value) => value + 1);
  }
  return (
    <form className="log-form" onSubmit={submit} noValidate>
      <p>
        {live === undefined ? (
          "Checking the Visitors Log…"
        ) : live ? (
          "Your note will appear on Derek’s desk for everyone to read."
        ) : (
          <>
            This preview stays in your browser. It will show as{" "}
            <strong>Pending approval</strong>.
          </>
        )}
      </p>
      <div className="log-byline">
        <label>
          Name
          <input
            name="name"
            required
            maxLength={32}
            aria-invalid={invalid === "name"}
            onChange={() => {
              if (invalid === "name") setInvalid(undefined);
            }}
          />
        </label>
        <label>
          From
          <input name="from" placeholder="City or role" maxLength={36} />
        </label>
      </div>
      <div>
        <output className="telemetry" id="log-count">
          {remaining} remaining
        </output>
        <label htmlFor="log-note">Note</label>
        <textarea
          id="log-note"
          name="note"
          rows={3}
          required
          maxLength={140}
          aria-invalid={invalid === "note"}
          aria-describedby="log-count"
          onChange={(event) => {
            if (invalid === "note") setInvalid(undefined);
            setRemaining(140 - event.target.value.length);
          }}
        />
      </div>
      <div role="radiogroup" aria-label="Stamp" className="log-picker">
        {(Object.keys(stamps) as Stamp[]).map((stamp) => (
          <label key={stamp}>
            <input
              type="radio"
              name="stamp"
              value={stamp}
              defaultChecked={stamp === "Paw"}
            />
            <StampMark stamp={stamp} />
            {stamp}
          </label>
        ))}
      </div>
      {invalid && (
        <p role="alert">
          Please {invalid === "name" ? "enter your name" : "write a note"}.
        </p>
      )}
      {site && <Verification key={attempt} site={site} />}
      {error && <p role="alert">{error}</p>}
      <JellyButton type="submit" disabled={sending || live === undefined}>
        {sending
          ? "Publishing…"
          : live === undefined
            ? "Connecting…"
            : live
              ? "Publish note"
              : "Save preview"}
      </JellyButton>
    </form>
  );
}

export function VisitorsLog() {
  const [previews, setPreviews] = useState(readEntries);
  const { published, prepend } = usePublishedNotes();
  const entries = published ?? previews;
  const [open, setOpen] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function update(next: Entry[]) {
    setPreviews(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      memory = undefined;
    } catch {
      memory = next;
    }
  }

  return (
    <>
      <section className="visitors-log" aria-labelledby="log-title">
        <div className="log-rings" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="log-paper">
          <div className="log-title">
            <p className="label">DH-2001 / DESK LOG</p>
            <h2 id="log-title">Visitors Log</h2>
          </div>
          <div
            className="log-entries"
            ref={paper}
            tabIndex={0}
            role="group"
            aria-label="Guest notes"
          >
            {entries.length === 0 && (
              <p className="log-empty">
                First page is open. Leave a note on Derek’s desk.
              </p>
            )}
            {entries.map((entry, i) => (
              <article key={published?.[i].id ?? i}>
                {!published && (
                  <div className="log-status">
                    <strong>Pending approval</strong>
                    <button
                      aria-label={"Remove note from " + entry.name}
                      onClick={() => {
                        update(entries.filter((item) => item !== entry));
                        trigger.current?.focus({ preventScroll: true });
                      }}
                    >
                      <Trash weight="bold" />
                    </button>
                  </div>
                )}
                <StampMark stamp={entry.stamp} />
                <p>{entry.note}</p>
                <p className="log-signature">
                  — {entry.name}
                  {entry.from && " · " + entry.from}
                </p>
              </article>
            ))}
          </div>
          <div className="log-actions">
            <span className="telemetry">
              Nº {String(entries.length).padStart(2, "0")}
            </span>
            <JellyButton
              ref={trigger}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setOpen(true);
              }}
            >
              Sign the log <PencilSimple weight="fill" />
            </JellyButton>
          </div>
        </div>
      </section>
      {open && (
        <WindowPanel title="Sign the Visitors Log" close={() => setOpen(false)}>
          <SignForm
            live={published === undefined ? undefined : published !== null}
            save={(entry) => {
              if ("id" in entry) prepend(entry);
              else update([entry, ...previews]);
              if (paper.current) paper.current.scrollTop = 0;
              setOpen(false);
            }}
          />
        </WindowPanel>
      )}
    </>
  );
}
