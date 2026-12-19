import { memo } from "react";
import type { ProjectCard } from "../content";

export function CardBackFrame() {
  return <span className="card-rim" aria-hidden="true" />;
}

export const CardFront = memo(function CardFront({
  card,
}: {
  card: ProjectCard;
}) {
  return (
    <>
      <img
        className="card-plate"
        src={`/art/deck/${card.id}.webp`}
        style={{
          objectPosition: `50% ${((card.winCenterY - 0.344) / 0.312) * 100}%`,
        }}
        width={600}
        height={925}
        decoding="async"
        draggable={false}
        alt=""
      />
      <span className="card-rim" aria-hidden="true" />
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
        <small>Specified slot &middot; {card.stack}</small>
        {card.effectCopy}
        <span className="card-tags">
          {card.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
          <b>DH</b>
        </span>
      </span>
    </>
  );
});
