import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";

const oldCovers = {
  RewindRumble:
    "8c3e86ffc57d3b4c74b425ac17d2a421f37fc2b4f28c8dcff8f35f423947cb12",
  "after-class":
    "b8e655ec6eef396c59fadce531b51c57ae81ed14c00af36b2d54529c089002bb",
  UnderWraps:
    "1aba076c1fb5f1dd74750dd90cb8c0b71da5811516e583ca6777233da21bd7a2",
};

it.each(Object.entries(oldCovers))(
  "%s uses a new, metadata-free fan card with transparent corners",
  async (repo, oldHash) => {
    const bytes = readFileSync(`public/art/${repo}.webp`);
    expect(bytes.toString("latin1", 0, 4)).toBe("RIFF");
    expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    expect(bytes.toString("latin1", 8, 12)).toBe("WEBP");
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
