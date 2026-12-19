import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

const oldCovers = new Set([
  "1276b6de2369f21ca49205f9ac31a46d69743ca0d3520697f3508955e4a7e60f",
  "7c709425a1ab5e674836695f7b808fb54904b78cccd8724044f978de14ea2bed",
  "06b7315811d95f5fe8a87c48e28d82ad56056545f5bf8d29ef6aa820887002cb",
  "99aa486e12694f11a76865dc4dcdc92321ebb271a1d7e8aabd63767f6dfe968c",
  "7c16d65ab7c65f16b80b0ee44c80bf3180d5a65e4fc66ee90c6364b911427ebe",
  "a724f6a36214a6eb6c9527c5418cfc0144524c2be613a14b7b4740cce8275d75",
  // Previous SVG covers, in product order.
  "39769e4fc68cf109b41c7c5c33e8a6588878fea34179a45139daf3ab0008cfcf",
  "e1ad4531b7da4beb040d07585a8521d7426dc0875eb74df76f6f5076b3c44d1f",
  "bc12edae4f50362bf16e988a7cba508524f74dbf06e374da5ffb8445349b68f2",
]);

it.each(["RewindRumble", "after-class", "UnderWraps"])(
  "%s uses a new, metadata-free fan card with transparent corners",
  async (repo) => {
    const bytes = readFileSync(`public/art/${repo}.webp`);
    expect(bytes.toString("latin1", 0, 4)).toBe("RIFF");
    expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    expect(bytes.toString("latin1", 8, 12)).toBe("WEBP");
    expect(bytes.toString("latin1", 12, 16)).toBe("VP8L");
    let offset = 12;
    while (offset < bytes.length) {
      const chunk = bytes.toString("latin1", offset, offset + 4);
      expect(["VP8X", "VP8 ", "VP8L", "ALPH"]).toContain(chunk);
      const size = bytes.readUInt32LE(offset + 4);
      offset += 8 + size + (size % 2);
    }
    expect(offset).toBe(bytes.length);

    const { data, info } = await sharp(bytes)
      .extractChannel("alpha")
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 529, height: 816 });
    expect(data[408 * 529 + 264]).toBe(255);
    for (const corner of [0, 528, data.length - 529, data.length - 1])
      expect(data[corner]).toBeLessThanOrEqual(1);
    expect(oldCovers).not.toContain(
      createHash("sha256").update(bytes).digest("hex"),
    );
  },
);
