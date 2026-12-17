export type Game = "runner" | "kneader" | "guard";
export type Lane = 0 | 1 | 2;

function loadHi(game: Game) {
  try {
    const saved = Number(localStorage.getItem(`dh-2001:${game}-hi`));
    if (Number.isSafeInteger(saved) && saved > 0) return saved;
  } catch {
    // Private browsing may deny even reads.
  }
  return 0;
}

const records = {
  runner: loadHi("runner"),
  kneader: loadHi("kneader"),
  guard: loadHi("guard"),
};

export function readGameHi(game: Game) {
  return records[game];
}

export function saveGameHi(game: Game, score: number) {
  if (!Number.isSafeInteger(score) || score <= records[game]) return false;
  records[game] = score;
  try {
    localStorage.setItem(`dh-2001:${game}-hi`, String(score));
  } catch {
    // The in-memory score still updates the LCD and footer.
  }
  return true;
}

export const initialDough = {
  game: "kneader" as const,
  score: 0,
  loaves: 0,
  hearts: 3,
  strokes: 0,
  elapsed: 0,
  over: false,
};
export type Dough = typeof initialDough;

export function beatMs(dough: Dough) {
  return Math.max(1100, 2400 - dough.loaves * 60);
}

// Four strokes bring the dough to the baking zone. It keeps rising until folded.
export function rise(dough: Dough) {
  return (
    dough.strokes * 20 +
    (dough.strokes === 4 ? (20 * dough.elapsed) / beatMs(dough) : 0)
  );
}
export const sweetSpot = [80, 97] as const;
export function promptLane(dough: Dough): Lane {
  if (dough.strokes === 4) return 1;
  return dough.strokes % 2 ? 2 : 0;
}

function miss(dough: Dough) {
  return {
    ...dough,
    hearts: dough.hearts - 1,
    elapsed: 0,
    strokes: 0,
    over: dough.hearts === 1,
  };
}

export function knead(dough: Dough, lane: Lane): Dough {
  if (dough.over) return lane === 1 ? initialDough : dough;
  if (lane !== promptLane(dough)) return miss(dough);
  if (lane === 1) {
    if (rise(dough) > sweetSpot[1]) return miss(dough);
    return {
      ...dough,
      elapsed: 0,
      strokes: 0,
      loaves: dough.loaves + 1,
      score: dough.score + (Math.abs(rise(dough) - 88) <= 4 ? 100 : 80),
    };
  }
  return {
    ...dough,
    elapsed: 0,
    strokes: dough.strokes + 1,
    score: dough.score + 5,
  };
}

export const fallMs = 3600;
export const initialGuard = {
  game: "guard" as const,
  score: 0,
  over: false,
  lastLane: 1 as Lane,
  facing: 1 as 1 | -1,
  swats: 0,
  next: 1500,
  spawned: 1,
  items: [{ id: 0, lane: 0, kind: "bug", progress: 0 }] as Drop[],
};
type Drop = { id: number; lane: Lane; kind: "bug" | "check"; progress: number };
export type Guard = typeof initialGuard;
export type CatGame = Dough | Guard;

export function swat(guard: Guard, lane: Lane): Guard {
  if (guard.over) return lane === 1 ? initialGuard : guard;
  const target = guard.items.find((item) => item.lane === lane);
  const facing: 1 | -1 =
    lane < guard.lastLane ? 1 : lane > guard.lastLane ? -1 : guard.facing;
  guard = { ...guard, lastLane: lane, facing, swats: guard.swats + 1 };
  if (!target) return guard;
  if (target.kind === "check") return { ...guard, over: true };
  return {
    ...guard,
    score: guard.score + 25,
    items: guard.items.filter((item) => item !== target),
  };
}

export function guardTempo(score: number) {
  return 1 + Math.min(1.5, score / 500);
}

const lanes: Lane[] = [0, 2, 1, 0, 1, 2, 0, 2, 1, 2, 0, 1];
export const stepMs = 10;

function dropItems(guard: Guard): Guard {
  const delta = stepMs * guardTempo(guard.score);
  const items = guard.items.map((item) => ({
    ...item,
    progress: item.progress + delta,
  }));
  let { score, next, spawned } = guard;
  if (items[0]?.progress >= fallMs) {
    if (items[0].kind === "bug") return { ...guard, over: true };
    items.shift();
    score += 10;
  }
  next -= delta;
  if (next <= 0) {
    items.push({
      id: spawned,
      lane: lanes[spawned % lanes.length],
      kind: [1, 4].includes(spawned % 7) ? "check" : "bug",
      progress: 0,
    });
    spawned++;
    next += 1500;
  }
  return {
    ...guard,
    items,
    next,
    spawned,
    score,
  };
}

export function advanceCatGame(game: CatGame, steps: number): CatGame {
  for (let i = 0; i < steps && !game.over; i++) {
    if (game.game === "guard") {
      game = dropItems(game);
    } else {
      game = { ...game, elapsed: game.elapsed + stepMs };
      if (rise(game) >= 100 || game.elapsed >= 2 * beatMs(game))
        game = miss(game);
    }
  }
  return game;
}
