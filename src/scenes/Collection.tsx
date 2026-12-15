import type { ReactNode } from "react";
import photos from "../data/camera-roll.json";
import "./collection.css";

export function Collection({
  children,
  onInspect,
}: {
  children: ReactNode;
  onInspect?: () => void;
}) {
  const leadPhoto: { kind: string; src?: string } | undefined = photos.find(
    (entry) => entry.kind === "photo",
  );
  return (
    <div className="collection">
      <a
        className="desk-camera"
        href="#about"
        aria-label="Camera · About Derek"
        title="About Derek"
      >
        <img src="/art/camera.webp" alt="" width="1002" height="815" />
        {leadPhoto?.src && (
          <span className="desk-lcd">
            <img
              src={leadPhoto.src}
              alt=""
              className="photo-img"
              width="840"
              height="764"
              decoding="async"
            />
          </span>
        )}
      </a>
      <a
        className="desk-disk"
        href="#resume"
        aria-label="Floppy disk · Résumé"
        title="Résumé"
      >
        <img src="/art/floppy.webp" alt="" width="749" height="780" />
      </a>
      {children}
      {onInspect && (
        <button
          className="cat-pcb"
          aria-label="Cat PCB · Under the Hood"
          title="Under the Hood"
          aria-haspopup="dialog"
          onClick={onInspect}
        >
          <img
            src="/art/cat-pcb.webp"
            alt=""
            width="794"
            height="848"
            decoding="async"
          />
        </button>
      )}
    </div>
  );
}
