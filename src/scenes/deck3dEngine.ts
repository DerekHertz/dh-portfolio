import type { ProjectCard } from "../content";
import {
  CARD_WGSL,
  SHADOW_WGSL,
  CARD_GLSL_VS,
  CARD_GLSL_FS,
  SHADOW_GLSL_VS,
  SHADOW_GLSL_FS,
} from "./deck3dShaders";
import { CardFoley } from "./cardFoley";
import {
  createGreedFrontBitmap,
  createGreedBackBitmap,
  hasGreedFrames,
} from "./greedFrame";

const CARD_W = 2.14;
const CARD_H = 3.3; // exact 529:816 aspect ratio
const CARD_R = 0.145;
const CARD_HALF_D = 0.014;
const FOV_RAD = (31 * Math.PI) / 180;

type Matrix = Float32Array<ArrayBuffer>;
type Shadow = { mvp: Matrix; opacity: number };
type Draw = {
  idx: number;
  cardId: number;
  model: Matrix;
  mvp: Matrix;
  angleX: number;
  angleY: number;
  phase: number;
  eclipse: number;
  night: number;
  parallaxAmt: number;
  enamelAmt: number;
  ornateAmt: number;
  thickness: number;
  flash: number;
  hoverGlow: number;
  winCenterY: number;
  foil: readonly number[];
  camPos: number[];
};
type Flight = {
  idx: number;
  dir: number;
  startX: number;
  startY: number;
  startZ: number;
  startRy: number;
  startRz: number;
  t: number;
  landed: boolean;
};
type Layers = Record<
  "art" | "zones" | "distant" | "frame" | "back",
  ImageBitmap
>;
type Renderer = {
  resize(w: number, h: number): void;
  render(shadows: Shadow[], draws: Draw[]): void;
};
const geo = buildCardGeometry();
const shadowGeo = buildShadowQuad();
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// --- Column-major 4x4 matrix math ---
function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Mul(a: Matrix, b: Matrix, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4],
      b1 = b[c * 4 + 1],
      b2 = b[c * 4 + 2],
      b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4Perspective(
  fov: number,
  aspect: number,
  near: number,
  far: number,
  zeroToOne: boolean,
) {
  const f = 1 / Math.tan(fov / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[11] = -1;
  if (zeroToOne) {
    m[10] = far / (near - far);
    m[14] = (far * near) / (near - far);
  } else {
    m[10] = (far + near) / (near - far);
    m[14] = (2 * far * near) / (near - far);
  }
  return m;
}

function mat4LookAt(eye: number[], target: number[], up: number[]) {
  let zx = eye[0] - target[0],
    zy = eye[1] - target[1],
    zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx;
  m[1] = yx;
  m[2] = zx;
  m[3] = 0;
  m[4] = xy;
  m[5] = yy;
  m[6] = zy;
  m[7] = 0;
  m[8] = xz;
  m[9] = yz;
  m[10] = zz;
  m[11] = 0;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[15] = 1;
  return m;
}

// T * Rx(rx) * Ry(ry) * Rz(rz) * S(scale)
// Applying Rx outside Ry keeps flipped (Ry = PI) and unflipped cards strictly parallel under vertical tilt.
function mat4Compose(
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
  out = new Float32Array(16),
) {
  const cx = Math.cos(rx),
    sxr = Math.sin(rx);
  const cy = Math.cos(ry),
    syr = Math.sin(ry);
  const cz = Math.cos(rz),
    szr = Math.sin(rz);

  // R = Rx * Ry * Rz
  const r00 = cy * cz;
  const r01 = -cy * szr;
  const r02 = syr;
  const r10 = cx * szr + sxr * syr * cz;
  const r11 = cx * cz - sxr * syr * szr;
  const r12 = -sxr * cy;
  const r20 = sxr * szr - cx * syr * cz;
  const r21 = sxr * cz + cx * syr * szr;
  const r22 = cx * cy;

  out[0] = r00 * sx;
  out[1] = r10 * sx;
  out[2] = r20 * sx;
  out[3] = 0;
  out[4] = r01 * sy;
  out[5] = r11 * sy;
  out[6] = r21 * sy;
  out[7] = 0;
  out[8] = r02 * sz;
  out[9] = r12 * sz;
  out[10] = r22 * sz;
  out[11] = 0;
  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
  return out;
}

// Extruded rounded-rectangle 3D card slab (pos3, norm3, uv2, faceId1 = 9 floats/vert)
function buildCardGeometry(
  w = CARD_W,
  h = CARD_H,
  r = CARD_R,
  halfD = CARD_HALF_D,
  segs = 12,
) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const corners = [
    { cx: hw - r, cy: hh - r, a0: 0 },
    { cx: -hw + r, cy: hh - r, a0: Math.PI * 0.5 },
    { cx: -hw + r, cy: -hh + r, a0: Math.PI },
    { cx: hw - r, cy: -hh + r, a0: Math.PI * 1.5 },
  ];
  const ring = [];
  for (const c of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = c.a0 + (Math.PI * 0.5 * i) / segs;
      const nx = Math.cos(a),
        ny = Math.sin(a);
      ring.push({ x: c.cx + nx * r, y: c.cy + ny * r, nx, ny });
    }
  }
  const n = ring.length;
  const verts: number[] = [];
  const idx = [];
  const pushV = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    fid: number,
  ) => {
    verts.push(x, y, z, nx, ny, nz, u, v, fid);
    return verts.length / 9 - 1;
  };

  // Front face (+z, faceId = 0)
  const fc = pushV(0, 0, halfD, 0, 0, 1, 0.5, 0.5, 0);
  const fStart = verts.length / 9;
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    pushV(p.x, p.y, halfD, 0, 0, 1, p.x / w + 0.5, 0.5 - p.y / h, 0);
  }
  for (let i = 0; i < n; i++) {
    idx.push(fc, fStart + i, fStart + ((i + 1) % n));
  }

  // Back face (-z, faceId = 1), UV mirrored horizontally so text/crest reads correctly after 180deg Y flip
  const bc = pushV(0, 0, -halfD, 0, 0, -1, 0.5, 0.5, 1);
  const bStart = verts.length / 9;
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    pushV(p.x, p.y, -halfD, 0, 0, -1, 0.5 - p.x / w, 0.5 - p.y / h, 1);
  }
  for (let i = 0; i < n; i++) {
    idx.push(bc, bStart + ((i + 1) % n), bStart + i);
  }

  // Extruded metallic rim strip (faceId = 2) with exact outward CCW winding
  let arc = 0;
  const eStart = verts.length / 9;
  for (let i = 0; i <= n; i++) {
    const p = ring[i % n];
    if (i > 0) {
      const prev = ring[i - 1];
      arc += Math.hypot(p.x - prev.x, p.y - prev.y);
    }
    const u = arc * 0.25;
    pushV(p.x, p.y, halfD, p.nx, p.ny, 0, u, 0, 2);
    pushV(p.x, p.y, -halfD, p.nx, p.ny, 0, u, 1, 2);
  }
  for (let i = 0; i < n; i++) {
    const a = eStart + i * 2;
    const b = a + 1;
    const c = a + 3;
    const d = a + 2;
    idx.push(a, b, c, a, c, d);
  }

  return {
    vertices: new Float32Array(verts),
    indices: new Uint16Array(idx),
  };
}

function buildShadowQuad() {
  const vertices = new Float32Array([
    -2.1, -0.38, 0, 0, 1, 2.1, -0.38, 0, 1, 1, 2.1, 0.38, 0, 1, 0, -2.1, 0.38,
    0, 0, 0,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  return { vertices, indices };
}

// Downloads can outlive a stage. Only decoded bitmaps belong to its device.
const blobCache = new Map<string, Promise<Blob>>();

async function download(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return res.blob();
}

function fetchBlob(url: string) {
  const cached = blobCache.get(url);
  if (cached) return cached;
  const pending = download(url).catch((error) => {
    blobCache.delete(url);
    throw error;
  });
  blobCache.set(url, pending);
  return pending;
}

function textureUrls(card: ProjectCard) {
  const base = "/art/deck/" + card.id;
  return [base + ".webp", base + "-distant.webp", base + "-zones.webp"];
}

export function warmDeckBlobs(cards: readonly ProjectCard[]) {
  for (const card of cards)
    for (const url of textureUrls(card))
      void fetchBlob(url).catch(() => undefined);
}

async function loadBitmap(url: string, signal: AbortSignal) {
  const blob = await fetchBlob(url);
  signal.throwIfAborted();
  return await createImageBitmap(blob, {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
}

type WebGpuShared = Awaited<ReturnType<typeof prepareWebGpu>> & {
  lost: AbortSignal;
};

async function prepareWebGpu(dev: GPUDevice, format: GPUTextureFormat) {
  const mkBuf = (data: Float32Array | Uint16Array, usage: number) => {
    const b = dev.createBuffer({
      size: (data.byteLength + 3) & ~3,
      usage,
      mappedAtCreation: true,
    });
    new Uint8Array(b.getMappedRange()).set(
      new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    );
    b.unmap();
    return b;
  };

  const cardVB = mkBuf(geo.vertices, GPUBufferUsage.VERTEX);
  const cardIB = mkBuf(geo.indices, GPUBufferUsage.INDEX);
  const shadowVB = mkBuf(shadowGeo.vertices, GPUBufferUsage.VERTEX);
  const shadowIB = mkBuf(shadowGeo.indices, GPUBufferUsage.INDEX);

  const sampler = dev.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });

  const cardMod = dev.createShaderModule({ code: CARD_WGSL });
  const shadowMod = dev.createShaderModule({ code: SHADOW_WGSL });

  const card = dev.createRenderPipelineAsync({
    layout: "auto",
    vertex: {
      module: cardMod,
      entryPoint: "vsMain",
      buffers: [
        {
          arrayStride: 36,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x3" },
            { shaderLocation: 2, offset: 24, format: "float32x2" },
            { shaderLocation: 3, offset: 32, format: "float32" },
          ],
        },
      ],
    },
    fragment: {
      module: cardMod,
      entryPoint: "fsMain",
      targets: [{ format: format }],
    },
    primitive: {
      topology: "triangle-list",
      cullMode: "back",
      frontFace: "ccw",
    },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });

  const shadow = dev.createRenderPipelineAsync({
    layout: "auto",
    vertex: {
      module: shadowMod,
      entryPoint: "vsMain",
      buffers: [
        {
          arrayStride: 20,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x2" },
          ],
        },
      ],
    },
    fragment: {
      module: shadowMod,
      entryPoint: "fsMain",
      targets: [
        {
          format: format,
          blend: {
            color: {
              srcFactor: "one",
              dstFactor: "one-minus-src-alpha",
              operation: "add",
            },
            alpha: {
              srcFactor: "one",
              dstFactor: "one-minus-src-alpha",
              operation: "add",
            },
          },
        },
      ],
    },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: false,
      depthCompare: "always",
    },
  });

  const [cardPipeline, shadowPipeline] = await Promise.all([card, shadow]);
  return {
    device: dev,
    format,
    cardPipeline,
    shadowPipeline,
    cardVB,
    cardIB,
    shadowVB,
    shadowIB,
    sampler,
  };
}

// Share only immutable geometry and pipelines. Each stage owns its canvas,
// uniforms and textures, and detaches its loss listener when it unmounts.
let cached: { gpu: GPU; pending: Promise<WebGpuShared | null> } | undefined;

export function acquireWebGpu() {
  const gpu = navigator.gpu;
  if (cached && cached.gpu === gpu) return cached.pending;
  const invalidate = () => {
    if (cached?.pending === pending) cached = undefined;
  };
  const pending = (async () => {
    const adapter =
      (await gpu.requestAdapter({ powerPreference: "low-power" })) ??
      (await gpu.requestAdapter());
    if (!adapter) {
      invalidate();
      return null;
    }
    const device = await adapter.requestDevice();
    const lost = new AbortController();
    void device.lost.then(() => {
      invalidate();
      lost.abort();
    });
    try {
      const resources = await prepareWebGpu(
        device,
        gpu.getPreferredCanvasFormat(),
      );
      lost.signal.throwIfAborted();
      return { ...resources, lost: lost.signal };
    } catch (error) {
      device.destroy();
      throw error;
    }
  })();
  cached = { gpu, pending };
  void pending.catch(invalidate);
  return pending;
}

export function warmDeckStage() {
  if (
    !navigator.gpu ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    (document as Document & { activeViewTransition?: ViewTransition | null })
      .activeViewTransition
  )
    return;
  void acquireWebGpu().catch(() => undefined);
}

function webGpu(
  canvas: HTMLCanvasElement,
  shared: WebGpuShared,
  cards: Layers[],
  signal: AbortSignal,
): Renderer {
  const {
    device: dev,
    format,
    cardPipeline,
    shadowPipeline,
    cardVB,
    cardIB,
    shadowVB,
    shadowIB,
    sampler,
  } = shared;
  const ctx = canvas.getContext("webgpu") as GPUCanvasContext | null;
  if (!ctx) throw new Error("No WebGPU surface");
  ctx.configure({ device: dev, format, alphaMode: "premultiplied" });

  const ownedTextures: GPUTexture[] = [];
  const ownedBuffers: GPUBuffer[] = [];

  let depthTex: GPUTexture;
  signal.addEventListener(
    "abort",
    () => {
      depthTex?.destroy();
      for (const tex of ownedTextures) tex.destroy();
      for (const buf of ownedBuffers) buf.destroy();
      ctx.unconfigure();
    },
    { once: true },
  );

  const uploadTex = (bmp: ImageBitmap) => {
    const tex = dev.createTexture({
      size: [bmp.width, bmp.height, 1],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    ownedTextures.push(tex);
    dev.queue.copyExternalImageToTexture({ source: bmp }, { texture: tex }, [
      bmp.width,
      bmp.height,
    ]);
    return tex;
  };

  const cardRes = cards.map((c) => {
    const ub = dev.createBuffer({
      size: 256,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    ownedBuffers.push(ub);
    const artTex = uploadTex(c.art);
    const distTex = uploadTex(c.distant);
    const zoneTex = uploadTex(c.zones);
    const frameTex = uploadTex(c.frame);
    const backTex = uploadTex(c.back);
    const bg = dev.createBindGroup({
      layout: cardPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: ub } },
        { binding: 1, resource: sampler },
        { binding: 2, resource: artTex.createView() },
        { binding: 3, resource: distTex.createView() },
        { binding: 4, resource: zoneTex.createView() },
        { binding: 5, resource: frameTex.createView() },
        { binding: 6, resource: backTex.createView() },
      ],
    });
    return { ub, bg, data: new Float32Array(64) };
  });

  const shadowRes = [0, 1].map(() => {
    const ub = dev.createBuffer({
      size: 80,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    ownedBuffers.push(ub);
    const bg = dev.createBindGroup({
      layout: shadowPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: ub } }],
    });
    return { ub, bg, data: new Float32Array(20) };
  });

  return {
    resize(w: number, h: number) {
      if (canvas.width !== w || canvas.height !== h || !depthTex) {
        canvas.width = w;
        canvas.height = h;
        depthTex?.destroy();
        depthTex = dev.createTexture({
          size: [w, h, 1],
          format: "depth24plus",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
      }
    },
    render(shadows, cardDraws) {
      const encoder = dev.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: ctx.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: "clear",
            storeOp: "store",
          },
        ],
        depthStencilAttachment: {
          view: depthTex.createView(),
          depthClearValue: 1.0,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        },
      });

      pass.setPipeline(shadowPipeline);
      pass.setVertexBuffer(0, shadowVB);
      pass.setIndexBuffer(shadowIB, "uint16");
      for (let i = 0; i < shadows.length; i++) {
        const s = shadows[i];
        if (s.opacity <= 0.002) continue;
        const res = shadowRes[i];
        res.data.set(s.mvp, 0);
        res.data[16] = s.opacity;
        dev.queue.writeBuffer(res.ub, 0, res.data);
        pass.setBindGroup(0, res.bg);
        pass.drawIndexed(shadowGeo.indices.length);
      }

      pass.setPipeline(cardPipeline);
      pass.setVertexBuffer(0, cardVB);
      pass.setIndexBuffer(cardIB, "uint16");
      for (const d of cardDraws) {
        const res = cardRes[d.idx];
        const u = res.data;
        u.set(d.mvp, 0);
        u.set(d.model, 16);
        u[32] = d.angleX;
        u[33] = d.angleY;
        u[34] = d.phase;
        u[35] = d.eclipse;
        u[36] = d.cardId;
        u[37] = d.night;
        u[38] = d.parallaxAmt;
        u[39] = d.enamelAmt;
        u[40] = d.thickness;
        u[41] = d.flash;
        u[42] = d.hoverGlow;
        u[43] = d.winCenterY;
        u[44] = d.foil[0];
        u[45] = d.foil[1];
        u[46] = d.foil[2];
        u[47] = d.ornateAmt;
        u[48] = d.camPos[0];
        u[49] = d.camPos[1];
        u[50] = d.camPos[2];
        u[51] = 1;
        dev.queue.writeBuffer(res.ub, 0, u);
        pass.setBindGroup(0, res.bg);
        pass.drawIndexed(geo.indices.length);
      }

      pass.end();
      dev.queue.submit([encoder.finish()]);
    },
  };
}

async function prepareWebGlPrograms(
  gl: WebGL2RenderingContext,
  signal: AbortSignal,
) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  function link(vs: string, fs: string) {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    return program;
  }

  const cardProg = link(CARD_GLSL_VS, CARD_GLSL_FS);
  const shadowProg = link(SHADOW_GLSL_VS, SHADOW_GLSL_FS);
  for (const program of [cardProg, shadowProg]) {
    // LINK_STATUS and COMPILE_STATUS can both block until compilation ends.
    while (
      parallel &&
      !gl.isContextLost() &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
    ) {
      await new Promise(requestAnimationFrame);
      signal.throwIfAborted();
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Program link failed");
    }
  }
  return { cardProg, shadowProg };
}

function webGl(
  gl: WebGL2RenderingContext,
  { cardProg, shadowProg }: Awaited<ReturnType<typeof prepareWebGlPrograms>>,
  cards: Layers[],
): Renderer {
  const cardVao = gl.createVertexArray();
  gl.bindVertexArray(cardVao);
  const cvb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cvb);
  gl.bufferData(gl.ARRAY_BUFFER, geo.vertices, gl.STATIC_DRAW);
  const cib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);

  const shadowVao = gl.createVertexArray();
  gl.bindVertexArray(shadowVao);
  const svb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, svb);
  gl.bufferData(gl.ARRAY_BUFFER, shadowGeo.vertices, gl.STATIC_DRAW);
  const sib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shadowGeo.indices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  gl.bindVertexArray(null);

  const upload = (bmp: ImageBitmap) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  const textures = cards.map((c) => ({
    art: upload(c.art),
    distant: upload(c.distant),
    zones: upload(c.zones),
    frame: upload(c.frame),
    back: upload(c.back),
  }));

  const uCard: Record<string, WebGLUniformLocation | null> = {};
  for (const n of [
    "uMvp",
    "uModel",
    "uThickness",
    "uArtTex",
    "uDistantTex",
    "uZonesTex",
    "uFrameTex",
    "uBackTex",
    "uAngle",
    "uPhase",
    "uEclipse",
    "uCardId",
    "uNight",
    "uParallaxAmt",
    "uEnamelAmt",
    "uFlash",
    "uHoverGlow",
    "uWinCenterY",
    "uFoilColor",
    "uOrnateAmt",
    "uCamPos",
  ]) {
    uCard[n] = gl.getUniformLocation(cardProg, n);
  }
  const uShadow = {
    uMvp: gl.getUniformLocation(shadowProg, "uMvp"),
    uOpacity: gl.getUniformLocation(shadowProg, "uOpacity"),
  };
  const canvas = gl.canvas;
  return {
    resize(w, h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    },
    render(shadows, cardDraws) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(shadowProg);
      gl.bindVertexArray(shadowVao);
      for (const s of shadows) {
        if (s.opacity <= 0.002) continue;
        gl.uniformMatrix4fv(uShadow.uMvp, false, s.mvp);
        gl.uniform1f(uShadow.uOpacity, s.opacity);
        gl.drawElements(
          gl.TRIANGLES,
          shadowGeo.indices.length,
          gl.UNSIGNED_SHORT,
          0,
        );
      }

      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.frontFace(gl.CCW);

      gl.useProgram(cardProg);
      gl.bindVertexArray(cardVao);
      gl.uniform1i(uCard.uArtTex, 0);
      gl.uniform1i(uCard.uDistantTex, 1);
      gl.uniform1i(uCard.uZonesTex, 2);
      gl.uniform1i(uCard.uFrameTex, 3);
      gl.uniform1i(uCard.uBackTex, 4);

      for (const d of cardDraws) {
        const tex = textures[d.idx];
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex.art);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tex.distant);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tex.zones);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, tex.frame);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, tex.back);
        gl.uniformMatrix4fv(uCard.uMvp, false, d.mvp);
        gl.uniformMatrix4fv(uCard.uModel, false, d.model);
        gl.uniform1f(uCard.uThickness, d.thickness);
        gl.uniform2f(uCard.uAngle, d.angleX, d.angleY);
        gl.uniform1f(uCard.uPhase, d.phase);
        gl.uniform1f(uCard.uEclipse, d.eclipse);
        gl.uniform1f(uCard.uCardId, d.cardId);
        gl.uniform1f(uCard.uNight, d.night);
        gl.uniform1f(uCard.uParallaxAmt, d.parallaxAmt);
        gl.uniform1f(uCard.uEnamelAmt, d.enamelAmt);
        gl.uniform1f(uCard.uFlash, d.flash);
        gl.uniform1f(uCard.uHoverGlow, d.hoverGlow);
        gl.uniform1f(uCard.uWinCenterY, d.winCenterY);
        gl.uniform1f(uCard.uOrnateAmt, d.ornateAmt);
        gl.uniform3f(uCard.uFoilColor, d.foil[0], d.foil[1], d.foil[2]);
        gl.uniform3f(uCard.uCamPos, d.camPos[0], d.camPos[1], d.camPos[2]);
        gl.drawElements(gl.TRIANGLES, geo.indices.length, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}

export type Selection = {
  selected: number;
  flipped: boolean;
  inspecting: boolean;
};
export async function createStack(
  canvas: HTMLCanvasElement,
  deck: HTMLElement,
  cards: readonly ProjectCard[],
  shared: WebGpuShared | null,
  signal: AbortSignal,
  current: () => Selection,
  change: (selection: Selection) => void,
  ready: () => void,
) {
  const gl = shared
    ? null
    : canvas.getContext("webgl2", {
        powerPreference: "low-power",
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        depth: true,
      });
  if (!shared && !gl) throw new Error("3D unavailable");
  signal.addEventListener(
    "abort",
    () => gl?.getExtension("WEBGL_lose_context")?.loseContext(),
    { once: true },
  );
  const bitmaps: ImageBitmap[] = [];
  async function track(source: Promise<ImageBitmap>) {
    const image = await source;
    if (signal.aborted) {
      image.close();
      signal.throwIfAborted();
    }
    bitmaps.push(image);
    return image;
  }
  async function loadLayers() {
    await document.fonts.ready;
    signal.throwIfAborted();
    const layers: Layers[] = [];
    for (const card of cards) {
      if (!hasGreedFrames(card)) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      const [artUrl, distantUrl, zonesUrl] = textureUrls(card);
      const [art, distant, zones, frame, back] = await Promise.all([
        track(loadBitmap(artUrl, signal)),
        track(loadBitmap(distantUrl, signal)),
        track(loadBitmap(zonesUrl, signal)),
        track(createGreedFrontBitmap(card)),
        track(createGreedBackBitmap(card)),
      ]);
      layers.push({ art, distant, zones, frame, back });
    }
    return layers;
  }

  let backend: Renderer;
  try {
    const [layers, programs] = await Promise.all([
      loadLayers(),
      gl && prepareWebGlPrograms(gl, signal),
    ]);
    signal.throwIfAborted();
    backend = shared
      ? webGpu(canvas, shared, layers, signal)
      : webGl(gl!, programs!, layers);
  } finally {
    for (const image of bitmaps) image.close();
  }
  signal.throwIfAborted();
  const foley = new CardFoley();
  const N = cards.length;
  const initial = current();
  const sim = {
    time: 0,
    topIdx: initial.selected,
    flipped: initial.flipped,
    flipAngle: initial.flipped ? Math.PI : 0,
    flipLift: 0,
    inspecting: initial.inspecting,
    inspectAmt: 0,
    inspectDragX: 0,
    inspectDragY: 0,
    inspectRotX: 0,
    inspectRotY: 0,
    pointerX: 0,
    pointerY: 0,
    tiltX: 0,
    tiltY: 0,
    hovering: false,
    hoverGlow: 0,
    swipeX: 0,
    swipeY: 0,
    swipeTargetX: 0,
    swipeTargetY: 0,
    swipeVelX: 0,
    dragMode: null as null | "stack" | "inspect-orbit",
    dragStartX: 0,
    dragStartY: 0,
    lastMoveX: 0,
    lastMoveT: 0,
    downT: 0,
    movedPx: 0,
    holdTriggered: false,
    groupX: 0,
    flying: [] as Flight[],
    flash: 0,
    night: 1,

    parallaxAmt: 1.0,
    enamelAmt: 1.0,
    thickness: 1.0,
    flickSpeed: 1.0,
  };

  function emit() {
    change({
      selected: sim.topIdx,
      flipped: sim.flipped,
      inspecting: sim.inspecting,
    });
  }
  function swipe(dir: number, delta: number) {
    if (sim.inspecting) {
      sim.inspecting = false;
      foley.dropBackSoft();
    }
    const prevIdx = sim.topIdx;
    const wasFlipped = sim.flipped;
    const nextIdx = (sim.topIdx + delta + N) % N;
    const s = dir >= 0 ? 1 : -1;
    const r = Math.abs(sim.swipeX);
    const bankY = sim.swipeX * 0.135;
    const liftZ =
      Math.abs(Math.sin(bankY)) * 0.72 +
      Math.min(0.45, r * 0.18) +
      smoothstep(0.02, 0.25, r) * 0.12;

    sim.flying = sim.flying.filter(
      (f) => f.idx !== prevIdx && f.idx !== nextIdx,
    );
    sim.flying.push({
      idx: prevIdx,
      dir: s,
      startX: sim.swipeX,
      startY: 0.02 + sim.swipeY - r * 0.04,
      startZ: 0.42 + liftZ,
      startRz: -sim.swipeX * 0.085,
      startRy: bankY + (wasFlipped ? Math.PI : 0),
      t: 0,
      landed: false,
    });

    sim.topIdx = nextIdx;
    sim.flipped = false;
    sim.flipAngle = 0;
    sim.swipeX = 0;
    sim.swipeY = 0;
    sim.swipeTargetX = 0;
    sim.swipeTargetY = 0;
    sim.swipeVelX = 0;
    sim.flash = 0.85;
    foley.cardFlick(s);
  }

  function setInspect(on: boolean) {
    if (on === sim.inspecting) return;
    sim.inspecting = on;
    sim.inspectDragX = 0;
    sim.inspectDragY = 0;
    if (on) {
      sim.swipeX = sim.swipeY = sim.swipeTargetX = sim.swipeTargetY = 0;
      foley.inspectPop();
    } else {
      foley.dropBackSoft();
    }
  }

  function toggleFlip() {
    sim.flipped = !sim.flipped;
    sim.flash = 0.75;
    foley.flipWhoosh();
  }

  let suppressClick = false;
  let pointer: number | null = null;
  function toNDC(e: PointerEvent) {
    const r = deck.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1,
      y: -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1),
    };
  }

  deck.addEventListener(
    "pointerdown",
    (e) => {
      suppressClick = false;
      if ((e.target as Element).closest("a, .card-back button, .inspect-key"))
        return;
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;

      const ndc = toNDC(e);
      sim.pointerX = ndc.x;
      sim.pointerY = ndc.y;
      sim.dragStartX = e.clientX;
      sim.dragStartY = e.clientY;
      sim.lastMoveX = e.clientX;
      sim.lastMoveT = performance.now();
      sim.downT = sim.lastMoveT;
      sim.movedPx = 0;
      sim.swipeVelX = 0;
      sim.holdTriggered = false;
      sim.dragMode = sim.inspecting ? "inspect-orbit" : "stack";
      deck.classList.add("grabbing");
      (e.target as Element).setPointerCapture(e.pointerId);
    },
    { signal },
  );

  deck.addEventListener(
    "pointermove",
    (e) => {
      if (!e.isPrimary) return;
      const ndc = toNDC(e);
      sim.pointerX = ndc.x;
      sim.pointerY = ndc.y;
      sim.hovering = true;

      if (!sim.dragMode) return;
      const dx = e.clientX - sim.dragStartX;
      const dy = e.clientY - sim.dragStartY;
      sim.movedPx = Math.max(sim.movedPx, Math.hypot(dx, dy));

      if (sim.dragMode === "inspect-orbit") {
        sim.inspectDragX = clamp(dx / 155, -1.15, 1.15);
        sim.inspectDragY = clamp(-dy / 155, -0.95, 0.95);
        return;
      }

      const now = performance.now();
      const dt = Math.max(8, now - sim.lastMoveT) / 1000;
      const vx = (e.clientX - sim.lastMoveX) / dt;
      sim.swipeVelX = lerp(sim.swipeVelX, vx, 0.45);
      sim.lastMoveX = e.clientX;
      sim.lastMoveT = now;

      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      sim.swipeTargetX = clamp(dx / 122, -3.2, 3.2);
      sim.swipeTargetY = clamp(-dy / 260, -0.65, 0.65);
    },
    { signal },
  );

  function endDrag(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    if (!sim.dragMode) return;
    const mode = sim.dragMode;
    sim.dragMode = null;
    deck.classList.remove("grabbing");
    const isTap =
      e.type === "pointerup" && sim.movedPx < 12 && !sim.holdTriggered;

    suppressClick = !isTap || mode === "inspect-orbit";
    if (mode === "inspect-orbit") {
      if (isTap) {
        setInspect(false);
        emit();
      }
      sim.holdTriggered = false;
      return;
    }

    const dragDist = Math.abs(sim.swipeTargetX * 122);
    const fastFlick = Math.abs(sim.swipeVelX) > 400 && dragDist > 24;
    if (e.type === "pointerup" && (dragDist > 64 || fastFlick)) {
      const dir =
        (sim.swipeTargetX !== 0 ? sim.swipeTargetX : sim.swipeVelX) >= 0
          ? 1
          : -1;
      swipe(dir, dir > 0 ? -1 : 1);
      emit();
    } else {
      sim.swipeTargetX = 0;
      sim.swipeTargetY = 0;
    }
  }
  deck.addEventListener("pointerup", endDrag, { signal });
  deck.addEventListener("pointercancel", endDrag, { signal });
  deck.addEventListener(
    "pointerleave",
    () => {
      sim.hovering = false;
      if (!sim.dragMode) {
        sim.pointerX = 0;
        sim.pointerY = 0;
      }
    },
    { signal },
  );
  deck.addEventListener(
    "click",
    (e) => {
      if (suppressClick && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppressClick = false;
    },
    { capture: true, signal },
  );

  let width = 1,
    height = 1,
    proj = mat4Identity(),
    view = mat4Identity(),
    vp = mat4Identity();
  let camPos = [0, 0.05, 8.8];

  let dpr = 1;
  let frameLimit = 1;
  let cardW = 0,
    cardH = 0,
    cx0 = 0,
    cy0 = 0;
  let lastMatrix = "";
  function resize() {
    const r = canvas.getBoundingClientRect();
    const card =
      deck.querySelector('.trading-card[data-offset="0"]') ??
      deck.querySelector(".trading-card");
    if (card) {
      const rect = card.getBoundingClientRect();
      cardW = rect.width;
      cardH = rect.height;
      cx0 = r.left + r.width / 2 - rect.left;
      cy0 = r.top + r.height / 2 - rect.top;
    }
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    // The canvas extends beyond the deck for lateral flights and split shadows.
    frameLimit = Math.min(816 / (2 * 529), deck.clientHeight / height);
    backend.resize(w, h);
    const aspect = width / height;
    camPos = [0, 0.05, Math.max(8.2, 5.25 / aspect)];
    proj = mat4Perspective(FOV_RAD, aspect, 0.1, 45, !!shared);
    view = mat4LookAt(camPos, [0, 0, 0], [0, 1, 0]);
    vp = mat4Mul(proj, view);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  ro.observe(deck);
  const topCard = deck.querySelector('.trading-card[data-offset="0"]');
  if (topCard) ro.observe(topCard);

  // Compose CSS pixels -> mirrored back plane -> clip space -> card-local pixels.
  // Keep the clip w row so CSS performs the same perspective divide as the GPU.
  function projectBack(m: Matrix) {
    if (cardW <= 1 || cardH <= 1) return;
    const sx = -CARD_W / cardW,
      sy = -CARD_H / cardH;
    const ox = CARD_W / 2,
      oy = CARD_H / 2,
      oz = -CARD_HALF_D * sim.thickness;
    const hw = width / 2,
      hh = height / 2;
    const x = m[0] * ox + m[4] * oy + m[8] * oz + m[12];
    const y = m[1] * ox + m[5] * oy + m[9] * oz + m[13];
    const w = m[3] * ox + m[7] * oy + m[11] * oz + m[15];
    if (w <= 0.1) return;
    const inv = 1 / w;
    const values = [
      (hw * m[0] + cx0 * m[3]) * sx * inv,
      (-hh * m[1] + cy0 * m[3]) * sx * inv,
      0,
      m[3] * sx * inv,
      (hw * m[4] + cx0 * m[7]) * sy * inv,
      (-hh * m[5] + cy0 * m[7]) * sy * inv,
      0,
      m[7] * sy * inv,
      0,
      0,
      1,
      0,
      (hw * x + cx0 * w) * inv,
      (-hh * y + cy0 * w) * inv,
      0,
      1,
    ];
    const matrix =
      "matrix3d(" + values.map((n) => n.toFixed(6)).join(",") + ")";
    if (matrix !== lastMatrix) {
      deck.style.setProperty("--back-matrix", matrix);
      lastMatrix = matrix;
    }
  }

  // Subtle hand-held organic cascade offsets for the stack
  const stackX = [0, 0.095, -0.105, 0.14, -0.15, 0.18, -0.19];
  const stackY = [0, -0.045, -0.09, -0.12, -0.15, -0.18, -0.21];
  const stackRz = [0, -0.042, 0.048, -0.065, 0.073, -0.087, 0.091];
  const baseZ = 0.48;
  const stepZ = 0.14;

  function stepSim(dt: number) {
    sim.time += dt;
    // Let the projected controls settle under a stationary pointer, and ease
    // idle sway in smoothly after the cross-fade.
    const idle =
      sim.dragMode || sim.flipped
        ? 0
        : 0.14 * Math.min(1, sim.time * 1.4) * Math.sin(sim.time * 1.58);
    const tx = clamp(sim.pointerX * 1.15 + idle, -1, 1);
    const ty = clamp(sim.pointerY + 0.4 * idle, -1, 1);
    sim.tiltX = lerp(sim.tiltX, tx, 1 - Math.exp(-dt * 9.6));
    sim.tiltY = lerp(sim.tiltY, ty, 1 - Math.exp(-dt * 9.6));
    sim.hoverGlow = lerp(
      sim.hoverGlow,
      sim.hovering ? 1 : 0,
      1 - Math.exp(-dt * 8),
    );

    // Hold-to-inspect (220ms stationary press)
    if (
      sim.dragMode === "stack" &&
      !sim.holdTriggered &&
      sim.movedPx < 14 &&
      performance.now() - sim.downT >= 220
    ) {
      sim.holdTriggered = true;
      sim.dragMode = "inspect-orbit";
      sim.dragStartX = sim.lastMoveX;
      setInspect(true);
      emit();
    }

    const swipeRate = sim.dragMode === "stack" ? 22 : 12;
    sim.swipeX = lerp(
      sim.swipeX,
      sim.swipeTargetX,
      1 - Math.exp(-dt * swipeRate),
    );
    sim.swipeY = lerp(
      sim.swipeY,
      sim.swipeTargetY,
      1 - Math.exp(-dt * swipeRate),
    );

    sim.inspectAmt = lerp(
      sim.inspectAmt,
      sim.inspecting ? 1 : 0,
      1 - Math.exp(-dt * 10),
    );
    if (sim.dragMode !== "inspect-orbit") {
      sim.inspectDragX = lerp(sim.inspectDragX, 0, 1 - Math.exp(-dt * 6.5));
      sim.inspectDragY = lerp(sim.inspectDragY, 0, 1 - Math.exp(-dt * 6.5));
    }
    const iTargetY = clamp(
      sim.tiltX * 0.46 + sim.inspectDragX * 0.65,
      -0.78,
      0.78,
    );
    const iTargetX = clamp(
      -sim.tiltY * 0.34 - sim.inspectDragY * 0.55,
      -0.62,
      0.62,
    );
    sim.inspectRotY = lerp(sim.inspectRotY, iTargetY, 1 - Math.exp(-dt * 12));
    sim.inspectRotX = lerp(sim.inspectRotX, iTargetX, 1 - Math.exp(-dt * 12));

    const targetFlip = sim.flipped ? Math.PI : 0;

    sim.flipAngle = lerp(sim.flipAngle, targetFlip, 1 - Math.exp(-dt * 8.8));
    if (Math.abs(targetFlip - sim.flipAngle) < 0.002)
      sim.flipAngle = targetFlip;
    const flipProgress = Math.sin(
      clamp(sim.flipAngle / Math.PI, 0, 1) * Math.PI,
    );
    sim.flipLift = flipProgress * 1.24;

    sim.flash = Math.max(0, sim.flash - dt * 1.9);

    for (let i = sim.flying.length - 1; i >= 0; i--) {
      const f = sim.flying[i];
      f.t += dt * 1.61 * sim.flickSpeed;
      if (!f.landed && f.t >= 0.64) {
        f.landed = true;
        foley.cardDropBack();
      }
      if (f.t >= 1) sim.flying.splice(i, 1);
    }
  }

  const tmpModel = new Float32Array(16);

  function renderFrame() {
    const aspect = width / height;
    const c = smoothstep(0, 1, sim.inspectAmt);
    const face = sim.flipAngle > Math.PI * 0.56 ? "back" : "front";
    if (canvas.dataset.face !== face) canvas.dataset.face = face;
    const swiping = Math.abs(sim.swipeX) > 0.02 || Math.abs(sim.swipeY) > 0.02;
    const activeFly = sim.flying.at(-1);
    const fT = activeFly?.t || 0;
    const flyCurve = activeFly
      ? activeFly.dir *
        (1 - Math.pow(1 - clamp(fT / 0.4, 0, 1), 2.1)) *
        (1 - smoothstep(0.58, 1, fT))
      : 0;
    const pullMag = clamp(
      Math.max(Math.abs(flyCurve), Math.abs(sim.swipeX) / 2.27),
      0,
      1,
    );
    const ut = activeFly ? flyCurve : clamp(sim.swipeX / 2.27, -1, 1);
    const vtScale = 1 - pullMag * clamp(1 - aspect * 0.85, 0.1, 0.36);
    sim.groupX = -0.82 * ut * vtScale;

    const dragPull = clamp(Math.abs(sim.swipeX) / 2.1, 0, 1);
    const baseRx = -sim.tiltY * 0.14;
    const baseRy = sim.tiltX * 0.16;

    // 2 splitting ground shadows
    const shadowY = -1.96 - 0.32 * c;
    const shadowZ = -1.45;
    const shadows = [0, 1].map((si) => {
      const sScale = (1 + 0.16 * c) * vtScale;
      const sx = (si ? 1 : -1) * ut * vtScale * 0.96 + sim.groupX * 0.35;
      const op =
        (si ? Math.abs(ut) * 0.72 : 1 - 0.14 * Math.abs(ut)) * (1 - 0.38 * c);
      mat4Compose(
        sx,
        shadowY,
        shadowZ,
        0,
        0,
        0,
        1.08 * sScale,
        1.2 * sScale,
        1,
        tmpModel,
      );
      return { mvp: mat4Mul(vp, tmpModel), opacity: op };
    });

    const cardDraws = [];
    for (let idx = 0; idx < N; idx++) {
      const zSlot = (idx - sim.topIdx + N) % N;
      let px = stackX[zSlot] + sim.groupX;
      let py = stackY[zSlot];
      let pz = baseZ - zSlot * stepZ;
      let rx = baseRx;
      let ry = baseRy;
      let rz = stackRz[zSlot];
      let sc = (1 - zSlot * 0.015) * vtScale;
      let eclipse = 0;

      // Top card drag response & 180-deg flip
      if (zSlot === 0) {
        const mag = Math.abs(sim.swipeX);
        const bank = sim.swipeX * 0.135;
        const dragLift =
          Math.abs(Math.sin(bank)) * 0.72 +
          Math.min(0.42, mag * 0.18) +
          smoothstep(0.02, 0.25, mag) * 0.12;
        const dampTilt =
          1 - Math.sin(clamp(sim.flipAngle / Math.PI, 0, 1) * Math.PI) * 0.75;
        const flipCushion =
          sim.flipAngle > 0.001 ? 0.1 * (sim.flipAngle / Math.PI) : 0;
        px += sim.swipeX;
        py += sim.swipeY - mag * 0.045;
        pz += dragLift + sim.flipLift + flipCushion;
        const backEase = 1 - 0.35 * (sim.flipAngle / Math.PI) * (1 - c);
        rx = baseRx * dampTilt * backEase;
        ry = baseRy * dampTilt * backEase + bank + sim.flipAngle;
        rz -= sim.swipeX * 0.085;
      } else if (zSlot === 1 && sim.swipeX < -0.02 && dragPull > 0.005) {
        // Next card eagerly slides up & straightens into center
        px = lerp(px, sim.groupX, dragPull * 0.78);
        py = lerp(py, 0, dragPull * 0.78);
        pz += dragPull * 0.08;
        rz = lerp(rz, 0, dragPull * 0.78);
        sc = lerp(sc, vtScale, dragPull * 0.78);
      }

      // 3-Phase S-Curve Fly-to-Back Arc
      const fIdx = sim.flying.findIndex((f) => f.idx === idx);
      if (fIdx >= 0) {
        const f = sim.flying[fIdx];
        const t = clamp(f.t, 0, 1);
        const xApex = f.dir * 2.34;
        const xDrop = f.dir * 2.24;
        const zApex = 1.06 + fIdx * 0.08;
        const zBehind = -0.62 - fIdx * 0.08;
        const targetSlot = zSlot === 0 ? N - 1 : zSlot;
        const endX = stackX[targetSlot] + sim.groupX;
        const endY = stackY[targetSlot];
        const endZ = baseZ - targetSlot * stepZ;
        const endRz = stackRz[targetSlot];
        const endSc = (1 - targetSlot * 0.015) * vtScale;

        if (t < 0.4) {
          const u = 1 - Math.pow(1 - t / 0.4, 2.1);
          px = lerp(f.startX + sim.groupX, xApex, u);
          py = lerp(f.startY, 0.16, u);
          pz = lerp(Math.max(f.startZ, baseZ + 0.16), zApex, u);
          rx = baseRx;
          ry = lerp(baseRy + f.startRy, baseRy + f.dir * 0.56, u);
          rz = lerp(f.startRz, -f.dir * 0.18, u);
          sc = lerp(vtScale, 0.96 * vtScale, u);
        } else if (t < 0.58) {
          const u = smoothstep(0.4, 0.58, t);
          px = lerp(xApex, xDrop, u);
          py = lerp(0.16, 0.04, u);
          pz = lerp(zApex, zBehind, u);
          rx = baseRx;
          ry = lerp(baseRy + f.dir * 0.56, baseRy, u);
          rz = lerp(-f.dir * 0.18, -f.dir * 0.13, u);
          sc = lerp(0.96 * vtScale, 0.92 * vtScale, u);
        } else {
          const u = smoothstep(0.58, 1, t);
          px = lerp(xDrop, endX, u);
          py = lerp(0.04, endY, u);
          pz = lerp(zBehind, endZ, u * u * u);
          rx = baseRx;
          ry = baseRy;
          rz = lerp(-f.dir * 0.13, endRz, u);
          sc = lerp(0.92 * vtScale, endSc, u);
        }
      }

      // Hold-to-inspect zoom & free 3D orbit
      if (c > 0.001) {
        const uPos = smoothstep(0, 0.72, c);
        const uRot = smoothstep(0.24, 1, c);
        const uBack = smoothstep(0, 0.62, c);
        if (zSlot === 0 && fIdx < 0) {
          px = lerp(px, 0, uPos);
          py = lerp(py, 0.04, uPos);
          pz = lerp(pz, 1.05, uPos);
          rx = lerp(rx, sim.inspectRotX, uRot);
          ry = lerp(ry, sim.inspectRotY + sim.flipAngle, uRot);
          rz = lerp(rz, -sim.inspectRotY * 0.07, uRot);
          sc = lerp(sc, 1.02, uPos);
          eclipse = 0;
        } else {
          const spread = zSlot % 2 === 1 ? -1 : 1;
          px = lerp(px, px * 2.1 + spread * 0.28, uBack);
          py = lerp(py, py - 0.08, uBack);
          pz = lerp(pz, -1.65 - zSlot * 0.12, uBack);
          rx = lerp(rx, 0, uBack);
          ry = lerp(ry, 0, uBack);
          sc = lerp(sc, 0.86, uBack);
          eclipse = c * 0.56;
        }
      }

      const model = mat4Compose(px, py, pz, rx, ry, rz, sc, sc, sc);
      const mvp = mat4Mul(vp, model);
      if (zSlot === 0 && (c > 0 || sim.flipLift > 0)) {
        // Fit the lifted slab between the navigation and footer. In clip space
        // each corner must satisfy -limit*w <= y <= limit*w before division.
        let fit = 1;
        for (const sign of [-1, 1]) {
          const reach =
            (Math.abs(sign * mvp[1] - frameLimit * mvp[3]) * CARD_W) / 2 +
            (Math.abs(sign * mvp[5] - frameLimit * mvp[7]) * CARD_H) / 2 +
            Math.abs(sign * mvp[9] - frameLimit * mvp[11]) * CARD_HALF_D;
          fit = Math.min(fit, (frameLimit * mvp[15] - sign * mvp[13]) / reach);
        }
        if (fit < 1) {
          for (let i = 0; i < 12; i++) {
            model[i] *= fit;
            mvp[i] *= fit;
          }
        }
      }
      if (zSlot === 0 && face === "back") projectBack(mvp);
      const isInspected = zSlot === 0 && c > 0.02;
      const facingBack = Math.cos(ry) < 0;
      const aX =
        (isInspected ? Math.sin(ry) * 1.4 : sim.tiltX + sim.swipeX * 0.22) *
        (facingBack ? -1 : 1);
      const aY = isInspected ? -rx * 1.8 : sim.tiltY;

      cardDraws.push({
        idx,
        model,
        mvp,
        angleX: aX,
        angleY: aY,
        phase: (sim.time + idx * 0.85) * 0.42,
        eclipse,
        night: sim.night,
        parallaxAmt: sim.parallaxAmt,
        enamelAmt: sim.enamelAmt,
        ornateAmt:
          zSlot === 0 && fIdx < 0 && sim.flipped && !swiping
            ? smoothstep(0.02, 0.35, sim.inspectAmt)
            : 1,
        thickness: sim.thickness,
        flash: zSlot === 0 ? sim.flash : 0,
        hoverGlow: zSlot === 0 ? sim.hoverGlow : 0,
        winCenterY: cards[idx].winCenterY,
        cardId: Number(cards[idx].slotNo) - 1,
        foil: cards[idx].foil,
        camPos,
      });
    }

    backend.render(shadows, cardDraws);
    const side =
      sim.flipAngle > Math.PI - 0.05
        ? "back"
        : sim.flipAngle < 0.05
          ? "front"
          : "turning";
    if (canvas.dataset.side !== side) canvas.dataset.side = side;
    const id = cards[sim.topIdx].id;
    if (canvas.dataset.card !== id) canvas.dataset.card = id;
    canvas.toggleAttribute(
      "data-moving",
      !!sim.flying.length ||
        swiping ||
        Math.abs(sim.swipeTargetX) > 0.02 ||
        Math.abs(sim.swipeTargetY) > 0.02 ||
        sim.inspectAmt > 0.02,
    );
  }

  let raf = 0;
  let last = performance.now();
  function loop(now: number) {
    const rawDt = clamp((now - last) / 1000, 0.001, 0.065);
    last = now;
    const steps = Math.ceil(rawDt * 120);
    for (let i = 0; i < steps; i++) stepSim(rawDt / steps);
    if (width > 1) {
      const first = !canvas.dataset.card;
      renderFrame();
      if (first) ready();
    }
    raf = requestAnimationFrame(loop);
  }
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      deck.style.removeProperty("--back-matrix");
      foley.destroy();
      deck.classList.remove("grabbing");
    },
    { once: true },
  );
  return {
    update(
      { selected, flipped, inspecting }: Selection,
      sound: boolean,
      ratio: number,
    ) {
      foley.setMuted(!sound);
      if (ratio !== dpr) {
        dpr = ratio;
        ro.unobserve(canvas);
        ro.observe(canvas);
      }
      if (selected !== sim.topIdx) {
        const delta = selected - sim.topIdx;
        swipe((delta + N) % N === 1 ? -1 : 1, delta);
      }
      if (sim.flipped !== flipped) toggleFlip();
      setInspect(inspecting);
    },
    environment(night: boolean, paused: boolean) {
      sim.night = night ? 1 : 0;
      if (paused) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    },
  };
}
