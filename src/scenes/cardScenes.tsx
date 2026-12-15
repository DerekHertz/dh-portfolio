import { Fragment, type ReactNode } from "react";
import type { ProjectCard } from "../content";

const dark = "#161435",
  gold = "#ffdd73",
  ice = "#8afaff",
  white = "#fffaf2",
  pink = "#ff719e",
  mint = "#87ffbf";
const ref = (name: string) => "url(#card-" + name + ")";
const metal = ref("lip"),
  ruby = ref("ruby");
const times = (count: number, draw: (index: number) => ReactNode) =>
  Array.from({ length: count }, (_, i) => (
    <Fragment key={i}>{draw(i)}</Fragment>
  ));
const rect = (
  x: number,
  y: number,
  width: number,
  height: number,
  rx: number,
  fill: string,
  stroke = "none",
  strokeWidth = 1,
) => <rect {...{ x, y, width, height, rx, fill, stroke, strokeWidth }} />;
const dot = (
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke = "none",
  strokeWidth = 1,
) => <circle {...{ cx, cy, r, fill, stroke, strokeWidth }} />;
const path = (d: string, stroke: string, strokeWidth = 2, fill = "none") => (
  <path {...{ d, fill, stroke, strokeWidth }} />
);
const g = (transform: string, children: ReactNode, opacity = 1) => (
  <g transform={transform || undefined} opacity={opacity}>
    {children}
  </g>
);
const label = (
  x: number,
  y: number,
  text: string,
  fontSize = 16,
  fill = "#fff",
  textAnchor: "start" | "middle" = "middle",
) => <text {...{ x, y, fontSize, fill, textAnchor }}>{text}</text>;
const wire = (d: string, c = ice, n = 4) => (
  <>
    {path(d, "#110f32", n + 5)}
    {path(d, c, n)}
  </>
);
const pill = (
  x: number,
  y: number,
  w: number,
  s: string,
  c = ice,
  bg = dark,
  n = 16,
) => (
  <>
    {rect(x, y, w, 34, 17, bg, c, 1.7)}
    {label(x + w / 2, y + 23, s, n, c)}
  </>
);
const sparkles = (points: number[][]) =>
  points.map(([x, y, z]) => (
    <use
      key={x}
      href="#card-spark"
      transform={`translate(${x} ${y}) scale(${z})`}
    />
  ));
function phone(x: number, y: number, r: number, color: string, id: string) {
  return g(
    `translate(${x} ${y}) rotate(${r})`,
    <>
      {rect(-57, -91, 114, 193, 22, dark, metal, 6)}
      {rect(-49, -82, 98, 172, 16, ref("glass"), color, 2)}
      {rect(-17, -77, 34, 5, 3, dark)}
      {times(3, (k) =>
        path(
          `M${-8 - 6 * k} ${-38 - 6 * k}q${8 + 6 * k} ${-8 - 6 * k} ${16 + 12 * k} 0`,
          ice,
          3,
        ),
      )}
      {dot(0, -32, 3, ice)}
      {dot(0, 22, 40, "#080d26", metal, 3)}
      {dot(0, 21, 33, "#7d172c")}
      {dot(0, 15, 32, ruby, "#ffa290", 2)}
      {path("M-22 9Q-15-13 9-7", "#fff9", 5)}
      {label(0, 22, id, 20)}
      {rect(-16, 79, 32, 4, 2, white)}
    </>,
  );
}
function rewind() {
  const skyline = times(11, (k) => {
    const top = [74, 101, 46, 79, 66, 95, 46, 67, 93, 57, 80][k];
    return (
      <>
        {rect(42 * k, top, 39, 180, 0, "#181838")}
        {times(10, (m) =>
          rect(
            k * 42 + 8 + (m % 2) * 16,
            top + 10 + Math.floor(m / 2) * 19,
            7,
            9,
            1,
            (m + k) % 3 ? "#53589a" : gold,
          ),
        )}
      </>
    );
  });
  const stage = (
    <>
      {rect(0, 0, 445, 492, 0, ref("sky"))}
      {dot(340, 52, 28, "#ffe3a3")}
      {skyline}
      {path("M0 319H445V492H0Z", "none", 0, ref("ink"))}
      {times(13, (k) => path(`M222 236L${k * 80 - 258} 492`, "#ee77945e", 2))}
      {times(7, (k) => path(`M0 ${323 + 4 * k * k}h445`, "#ffb4575c", 2))}
      {rect(34, 307, 377, 28, 6, "#582542", gold, 2)}
      {rect(48, 337, 349, 12, 3, "#171432")}
      {path("M177 312L198 265H247L269 312Z", dark, 5, metal)}
      {rect(144, 298, 157, 11, 5, metal)}
    </>
  );
  const board = (
    <>
      {rect(19, 65, 407, 231, 20, dark, metal, 5)}
      {rect(29, 75, 387, 207, 12, ref("glass"), ice, 2)}
      {pill(129, 89, 187, "ROUND 02", gold)}
      {times(47, (k) => {
        const h = 10 + Math.abs(Math.sin(k * 1.83) * Math.cos(k * 0.19)) * 73;
        return rect(47 + 7.5 * k, 175 - h / 2, 4.5, h, 2, k < 24 ? pink : ice);
      })}
      {dot(223, 175, 38, dark, white, 3)}
      {path("M213 156L241 175 213 194Z", gold, 2, gold)}
      {times(4, (k) => (
        <>
          {rect(
            44 + 91 * k,
            226,
            84,
            40,
            8,
            [ruby, "#184dbe", "#137554", "#c85621"][k],
            "#fff9",
            1.5,
          )}
          {label(86 + 91 * k, 253, ["1600", "1200", "900", "800"][k], 18)}
        </>
      ))}
    </>
  );
  return (
    <>
      {stage}
      {board}
      {g(
        "translate(223 388)",
        <>
          {times(3, (k) =>
            path(
              `M${-19 - 10 * k} ${-5 - 13 * k}Q0 ${-22 - 22 * k} ${19 + 10 * k} ${-5 - 13 * k}`,
              gold,
              5,
            ),
          )}
          {dot(0, 8, 6, gold)}
        </>,
      )}
      {phone(105, 391, 14, ice, "P1")}
      {phone(338, 391, -14, gold, "P2")}
      {sparkles([
        [35, 53, 0.75],
        [383, 295, 0.7],
        [179, 425, 0.55],
        [254, 42, 0.48],
      ])}
    </>
  );
}
function after() {
  const video = (
    <>
      {rect(23, 34, 399, 251, 18, dark, metal, 5)}
      {rect(33, 44, 379, 228, 10, "#123c50", "#99faff", 2)}
      {g("", rect(34, 45, 377, 226, 10, ref("gridlines")), 0.2)}
      {label(56, 84, "LECTURE 04", 17, ice, "start")}
      {path("M111 177H342M213 202V75", "#fff9", 2)}
      {path("M111 100Q212 295 327 88", white, 5)}
      {path("M278 150V177M214 150H278", gold, 2)}
      {dot(278, 150, 7, gold, dark, 2)}
      {label(313, 143, "f(x)", 16, gold)}
      {rect(36, 217, 373, 51, 6, dark)}
      {path("M56 231H387", "#655791", 5)}
      {path("M56 231H256", ice, 5)}
      {dot(256, 231, 8, gold)}
      {path("M58 244V257L69 251Z", ice, 1, ice)}
      {label(91, 258, "12:08 / 20:00", 14, white, "start")}
    </>
  );
  return (
    <>
      {rect(0, 0, 445, 492, 0, ref("mid"))}
      {g("", <use href="#card-screenGrid" />, 0.28)}
      {video}
      {path("M256 282Q256 310 222 310H96V339", gold, 4)}
      {g(
        "translate(27 316) rotate(-5 110 70)",
        <>
          {rect(10, 10, 224, 141, 12, "#7a82d1", dark, 4)}
          {rect(5, 5, 224, 141, 12, ice, dark, 3)}
          {rect(0, 0, 224, 141, 12, ref("paper"), dark, 3)}
          {rect(15, 18, 191, 29, 4, "#ffe878")}
          {label(110, 39, "ACTIVE RECALL", 18, dark)}
          {path("M22 72H198M22 92H164M22 112H143", "#76699f", 3)}
          {dot(190, 109, 19, "#087862")}
          {path("M181 110l7 6 11-14", white, 4)}
        </>,
      )}
      {g(
        "translate(283 314)",
        <>
          {label(65, 16, "TLA+", 19, gold)}
          {wire("M24 58H105V123H24V58", ice, 3)}
          {path("M57 51L67 58 57 65M98 89L105 99 112 89", ice, 3)}
          {times(4, (i) =>
            dot(
              [24, 105, 105, 24][i],
              i < 2 ? 58 : 123,
              14,
              i === 2 ? gold : dark,
              ice,
              3,
            ),
          )}
          {path("M105 123Q157 91 111 56", pink, 3)}
        </>,
      )}
      {sparkles([
        [22, 298, 0.65],
        [406, 28, 0.6],
        [268, 456, 0.53],
      ])}
    </>
  );
}
function parcel() {
  return (
    <>
      {path("M-127-42L0-103 127-42 0 22Z", gold, 3, "#1ae0a4")}
      {path("M-127-42V79L0 147V22Z", gold, 3, ref("sea"))}
      {path("M0 22L127-42V79L0 147Z", gold, 3, "#075349")}
      {times(5, (k) =>
        path(
          `M${-113 + k * 21} ${-11 + k * 11}l5 10-5 6-5-10zM${16 + k * 22} ${52 - k * 11}l5 6-5 10-5-6z`,
          "#bffff3",
          1.6,
        ),
      )}
      {path("M-127-19L0 46 127-19M0 46V145", dark, 3)}
      {path("M-79-66L46 0V123L77 107V-15L-49-81Z", gold, 2, ref("amber"))}
      {path("M79-66L-46 0V123L-77 107V-15L49-81Z", gold, 2, ref("amber"))}
      {times(2, (i) =>
        g(
          `scale(${i ? 1 : -1} 1)`,
          <>
            {path(
              "M0-42C-15-170-169-116-108-60Q-86-38 0-42Z",
              "#ffd764",
              3,
              ref("amber"),
            )}
            {path(
              "M-6-49C-36-111-113-98-99-73Q-87-51-6-49Z",
              "#fff9bb",
              2,
              "#a84428",
            )}
          </>,
        ),
      )}
      {dot(0, -48, 21, ref("amber"), gold, 3)}
      {rect(-25, 6, 50, 73, 25, dark, gold, 9)}
      {rect(-39, 41, 78, 65, 12, ref("amber"), dark, 4)}
      {dot(0, 65, 10, dark)}
      {path("M0 68L-5 87H5Z", dark, 3, dark)}
    </>
  );
}
function wraps() {
  const ledger = g(
    "translate(46 322) rotate(-5 174 72)",
    <>
      {rect(0, 5, 352, 149, 9, dark)}
      {rect(0, 0, 352, 145, 9, "#fff6d9", "#ffeab3", 3)}
      {label(17, 30, "RECIPIENT VIEW", 18, dark, "start")}
      {path("M16 43H334", "#b88857", 2)}
      {times(3, (k) => (
        <>
          {rect(20, 56 + 27 * k, 15, 15, 3, "none", dark, 2)}
          {path(`M52 ${64 + 27 * k}h${[101, 135, 82][k]}`, "#9d816a", 4)}
          {rect(209, 56 + 27 * k, 119, 17, 3, dark)}
        </>
      ))}
    </>,
  );
  return (
    <>
      {rect(0, 0, 445, 492, 0, ref("pine"))}
      {times(24, (j) =>
        path(
          `M222 214L${222 + Math.cos(j * 0.262) * 420} ${214 + Math.sin(j * 0.262) * 420}`,
          "#4cc38a40",
          7,
        ),
      )}
      {g("translate(220 160) scale(1.13)", parcel())}
      {ledger}
      {sparkles([
        [37, 117, 0.72],
        [395, 73, 0.85],
        [85, 266, 0.53],
        [412, 309, 0.63],
        [196, 38, 0.42],
      ])}
    </>
  );
}

function unit(
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  tint = ice,
  size = 17,
) {
  return g(
    `translate(${x} ${y})`,
    <>
      {rect(0, 6, w, h, 9, "#0a0d2b", tint, 2)}
      {rect(0, 0, w, h, 9, ref("glass"), tint, 2.7)}
      {path(`M9 6H${w - 10}`, "#fff8", 1.5)}
      {label(w / 2, h / 2 + size * 0.36, title, size, tint)}
    </>,
  );
}
function down(x: number, y: number, c = ice, rotation = 0) {
  return g(
    `translate(${x} ${y}) rotate(${rotation})`,
    path("M-7-6L0 3 7-6", c, 4),
  );
}
function queue() {
  return (
    <>
      {pill(123, 26, 199, "TCP SOCKETS", gold)}
      {times(3, (k) =>
        g(
          `translate(${86 + k * 136} 92)`,
          <>
            {wire("M0 0V37H" + (136 - k * 136) + "V61", gold, 3)}
            {rect(-33, -13, 66, 29, 6, dark, gold, 3)}
            {times(5, (j) => rect(-23 + 10 * j, -7, 6, 14, 1, gold))}
          </>,
        ),
      )}
      {unit(145, 145, 154, 46, "BOSS", gold, 20)}
      {wire("M222 197V228")}
      {down(222, 221)}
      {rect(66, 232, 312, 60, 9, ref("ink"), metal, 4)}
      {times(8, (k) =>
        rect(
          78 + k * 37,
          244,
          29,
          35,
          4,
          k < 5 ? ref("amber") : dark,
          k < 5 ? white : "#706e97",
          1.4,
        ),
      )}
      {wire("M222 294V319H90V343M222 319H354V343M222 319V343")}
      {times(3, (k) =>
        g(
          `translate(${90 + 132 * k} 0)`,
          <>
            {down(0, 337)}
            {unit(-51, 347, 102, 47, "W" + (k + 1), ice, 20)}
            {times(3, (j) => rect(-23 + j * 17, 414, 13, 11, 2, mint))}
          </>,
        ),
      )}
      {label(222, 456, "THREAD POOL", 19, white)}
    </>
  );
}
function cache() {
  return (
    <>
      {unit(40, 44, 138, 57, "PROXY", gold, 19)}
      {unit(267, 44, 138, 57, "CACHE", gold, 19)}
      {wire("M108 108V170H338V108", gold)}
      {down(338, 120, gold, 180)}
      {rect(79, 142, 284, 58, 13, dark, gold, 3)}
      {times(6, (k) =>
        g(
          `translate(${92 + k * 44} 154)`,
          <>
            {rect(0, 0, 38, 33, 5, ref("amber"))}
            {path("M2 4L19 19 36 4", dark, 2.5)}
          </>,
        ),
      )}
      {label(222, 228, "POSIX MESSAGE QUEUE", 16, gold)}
      {wire("M45 86H28V344H112M400 86H418V344H331", ice, 3)}
      {g(
        "translate(222 344)",
        <>
          {dot(0, 0, 102, ref("ink"), metal, 3)}
          {times(12, (k) =>
            g(
              `rotate(${30 * k})`,
              path(
                "M-19-90H19L13-57H-13Z",
                k < 8 ? white : ice,
                1.5,
                k < 8 ? ref("sea") : dark,
              ),
            ),
          )}
          {dot(0, 0, 47, ref("glass"), ice, 2)}
          {path("M-25 4A26 26 0 1 1 6 25M7 16L-3 25 9 33", ice, 5)}
        </>,
      )}
      {down(86, 344, ice, -90)}
      {down(358, 344, ice, 90)}
      {label(222, 470, "SHARED MEMORY", 18, ice)}
    </>
  );
}
function folder(x: number, y: number, color: string) {
  return g(
    `translate(${x} ${y})`,
    <>
      {path("M-32-23H-8L0-15H32V24H-32Z", gold, 2, "#a75c2a")}
      {path("M-33-10H34L29 24H-28Z", white, 2, color)}
      {path("M-21 0H-5", dark, 3)}
    </>,
  );
}
function dfs() {
  return (
    <>
      {pill(111, 26, 223, "gRPC STREAM", gold)}
      {wire("M69 123H374", gold, 4)}
      {times(5, (k) => (
        <>
          {rect(113 + 45 * k, 100, 32, 46, 5, ref("amber"), white, 2)}
          {path(`M${120 + k * 45} 113h17m-17 9h10`, dark, 2)}
        </>
      ))}
      {unit(28, 83, 66, 70, "C", ice, 24)}
      {unit(351, 83, 66, 70, "S", ice, 24)}
      {down(342, 123, gold, -90)}
      {wire("M59 159V183H382V159M222 183V232", ice, 3)}
      {down(227, 183, ice, 90)}
      {g(
        "translate(222 241)",
        <>
          {path("M-63 0Q0-76 63 0Q0 76-63 0Z", ice, 4, ref("glass"))}
          {dot(0, 0, 27, ref("sea"), white, 2)}
          {dot(0, 0, 15, dark)}
          {dot(8, -7, 6, white)}
        </>,
      )}
      {wire("M222 281V328H80V378M222 328H364V378M222 328V378")}
      {dot(222, 328, 7, white, dark, 2)}
      {times(3, (k) =>
        folder(80 + 142 * k, 392, k === 1 ? ref("amber") : ref("sea")),
      )}
      {label(222, 456, "inotify  /  WATCH", 19, ice)}
    </>
  );
}
function vcpu() {
  return (
    <>
      {pill(112, 26, 221, "CPU LOAD SPREAD", ice)}
      {g(
        "translate(222 222)",
        <>
          {path("M-133 0A133 133 0 0 1 133 0", dark, 47)}
          {times(33, (k) =>
            g(
              `rotate(${k * 5.625 - 90})`,
              path(
                `M0-115V-${k % 4 ? 139 : 149}`,
                k < 16 ? mint : k === 16 ? white : pink,
                6,
              ),
            ),
          )}
          {path("M-12 2L40-97 11 9Z", white, 2, gold)}
          {dot(0, 0, 22, metal, dark, 3)}
          {dot(0, 0, 10, dark)}
          {label(-78, -15, "VM", 17, mint)}
          {label(73, -15, "VM", 17, pink)}
        </>,
      )}
      {pill(91, 258, 263, "REPIN IF > 5%", gold, dark, 20)}
      {rect(37, 312, 370, 121, 13, ref("ink"), "#b69be5", 2)}
      {times(6, (k) =>
        times([1, 1, 2, 2, 3, 3][k], (j) =>
          rect(51 + 58 * k, 397 - j * 32, 49, 23, 4, ref("sea"), ice, 1.3),
        ),
      )}
      {path("M52 386H163V354H280V322H393", gold, 3)}
      {label(222, 460, "MEMORY STEPS", 18, white)}
    </>
  );
}
function node(x: number, y: number, tint: string, r = 15) {
  return (
    <>
      {dot(x, y, r + 4, dark)}
      {dot(x, y, r, ref("glass"), tint, 3)}
      {dot(x, y, r * 0.49, tint)}
    </>
  );
}
function barrier() {
  return (
    <>
      {pill(132, 27, 180, "MCS TREE", gold)}
      {wire("M222 92V125H77V184M222 125H367V184M174 125V184M270 125V184", gold)}
      {node(222, 92, gold, 18)}
      {times(4, (k) => (
        <>
          {node(77 + k * 96.5, 184, gold)}
          {down(77 + k * 96.5, 154, gold, 180)}
        </>
      ))}
      {path("M42 230H403", "#d5c8ff88", 2)}
      {pill(115, 247, 214, "TOURNAMENT", ice)}
      {wire("M63 435V383H169V435M275 435V383H381V435M116 383V323H328V383", ice)}
      {times(4, (k) => node(63 + 106 * k, 435, ice))}
      {times(2, (k) => (
        <>
          {node(116 + k * 212, 383, ice)}
          {down(116 + k * 212, 353, ice, 180)}
        </>
      ))}
      {node(222, 323, mint, 18)}
      {path("M214 323l6 6 12-14", dark, 3)}
    </>
  );
}
function asyncStore() {
  return (
    <>
      {pill(106, 28, 233, "ROUND ROBIN", gold)}
      {g(
        "translate(222 207)",
        <>
          {dot(0, 0, 113, ref("ink"), metal, 4)}
          {times(36, (k) =>
            g(
              `rotate(${k * 10})`,
              path(`M0 -100V-${k % 3 === 0 ? 85 : 94}`, k < 12 ? pink : ice, 4),
            ),
          )}
          {path("M0-77A77 77 0 0 1 66.7 38", pink, 9)}
          {path("M0 0L49-49", gold, 6)}
          {dot(0, 0, 10, metal)}
          {label(0, 42, "DEADLINE", 15, white)}
        </>,
      )}
      {times(3, (k) =>
        g(
          `translate(222 207) rotate(${120 * k})`,
          <>
            {path("M30-139A142 142 0 0 1 137 37", gold, 4)}
            {down(136, 38, gold, 14)}
          </>,
        ),
      )}
      {wire("M222 323V366H87V390M222 366H357V390M222 366V390", ice)}
      {times(3, (k) => (
        <>
          {down(87 + 135 * k, 383)}
          {unit(
            36 + 135 * k,
            391,
            102,
            51,
            "B" + (k + 1),
            k === 0 ? gold : ice,
            21,
          )}
        </>
      ))}
    </>
  );
}
function mapreduce() {
  return (
    <>
      {unit(126, 32, 192, 50, "MASTER", gold, 21)}
      {wire("M222 88V119H83V151M222 119H361V151M222 119V151", gold)}
      {times(3, (k) => (
        <>
          {down(83 + k * 139, 143, gold)}
          {unit(
            35 + 139 * k,
            153,
            96,
            49,
            "W" + (k + 1),
            k === 1 ? pink : ice,
            20,
          )}
        </>
      ))}
      {wire("M222 210V252H315", pink)}
      {down(306, 252, pink, -90)}
      {node(222, 252, pink, 16)}
      {path("M215 245l14 14m0-14-14 14", dark, 4)}
      {label(147, 257, "RETRY", 16, pink)}
      {unit(316, 230, 90, 45, "W4", mint, 18)}
      {wire(
        "M83 210V293L139 338M83 293L305 338M361 281V293L305 338M361 293L139 338",
        ice,
        3,
      )}
      {node(139, 338, ice)}
      {node(305, 338, ice)}
      {wire("M139 359V382H305V359M222 382V407", mint, 4)}
      {down(222, 400, mint)}
      {unit(139, 409, 166, 44, "REDUCE", mint, 18)}
    </>
  );
}

export const illustrations = {
  RewindRumble: rewind,
  "after-class": after,
  UnderWraps: wraps,
  "gios-file-transfer": queue,
  "gios-proxy-cache": cache,
  "gios-grpc-dfs": dfs,
  "aos-vcpu-memory": vcpu,
  "aos-barriers": barrier,
  "aos-async-grpc": asyncStore,
  "aos-mapreduce": mapreduce,
} satisfies Record<ProjectCard["id"], () => React.JSX.Element>;
