import { memo } from "react";
import type { ProjectCard } from "../content";
import { illustrations } from "./cardScenes";

function gradient(
  id: string,
  stops: string,
  direction: "vertical" | "diag" | "horizontal" = "vertical",
) {
  return (
    <linearGradient
      id={"card-" + id}
      x1="0"
      y1="0"
      x2={direction === "vertical" ? 0 : 1}
      y2={direction === "diag" ? 0.7 : direction === "vertical" ? 1 : 0}
    >
      {stops.split(" ").map((stop, i, all) => {
        const [color, offset] = stop.split(":");
        return (
          <stop
            key={i}
            offset={offset ?? i / (all.length - 1)}
            stopColor={"#" + color}
          />
        );
      })}
    </linearGradient>
  );
}

// Reuse a seeded tile across the deck. Extend the mesh past each edge to cover the seams.
function prism() {
  let seed = 144;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const colors = [
    "#fffdf5",
    "#c9faff",
    "#f594de",
    "#8c85e7",
    "#4ff8ff",
    "#ffe896",
    "#fffeef",
    "#685494",
    "#ffa28b",
    "#fff",
    "#80feb7",
    "#64558b",
  ];
  const mesh = Array.from({ length: 11 }, (_, i) =>
    Array.from({ length: 11 }, (_, j) => [
      Math.round(j * 22 + (i % 2) * 11 + random() * 12 - 21),
      Math.round(i * 22 + random() * 16 - 18),
    ]),
  );
  const facets: React.ReactNode[] = [];
  function shard(...points: number[][]) {
    facets.push(
      <polygon
        key={facets.length}
        points={points.join(" ")}
        fill={colors[Math.floor(random() * colors.length)]}
        fillOpacity={0.18 + random() * 0.63}
        stroke={random() > 0.25 ? "white" : "#645284"}
        strokeOpacity=".53"
        strokeWidth=".78"
      />,
    );
  }
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      const [a, b] = mesh[i].slice(j, j + 2),
        [c, d] = mesh[i + 1].slice(j, j + 2);
      if (random() < 0.42) {
        const center = [
          (a[0] + b[0] + c[0] + d[0]) / 4,
          (a[1] + b[1] + c[1] + d[1]) / 4,
        ];
        shard(a, b, center);
        shard(b, d, center);
        shard(d, c, center);
        shard(c, a, center);
      } else if (i % 2) {
        shard(a, b, c);
        shard(b, d, c);
      } else {
        shard(a, b, d);
        shard(a, d, c);
      }
    }
  return (
    <pattern
      id="card-prism"
      width="176"
      height="176"
      patternUnits="userSpaceOnUse"
    >
      {facets}
    </pattern>
  );
}
const finishes = {
  rewind: ["890d32", "ff3454", "4c082d"],
  study: ["183688", "4164ef", "0f1452"],
  gifts: ["085643", "00a777", "013330"],
  GIOS: ["83431f", "f08d32", "4e1d23"],
  AOS: ["503275", "ae6df3", "281456"],
};
const marks = {
  rewind: "M18 0H1L-16-10V11L1 0V11ZM0 0L18-11V11Z",
  study:
    "M-13-14H13Q13-5 2 0Q13 5 13 14H-13Q-13 5-2 0Q-13-5-13-14ZM-16-16H16M-16 16H16",
  gifts:
    "M-15-6H15V14H-15ZM-18-12H18V-6H-18ZM0-12V14M0-12C-23-13-6-30 0-12C24-13 6-30 0-12",
  GIOS: "M-16-11H-6L-1-6H16V13H-16ZM-15-2H15",
  AOS: "M-14-13H14V13H-14ZM-7-6H7V6H-7ZM-7-18V-13M7-18V-13M-7 18V13M7 18V13M-19-6H-14M-19 6H-14M19-6H14M19 6H14",
};
const wave = "M42 684Q100 668 178 685T337 684Q408 674 487 686";
const orbit = "M70 176C95 195 414 187 457 178Q463 175 450 175";
export const cardStock = (
  <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
    <defs>
      {gradient(
        "lip",
        "fffcef:0 8b85a9:.06 ffc9a3:.11 fffefa:.16 bcb8df:.24 74789a:.3 fff6e3:.38 bcecff:.43 747499:.53 fff4dd:.7 f9b1a6:.75 ffffff:.81 9891c8:.89 ffffff:1",
        "diag",
      )}
      {gradient(
        "holo",
        "adb5ff ffd1e7 fff9b1 99fff7 c3beff fffac6 fdaed6 99ebff b6f7d6 fff2a1 ffe7fc b5bdfa",
        "diag",
      )}
      {gradient(
        "title",
        "f9ffff:0 ffffff:.19 fff0d1:.33 e0ecff:.44 8692b0:.485 454467:.51 8ba6d5:.57 ffffff:.76 fcf2dc:.87 b2a3bc:1",
      )}
      {gradient(
        "foilEdge",
        "9ed7ee fffdf9 ff84c7 fff8ce 919dda fdffac cffafe fbb5cd 90d9ff ffffe6",
        "horizontal",
      )}
      {gradient("ruby", "ffaba7 ff4566 e70546 950232 550c35")}
      {gradient("amber", "fffec9 ffd361 f29833 ad4418 ffe785")}
      {gradient("sea", "b9ffdd 29e8c0 069a85 005769")}
      {gradient("mid", "354689 232251 101633")}
      {gradient("glass", "57549a 242762 141839 282053", "diag")}
      {gradient("ink", "372753 151532 0e1730", "diag")}
      {gradient("paper", "fffaf1 d8efff fbf4fa", "diag")}
      {gradient("sky", "101740 33388a 85447b ff9563")}
      {gradient("copper", "140f33 512039 962d29", "diag")}
      {gradient("violet", "100f34 301d66 733797", "diag")}
      {gradient("pine", "073849 076357 023331", "diag")}
      {Object.entries(finishes).map(([name, [a, b, c]]) => (
        <g key={name}>{gradient(name, [a, b, a, c, a, b].join(" "), "diag")}</g>
      ))}
      {prism()}
      <clipPath id="card-view">
        <rect width="445" height="492" rx="22" />
      </clipPath>
      <pattern
        id="card-gridlines"
        width="24"
        height="24"
        patternUnits="userSpaceOnUse"
      >
        <path d="M0 24V0H24" stroke="#b8eefc" fill="none" />
        <circle cx="1" cy="1" r="1.6" fill="white" />
      </pattern>
      <rect
        id="card-screenGrid"
        width="445"
        height="492"
        fill="url(#card-gridlines)"
      />
      <pattern
        id="card-etch"
        width="12"
        height="12"
        patternUnits="userSpaceOnUse"
      >
        <path d="M0 0L12 12M12 0L0 12" stroke="white" strokeWidth=".8" />
      </pattern>
      <path
        id="card-spark"
        d="M0-24Q1-2 19 0Q2 1 0 24Q-1 1-19 0Q-2-2 0-24Z"
        fill="white"
        stroke="#fff9ce"
        strokeWidth=".5"
      />
      <g id="card-shell" fill="none" stroke="url(#card-lip)">
        <rect
          x="2"
          y="2"
          width="525"
          height="812"
          rx="43"
          fill="#edfaff76"
          stroke="#fff9ed"
          strokeWidth="3"
        />
        <rect x="5" y="6" width="519" height="804" rx="41" strokeWidth="7" />
        <rect
          x="10"
          y="11"
          width="509"
          height="794"
          rx="37"
          stroke="#746281ad"
          strokeWidth="2"
        />
        <rect x="12" y="14" width="505" height="788" rx="38" strokeWidth="4" />
        <rect
          x="16"
          y="20"
          width="497"
          height="776"
          rx="37"
          stroke="#fff7ee"
          strokeWidth="2"
        />
        <rect x="18" y="25" width="493" height="766" rx="38" strokeWidth="5" />
        <path
          d="M9 262V55Q9 11 53 11H393M517 480V750Q518 803 469 803H250"
          stroke="#fff9eccc"
          strokeWidth="3"
        />
      </g>
      <g id="card-shine">
        {[
          [35, 216, 0.75],
          [500, 624, 0.75],
          [479, 752, 0.53],
          [168, 42, 0.37],
          [30, 674, 0.4],
          [504, 118, 0.33],
          [497, 343, 0.49],
          [285, 771, 0.48],
          [32, 424, 0.72],
          [428, 13, 0.49],
          [100, 800, 0.52],
          [457, 175, 0.58],
          [70, 177, 0.45],
        ].map(([x, y, s]) => (
          <use
            key={x}
            href="#card-spark"
            transform={`translate(${x} ${y}) scale(${s})`}
          />
        ))}
      </g>
      <g id="card-circuit">
        <use href="#card-screenGrid" opacity=".23" />
        {Array.from({ length: 7 }, (_, k) => (
          <path
            key={k}
            d={`M${9 + k * 6} 0v${26 + k * 6}l-52 52M${436 - k * 6} 492v-${26 + k * 6}l52-52`}
            fill="none"
            stroke="#ffde8840"
            strokeWidth="2"
          />
        ))}
        <rect
          x="11"
          y="11"
          width="423"
          height="470"
          rx="16"
          fill="none"
          stroke="#fffae566"
          strokeWidth="1.5"
        />
        {[
          [24, 24],
          [421, 24],
          [24, 468],
          [421, 468],
        ].map(([x, y], i) => (
          <g transform={`translate(${x} ${y})`} key={i}>
            <circle r="6" fill="url(#card-lip)" />
            <path d="M-3 2L3-2" stroke="#161435" strokeWidth="1.6" />
          </g>
        ))}
      </g>
      <clipPath id="card-strip">
        <path d={wave + "V727Q487 754 460 754H69Q42 754 42 727Z"} />
      </clipPath>
      <g id="card-waves" clipPath="url(#card-strip)">
        <rect x="40" y="664" width="450" height="100" fill="url(#card-holo)" />
        <rect
          x="40"
          y="664"
          width="450"
          height="100"
          fill="url(#card-prism)"
          opacity=".34"
        />
        {Array.from({ length: 30 }, (_, i) => (
          <path
            key={i}
            d={`M30 ${660 + i * 3}Q119 ${705 - i * 1.1} 226 ${678 + i * 2}T515 ${678 + i * 2.6}`}
            stroke={i % 3 ? "#fff9" : "#9253b477"}
            fill="none"
            strokeWidth="1.2"
          />
        ))}
        <rect
          x="48"
          y="698"
          width="432"
          height="48"
          rx="16"
          fill="#fff9ecc9"
          stroke="#fffeff"
          strokeWidth="1.4"
        />
        <path d="M237 709V735M426 709V735" stroke="#40334f" strokeWidth="1.7" />
        <path
          d="M59 715L65 709 71 715 65 721Z M59 729L65 723 71 729 65 735Z"
          fill="#161435"
        />
        <g
          transform="translate(454 722) scale(.74)"
          stroke="#161435"
          strokeWidth="3"
        >
          {[0, 90, 180, 270].map((angle) => (
            <path
              key={angle}
              transform={`rotate(${angle})`}
              d="M-9-16v-5M-3-16v-5M3-16v-5M9-16v-5"
            />
          ))}
          <rect x="-16" y="-16" width="32" height="32" rx="4" fill="none" />
          <rect x="-9" y="-9" width="18" height="18" rx="2" fill="#161435" />
        </g>
      </g>
    </defs>
  </svg>
);

// Title rows are measured in the 529 × 816 artboard. The orbit has a separate band below them.
const designs = {
  RewindRumble: {
    finish: "rewind",
    split: 6,
    widths: [277, 344],
    sizes: [50, 48],
  },
  "after-class": {
    finish: "study",
    split: 5,
    widths: [233, 286],
    sizes: [50, 48],
  },
  UnderWraps: {
    finish: "gifts",
    split: 5,
    widths: [267, 308],
    sizes: [50, 48],
  },
  "gios-file-transfer": {
    finish: "GIOS",
    split: 13,
    widths: [282, 341],
    sizes: [42, 48],
  },
  "gios-proxy-cache": { finish: "GIOS", split: 0, widths: [365], sizes: [62] },
  "gios-grpc-dfs": {
    finish: "GIOS",
    split: 16,
    widths: [282, 327],
    sizes: [38, 48],
  },
  "aos-vcpu-memory": {
    finish: "AOS",
    split: 14,
    widths: [282, 389],
    sizes: [40, 34],
  },
  "aos-barriers": {
    finish: "AOS",
    split: 7,
    widths: [271, 383],
    sizes: [50, 45],
  },
  "aos-async-grpc": {
    finish: "AOS",
    split: 5,
    widths: [246, 344],
    sizes: [50, 48],
  },
  "aos-mapreduce": { finish: "AOS", split: 0, widths: [374], sizes: [65] },
} as const satisfies Record<
  ProjectCard["id"],
  {
    finish: keyof typeof finishes;
    split: number;
    widths: readonly number[];
    sizes: readonly number[];
  }
>;
export const CardFrame = memo(function CardFrame({
  id,
  children,
}: {
  id: ProjectCard["id"];
  children?: React.ReactNode;
}) {
  const base = "url(#card-" + designs[id].finish + ")";
  return (
    <svg
      className="card-art"
      viewBox="0 0 529 816"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <use href="#card-shell" />
      <rect x="21" y="34" width="487" height="747" rx="36" fill={base} />
      <rect
        x="21"
        y="34"
        width="487"
        height="747"
        rx="36"
        fill="url(#card-prism)"
        stroke="url(#card-foilEdge)"
        strokeWidth="3"
      />
      <rect
        x="25"
        y="38"
        width="479"
        height="739"
        rx="33"
        fill="url(#card-etch)"
        opacity=".65"
        stroke="white"
        strokeWidth="1.25"
      />
      <rect
        x="41"
        y="52"
        width="447"
        height="696"
        rx="25"
        fill={base}
        stroke="#ffedc0"
        strokeWidth="2"
      />
      <rect
        x="42"
        y="53"
        width="445"
        height="690"
        rx="24"
        fill="url(#card-prism)"
        opacity=".23"
      />
      {children}
      <use href="#card-shine" />
    </svg>
  );
});

export const CardFront = memo(function CardFront({
  card,
  serial,
}: {
  card: ProjectCard;
  serial: string;
}) {
  const { finish, split, widths, sizes } = designs[card.id];
  const rows = split
    ? [card.name.slice(0, split), card.name.slice(split + 1)]
    : [card.name];
  const mark = marks[finish];
  return (
    <CardFrame id={card.id}>
      <g transform="translate(72 76) scale(.83)" fill="none">
        <path d={mark} stroke="#161435" strokeWidth="7" />
        <path d={mark} stroke="#ffdd73" strokeWidth="3.6" />
      </g>
      <rect
        x="394"
        y="57"
        width="87"
        height="27"
        rx="9"
        fill="#140c2dcb"
        stroke="#fff9"
      />
      <text
        className="card-number"
        x="437"
        y="76"
        fontSize="16"
        textAnchor="middle"
        fill="#fffaf2"
      >
        {serial}
      </text>
      <g
        className="card-lettering"
        textAnchor="middle"
        stroke="#fff8e4"
        strokeWidth="1.4"
        fill="url(#card-title)"
        paintOrder="stroke"
      >
        {rows.map((line, i) => (
          <text
            key={i}
            transform={`translate(${split && !i ? 232 : 260} ${split ? (i ? 151 : 100) : 140}) skewX(-14)`}
            fontSize={sizes[i]}
            textLength={widths[i]}
            lengthAdjust="spacingAndGlyphs"
          >
            {line}
          </text>
        ))}
      </g>
      <g className="card-orbit" fill="none">
        <path d={orbit} stroke="#ffad495c" strokeWidth="9" />
        <path d={orbit} stroke="#ffdd73" strokeWidth="4" />
        <path d={orbit} stroke="white" strokeWidth="1.6" />
      </g>
      <rect
        x="40"
        y="193"
        width="449"
        height="496"
        rx="24"
        fill="#161435"
        stroke="#ffedcb"
        strokeWidth="2"
      />
      <g
        transform="translate(42 195)"
        clipPath="url(#card-view)"
        className="card-scene"
      >
        {card.kind === "coursework" && (
          <>
            <rect
              width="445"
              height="492"
              fill={
                card.courseGroup === "GIOS"
                  ? "url(#card-copper)"
                  : "url(#card-violet)"
              }
            />
            <use href="#card-circuit" />
          </>
        )}
        {illustrations[card.id]()}
      </g>
      <rect
        x="42"
        y="195"
        width="445"
        height="492"
        rx="22"
        fill="none"
        stroke="#160c36b3"
        strokeWidth="4"
      />
      <use href="#card-waves" />
      <path d={wave} fill="none" stroke="white" strokeWidth="2" />
      <g
        className="card-tags"
        textAnchor="middle"
        fontSize="20"
        fontWeight="750"
        fill="#18142e"
      >
        {card.tags.map((tag, i) => (
          <text
            key={tag}
            x={i ? 332 : 152}
            y="729"
            textLength={Math.min(i ? 170 : 152, tag.length * 13.5)}
            lengthAdjust="spacingAndGlyphs"
          >
            {tag}
          </text>
        ))}
      </g>
    </CardFrame>
  );
});
