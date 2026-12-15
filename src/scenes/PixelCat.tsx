import type { cats } from "../content";
import "./pixel-cat.css";

type Name = (typeof cats)[number]["name"];

// One character per LCD pixel. Dots leave the layer underneath visible.
const coats = {
  Gojo: {
    fur: "#fffbf5",
    light: "#ffffff",
    shade: "#dedcf3",
    shadow: "#acabc9",
    point: "#908cae",
    iris: "#3487ff",
    glint: "#8aeeff",
    head: `
...###.............###
..#hpp##.........##pph#
..#pprpp##.....##pprrp#
..#prrrpph#####hppprrp#
..#prrrphhhhhhhhhprrrp#
..#pppphhfffffffhhpppp#
..#pppphffffffffffpppp#
.#pppphffffffffffffppps#
.#ppphfffffffffffffppps#
#ppppfffffhffffffffpppps#
#ppppffffhhhfffffffpppps#
#pppffffhhhhhfffffffppss#
#ffhhhhhhhhhhhhhhhhhfffs#
#fhhhhhhhhhhhhhhhhhhfffs#
.#hhhhhffffffhhhhhhhhfs#
#fhhhhfffffffffhhhhhhffs#
.##fffffffffffffffssse##
...##ssfffffffssssse##
.....###sssssssse###
........#########`,
    eyes: `
.###......###.
#wib#....#wib#
#bib#....#bib#
#igg#....#igg#
.###......###.`,
    mouth: `
..rr..
k.kk.k
.kkkk.
.krrk.
..kk..`,
  },
  Momo: {
    fur: "#c5b3c3",
    light: "#e0ccd0",
    shade: "#a595b0",
    shadow: "#776682",
    point: "#8a7795",
    iris: "#ec841c",
    glint: "#ffce4d",
    head: `
...###.............###
..#hff##.........##ffh#
..#fprff##.....##ffrpf#
..#fprrffh#####hffrrpf#
..#fpprfhhhhhhhhffrpps#
..#hffhhhhhhhhhhhfffss#
..#hhhhhhfffffffffffss#
.#hhhhhffffffffffffffss#
.#hhhhfffffffffffffffss#
#hhhhffffffffffffffffsss#
#hhhfffffffffffffffffsss#
#hhffffffffffffffffffsss#
#hhffffffffffffffffffsss#
#hfffffhhhhhfffffffffsss#
#fffffhhhhhhhfffffffssse#
.#fffffhhhhhfffffffssse#
..#ffffffffffffffsssse#
...##ssfffffffssssse##
.....###sssssssse###
........#########`,
    eyes: `
###.........###
.####.....####.
#iwb#.....#iwb#
.igg.......igg.`,
    mouth: `
.rr.
.kk.
.kk.
k..k`,
  },
  Fuji: {
    fur: "#d29161",
    light: "#ffe0ad",
    shade: "#b7744d",
    shadow: "#85503f",
    point: "#593444",
    iris: "#749839",
    glint: "#dbef6b",
    head: `
..###...............###
..#hf##...........##fh#
..#hrpf##.......##fprf#
..#hrrpff#######ffprrf#
..#hrrrpfppfppfpfprrrs#
..#frrrpfppfppfpfprrps#
..#ffpppffpfppfpffppss#
.#fffffpffpfppfpffpfsss#
.#fhhhhpffffpfffffpffss#
#ffhhhhfhffffffhhhhhffss#
#ppfhhhhhfffffhhhhhhfppp#
#ffpphhhhfffffhhhhpppsss#
#fffhhhhhhfffhhhhhhfffss#
#ppfhhhhhhhhhhhhhhhffppp#
.#fpphhhhhhhhhhhhfpppss#
.#fffhhhhhhhhhhhhfffsss#
..#fffhhhhhhhhhhffsss##
...##sfhhhhhhhfssssp#
.....###ssssssssp###
........#########`,
    eyes: `
.###......###.
#wbb#....#wbb#
#bbi#....#bbi#
#big#....#big#
.igi......igi.
..#........#..`,
    mouth: `
.rr.
.kk.
krrk
krrk
.kk.`,
  },
};

const body = `
.........##########
.......##fffffffsss##
.....##hhfffffffssss##
...##hhhhfffffffsssss#
..#hhhhfffffffffsssss#
..#hfffffffffffffsssss#
...#ssfssffffffffsssss#
....####sffffffffsssss#
.......##fffffffssssse#
........#ssssssssssee#
.........##eeeeeeee##
...........########`;

const paws = `
.........#####
...######hhfff#
..#hhhhhffffffs#
.#hhfsffsffffff#
.#sfsfsffsssss#
..###########`;

const foreleg = `
...........##
..........#hf#
....######hhfs#
..##hhhhfffffss#
.#hhfffhfffffss#
.#fffsffffffss#
..#sfsfss#####
...######`;

const eyesShut = `
.###......###.
#...#....#...#`;

const ink: Record<string, string> = {
  "#": "#181435",
  b: "#14102b",
  w: "#fff",
  r: "#ff869f",
  k: "#813448",
};

function pixels(pattern: string, name: Name) {
  const { fur, light, shade, shadow, point, iris, glint } = coats[name];
  const colors: Record<string, string> = {
    ...ink,
    f: fur,
    h: light,
    s: shade,
    e: shadow,
    p: point,
    i: iris,
    g: glint,
  };
  const paths: Record<string, string> = {};
  pattern
    .trim()
    .split("\n")
    .forEach((row, y) => {
      for (const run of row.matchAll(/([^.])\1*/g)) {
        const color = colors[run[1]];
        paths[color] =
          (paths[color] ?? "") +
          `M${run.index} ${y}h${run[0].length}v1H${run.index}Z`;
      }
    });
  return Object.entries(paths).map(([fill, d]) => (
    <path key={fill} fill={fill} d={d} />
  ));
}

export function PixelCat({ name, fed }: { name: Name; fed: boolean }) {
  const coat = coats[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="pixel-cat"
      viewBox="0 0 32 32"
      width="100%"
      height="100%"
      shapeRendering="crispEdges"
      data-cat={name}
      data-fed={fed}
      aria-hidden="true"
    >
      <g className="cat-pose">
        {name === "Gojo" && (
          <g transform="translate(23 19)">
            {pixels(
              `....###
...#fff#
...#hps#
....#pp#
....#pp#
....#pp#
...#pp#
..#ppp#
##pps#
ppss#
####`,
              name,
            )}
          </g>
        )}
        <g transform="translate(1 20)">{pixels(paws, name)}</g>
        <g transform="translate(4 19)">
          {pixels(body, name)}
          {name === "Fuji" && (
            <path
              fill={coat.point}
              d="M16 3h5v2h-3V4h-2zM17 6h5v2h-3V7h-2zM16 9h4v1h-4zM4 3h2v3H4z"
            />
          )}
        </g>
        <g className="cat-paw">
          <g transform="translate(5 21)">
            {pixels(foreleg, name)}
            {name === "Fuji" && (
              <path fill={coat.point} d="M7 3h2v3H7zM10 2h2v2h-2z" />
            )}
          </g>
        </g>
        <g transform="translate(2 1)">
          <g className="cat-head">
            {pixels(coat.head, name)}
            {name === "Momo" && (
              <path
                fill={ink["#"]}
                d="M3 7h3v1H3zM6 8h2v1H6zM14 7h4v1h-4zM13 8h1v1h-1z"
              />
            )}
            {name === "Fuji" && (
              <path
                fill={ink["#"]}
                d="M3 7h3V6h2v1H6v1H3zM13 6h2v1h3v1h-3V7h-2z"
              />
            )}
            <g
              className="cat-eyes"
              transform={name === "Momo" ? "translate(3 10)" : "translate(3 9)"}
            >
              {pixels(coat.eyes, name)}
            </g>
            <g className="cat-blink" transform="translate(3 11)">
              {pixels(eyesShut, name)}
            </g>
            <g
              transform={
                name === "Gojo" ? "translate(7 13)" : "translate(8 13)"
              }
            >
              <g className="cat-mouth">{pixels(coat.mouth, name)}</g>
            </g>
            <path
              fill={ink["#"]}
              d="M0 13h3v1H0zM1 15h2v1H1zM18 13h5v1h-5zM18 15h3v1h-3zM21 16h2v1h-2z"
              opacity=".72"
            />
            {name === "Gojo" && (
              <path fill={ink.r} d="M3 14h3v1H3zM14 14h3v1h-3z" />
            )}
          </g>
        </g>
      </g>
    </svg>
  );
}
