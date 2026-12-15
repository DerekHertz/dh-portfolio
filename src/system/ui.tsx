import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";
import "./ui.css";

export function JellyButton({
  className = "",
  ...props
}: ComponentProps<"button">) {
  return <button type="button" className={"jelly " + className} {...props} />;
}

export function IconKey({
  label,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      className="icon-key"
      title={label}
      aria-label={label}
      {...props}
    />
  );
}

export function Switcher<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="switcher" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function connectSpine(dialog: HTMLDialogElement) {
  const content = dialog.querySelector<HTMLElement>(".window-content")!;
  const rail = dialog.querySelector<HTMLElement>(".spine")!;
  const thumb = rail.querySelector<HTMLElement>(".spine-thumb")!;
  let panel = content;
  let grip = 0;
  function sync() {
    const { scrollTop, scrollHeight, clientHeight } = panel;
    const range = scrollHeight - clientHeight;
    panel.toggleAttribute("data-more", range - scrollTop > 1);
    if (panel === content) panel.tabIndex = range > 0 ? 0 : -1;
    thumb.hidden = range <= 0;
    if (thumb.hidden) return;
    const size = Math.max(0.08, clientHeight / scrollHeight);
    thumb.style.height = size * 100 + "%";
    thumb.style.top = ((1 - size) * 100 * scrollTop) / range + "%";
  }
  function scrub(event: PointerEvent) {
    if (!rail.hasPointerCapture(event.pointerId) || thumb.hidden) return;
    const track = rail.getBoundingClientRect();
    const travel = track.height - thumb.getBoundingClientRect().height;
    const fraction = (event.clientY - track.top - grip) / travel;
    panel.scrollTop = fraction * (panel.scrollHeight - panel.clientHeight);
  }
  function start(event: PointerEvent) {
    if (thumb.hidden || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const box = thumb.getBoundingClientRect();
    const y = event.clientY - box.top;
    grip = y >= 0 && y <= box.height ? y : box.height / 2;
    rail.setPointerCapture(event.pointerId);
    scrub(event);
  }
  const resize =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
  function bind() {
    panel.removeEventListener("scroll", sync);
    panel.removeAttribute("data-more");
    panel = content.querySelector<HTMLElement>('[role="tabpanel"]') ?? content;
    panel.addEventListener("scroll", sync);
    resize?.disconnect();
    resize?.observe(panel);
    for (const child of panel.children) resize?.observe(child);
    sync();
  }
  // A tab change can replace the scroll owner without resizing the dialog.
  const changes = new MutationObserver(bind);
  changes.observe(content, { childList: true, subtree: true });
  bind();
  rail.addEventListener("pointerdown", start);
  rail.addEventListener("pointermove", scrub);
  return () => {
    changes.disconnect();
    resize?.disconnect();
    panel.removeEventListener("scroll", sync);
    rail.removeEventListener("pointerdown", start);
    rail.removeEventListener("pointermove", scrub);
  };
}

export function WindowPanel({
  title,
  className,
  children,
  close,
}: {
  title: string;
  className?: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    const disconnect = connectSpine(dialog);
    return () => {
      disconnect();
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, []);
  return (
    <dialog
      className={className}
      aria-labelledby="window-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="window-body">
        <div aria-hidden="true">
          <i className="bolt" />
          <i className="bolt" />
          <i className="bolt" />
          <i className="bolt" />
          <i className="spine">
            <i className="spine-thumb" hidden />
          </i>
        </div>
        <header>
          <h2 id="window-title">{title}</h2>
          <IconKey label="Close" onClick={close}>
            <X weight="bold" />
          </IconKey>
        </header>
        <div className="window-content">{children}</div>
      </div>
    </dialog>
  );
}
