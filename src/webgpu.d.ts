// lib.dom includes GPU devices and pipelines but omits these usage constants.
declare const GPUTextureUsage: {
  readonly COPY_DST: number;
  readonly TEXTURE_BINDING: number;
  readonly STORAGE_BINDING: number;
  readonly RENDER_ATTACHMENT: number;
};
declare const GPUBufferUsage: {
  readonly VERTEX: number;
  readonly INDEX: number;
  readonly COPY_DST: number;
  readonly UNIFORM: number;
  readonly STORAGE: number;
};
