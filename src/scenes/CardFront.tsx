import { memo } from "react";
import type { ProjectCard } from "../content";

export function CardBackFrame() {
  return <span className="card-rim" aria-hidden="true" />;
}

export const CardFront = memo(function CardFront({
  card,
  priority,
}: {
  card: ProjectCard;
  priority: boolean;
}) {
  return (
    <>
      <img
        className="card-plate"
        src={`/art/deck/${card.id}.webp`}
        srcSet={`/art/deck/${card.id}-360.webp 360w, /art/deck/${card.id}.webp 600w`}
        sizes="(max-width: 700px) 204px, 600px"
        style={{
          objectPosition: `50% ${((card.winCenterY - 0.344) / 0.312) * 100}%`,
        }}
        width={600}
        height={925}
        fetchPriority={priority ? "high" : "low"}
        decoding={priority ? "sync" : "async"}
        draggable={false}
        alt=""
      />
      <span className="card-rim" aria-hidden="true" />
      <span className="card-frame" aria-hidden="true" />
      <span className="card-number">
        <small>No. </small>
        {card.slotNo}
      </span>
      <span className="card-lettering">
        <small>Specified slot</small>
        <b>
          {card.artLines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </b>
      </span>
      <span
        className="card-rank"
        style={{
          backgroundImage: `linear-gradient(135deg,${card.rankColors.join(",")})`,
        }}
      >
        <small>Rank limit</small>
        {card.rank}
      </span>
      <span className="card-effect">
        <span className="card-effect-head">
          <small>Specified slot &middot; {card.stack}</small>
          <small className="card-stamp" style={{ color: card.rankColors[0] }}>
            {card.rank} &middot; DH-2001
          </small>
        </span>
        {card.effectCopy}
        <span className="card-tags">
          {card.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
          <svg
            className="card-crest"
            viewBox="-26 -28 52 52"
            aria-hidden="true"
          >
            <path
              d="M-22 -6 L-24 -26 L-8 -14 L8 -14 L24 -26 L22 -6 Q22 18 0 22 Q-22 18 -22 -6 Z"
              fill="rgba(255, 250, 240, 0.92)"
              stroke="#3a2154"
              strokeWidth="2.8"
            />
            <text
              y="4"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#3a2154"
            >
              DH
            </text>
          </svg>
        </span>
      </span>
    </>
  );
});
