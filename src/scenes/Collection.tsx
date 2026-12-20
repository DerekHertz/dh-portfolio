import type { ReactNode, SyntheticEvent } from "react";
import photos from "../data/camera-roll.json";
import "./collection.css";

// The highlight must use the same cutout as the responsive image.
export function matchReflection({
  currentTarget,
}: SyntheticEvent<HTMLImageElement>) {
  currentTarget.parentElement?.style.setProperty(
    "--plate",
    'url("' + currentTarget.currentSrc + '")',
  );
}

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
        <img
          src="/art/camera.webp"
          srcSet="/art/camera-512.webp 512w, /art/camera.webp 1002w"
          sizes="(max-width: 700px) 42vw, 24vw"
          decoding="async"
          onLoad={matchReflection}
          alt=""
          width="1002"
          height="815"
        />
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
        aria-label="Floppy disk · Resume"
        title="Resume"
      >
        <img
          src="/art/floppy.webp"
          srcSet="/art/floppy-440.webp 440w, /art/floppy.webp 749w"
          sizes="(max-width: 700px) 38vw, 18vw"
          decoding="async"
          onLoad={matchReflection}
          alt=""
          width="749"
          height="780"
        />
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
            srcSet="/art/cat-pcb-320.webp 320w, /art/cat-pcb.webp 794w"
            sizes="(max-width: 700px) 22vw, 10vw"
            alt=""
            onLoad={matchReflection}
            width="794"
            height="848"
            decoding="async"
          />
        </button>
      )}
    </div>
  );
}
