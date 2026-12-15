import { deepStrictEqual } from "node:assert/strict";
import { editDraft } from "../src/scenes/editDraft.ts";

const alphabet = ["a", "b", "\n", "♥", "😸"];
const keys = [...alphabet, "Backspace"];
let checked = 0;

function* drafts(limit, value = "") {
  yield value;
  for (const char of alphabet) {
    if (value.length + char.length <= limit) yield* drafts(limit, value + char);
  }
}

function check(value, limit) {
  // Construct all legal cuts by walking code points, independently of the editor.
  const cuts = new Map();
  const points = [...value];
  for (let i = 0; i <= points.length; i++) {
    const left = points.slice(0, i).join("");
    cuts.set(left.length, {
      left,
      previous: points.slice(0, Math.max(0, i - 1)).join(""),
      right: points.slice(i).join(""),
    });
  }
  for (let from = 0; from <= value.length; from++) {
    for (let to = from; to <= value.length; to++) {
      const start = cuts.get(from);
      const end = cuts.get(to);
      for (const key of keys) {
        let expected = null;
        if (start && end) {
          const prefix =
            key !== "Backspace"
              ? start.left + key
              : from === to
                ? start.previous
                : start.left;
          if (prefix.length + end.right.length <= limit) {
            expected = { value: prefix + end.right, caret: prefix.length };
          }
        }
        try {
          deepStrictEqual(editDraft(value, from, to, key, limit), expected);
        } catch (error) {
          console.error("Failed edit", { value, from, to, key, limit });
          throw error;
        }
        checked++;
      }
    }
  }
}

for (let limit = 0; limit <= 6; limit++) {
  for (const value of drafts(limit)) check(value, limit);
}
for (const length of [239, 240]) check("a".repeat(length - 3) + "😸b", 240);
console.log(`Draft verification passed for ${checked} edits.`);
