import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

const oldCovers = {
  RewindRumble:
    "99aa486e12694f11a76865dc4dcdc92321ebb271a1d7e8aabd63767f6dfe968c",
  "after-class":
    "7c16d65ab7c65f16b80b0ee44c80bf3180d5a65e4fc66ee90c6364b911427ebe",
  UnderWraps:
    "a724f6a36214a6eb6c9527c5418cfc0144524c2be613a14b7b4740cce8275d75",
};

it.each(Object.entries(oldCovers))(
  "%s uses a new, metadata-free fan card with transparent corners",
  async (repo, oldHash) => {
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
    expect(createHash("sha256").update(bytes).digest("hex")).not.toBe(oldHash);
  },
);
