import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Lighting, DeskSettings } from "./Lighting";
import { useFidelityTier } from "./useFidelityTier";
import { afterFirstPaint } from "./sceneAssets";
import "./optical-light.css";

type Props = Pick<DeskSettings, "sky" | "season"> & {
  light: Lighting["light"];
  wind: number;
};

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  uv = vec2(p.x, 1.-p.y);
  gl_Position = vec4(2.*p-1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D desk;
uniform float t, wind, span, haze;
uniform bool night, rain, snow, clearDay;
uniform vec3 season;
out vec4 frag;

float glow(float v, float radius) {
  float a = v/radius;
  return exp(-a*a);
}
float strip(float v, float width, float pen) {
  return 1.-smoothstep(width-pen, width+pen, abs(v));
}
float random(vec2 p) {
  vec3 a = fract(p.xyx*.1031);
  a += dot(a, a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}

// Each column moves continuously. The head and its taper stay in the same cell.
vec2 bead(vec2 p) {
  vec2 g = vec2((p.x+.108*p.y)/76., p.y/152.);
  float col = floor(g.x);
  g.y -= t*(.19+.32*random(vec2(col,3.)))+random(vec2(col,12.))*11.;
  float seed = random(floor(g));
  vec2 d = (fract(g)-vec2(.14+.72*seed,.73))*vec2(76.,152.);
  d.x += sin(d.y*.052+seed*6.)*1.2;
  return d;
}
float specks(vec2 p, vec2 cell, float radius) {
  vec2 g = p/cell;
  vec2 id = floor(g);
  vec2 center = .17+.66*vec2(random(id),random(id+17.));
  return glow(length((fract(g)-center)*cell),radius)*random(id+3.);
}

void main() {
  // The original 1440 x 900 study is cropped from the window side on phones.
  vec2 p = uv*vec2(span,900.);
  float x = p.x, y = p.y;
  float breath = .5+.5*sin(t*.71);
  float edge = y-.407*x-179.;
  float dist = smoothstep(20.,730.,x+.35*y);
  float nearPane = 1.-smoothstep(410.,910.,x+.88*y);
  float leaf = (1.-smoothstep(140.,310.,y))*(1.-smoothstep(480.,850.,x));
  float pen = 2.4+dist*30.;
  float sash = strip(x-102.+.074*y,20.,pen*.6)+strip(x-433.-y*.065,30.,pen*.6);
  // The diagonal rail baked into the plate is also opaque.
  float rail = y-.437*x-122.;
  float movement = (1.-sash)*smoothstep(6.,12.,abs(rail));
  // Use increasing smoothstep edges and keep even the soft rain tails off the sash.
  float windowMask = (1.-smoothstep(-18.,0.,edge))*max(0.,movement)*nearPane;
  windowMask *= smoothstep(20.,30.,abs(x-102.+.074*y))*smoothstep(30.,44.,abs(x-433.-y*.065));

  vec2 sway = vec2(4.7*sin(.68*t+y*.038+x*.012)+1.9*sin(t*1.13+x*.027),
                   2.5*cos(t*.89+x*.014));
  vec2 q = p+leaf*wind*sway*max(0.,movement)*smoothstep(-15.,65.,-edge);
  float wet = 0.;
  float sparkle = 0.;
  if (rain && windowMask>0.) {
    vec2 d = bead(p);
    float drop = glow(length(d*vec2(1.,.68)),3.8);
    float trail = glow(d.x,1.35)*smoothstep(-91.,0.,d.y)*step(d.y,0.);
    wet = (drop+.51*trail)*windowMask;
    q += vec2(d.x*2.3,d.y*.216)*wet;
    sparkle = (glow(length(d+vec2(1.,2.)),1.55)
      +specks(p,vec2(25.,31.),1.18)*(.63+.16*breath))*windowMask;
  }

  float blur = (.16+dist*2.55)*leaf+haze*2.5;
  vec3 raw = textureLod(desk,q/vec2(1440.,900.),blur).rgb;
  float l = dot(raw,vec3(.23,.62,.15));
  float warm = smoothstep(.245,.91,uv.x+.14*uv.y);
  vec3 c;
  if (night) {
    float deep = clamp(raw.b/.333,0.,1.);
    float rim = smoothstep(.341,.933,raw.r);
    float lit = smoothstep(.396,.827,raw.b)*(1.-rim);
    c = raw+deep*vec3(17.+16.*uv.x-18.*rim-29.*lit,-13.+41.*lit-11.*rim,37.+18.*lit-12.*rim)/255.;
    c += vec3(-.042,.031,.126)*nearPane+vec3(.025,-.015,-.01)*rim;
    c += vec3(-.022,.021,0.)*smoothstep(685.,790.,y);
  } else {
    float sun = smoothstep(.665,.967,l);
    vec3 cold = mix(vec3(.39,.68,1.),vec3(.735,.86,1.),smoothstep(0.,735.,y));
    c = mix(cold,vec3(1.,.965,.89),sun)+(l-.62-.31*sun)*.84;
    vec3 blush = vec3(.994,.851,.826)+(l-.796)*vec3(.54,1.,.88);
    c = mix(c,blush,warm);
    c += (raw-l)*mix(.21,.86,smoothstep(650.,785.,y));
  }
  c += season*(night ? .42 : 1.)*(.65+.35*warm);

  float fade = (1.-smoothstep(320.,825.,x))*(1.-.37*dist);
  vec3 shadow = night ? vec3(.031,.027,.242) : vec3(.26,.472,.845);
  float ledge = strip(edge-19.,19.,pen)*.57+strip(edge-48.,3.,pen*.84)*.33;
  c = mix(c,shadow,fade*(ledge+.57*sash*(1.-smoothstep(-pen,pen,edge))));
  float gleam = (strip(edge+3.,2.75,pen*.65)+.44*glow(edge+4.,10.+pen))*(.78+.22*breath);
  c += fade*gleam*(night ? vec3(.087,.477,.78) : vec3(.295,.285,.16));
  c += fade*glow(edge-3.,2.+pen*.54)*vec3(.23,.038,.095)*(.84-.7*dist);
  c += strip(edge-74.,8.,pen*1.48)*fade*vec3(.043,.098,.125);

  if (rain) {
    c = mix(c,c*vec3(.83,.925,1.03)+vec3(.018,.028,.031),windowMask*.84);
    c += wet*vec3(.25,.32,.36)+sparkle*vec3(.5,.62,.72);
  }
  if (snow) {
    vec2 drift = vec2(9.*sin(t*.7)+wind*t*4.,-t*32.);
    c -= windowMask*specks(p+drift,vec2(48.,57.),3.5)*vec3(.32,.24,.13);
  }
  if (clearDay) {
    c += windowMask*specks(p+vec2(8.*sin(t*.24),t*5.),vec2(106.,91.),1.3)*smoothstep(.68,.9,l)*vec3(.19,.17,.12);
  }
  float band = y-757.-.22*(x-338.);
  float caustic = glow(band,55.)*glow(x-354.,251.);
  c += caustic*(breath*.67+.32)*vec3(.04,.055,.086);
  c = mix(c,night ? vec3(.36,.54,.91) : vec3(.76,.88,1.),haze*(.32+.27*nearPane));
  c += (random(floor(p))-.5)*(night ? .015 : .018);
  frag = vec4(c,1.);
}`;

const seasonalTint = {
  Spring: [0.058, 0.008, 0.035],
  Summer: [0, 0, 0],
  Fall: [0.095, 0.012, -0.075],
  Winter: [-0.032, 0.027, 0.074],
};

function initializeRenderer(
  canvas: HTMLCanvasElement,
  ready: (renderer: ReturnType<typeof createRenderer>) => void,
) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const program = gl.createProgram();
  const texture = gl.createTexture();
  let frame: number | undefined;
  const dispose = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (gl.isContextLost()) return;
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  if (!program || !texture) {
    dispose();
    return;
  }
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      dispose();
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  const finish = () => {
    if (gl.isContextLost()) return;
    if (
      parallel &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
    ) {
      frame = requestAnimationFrame(finish);
      return;
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      dispose();
      return;
    }
    ready(createRenderer(canvas, gl, program, texture));
  };
  if (parallel) frame = requestAnimationFrame(finish);
  else finish();
  return dispose;
}

function createRenderer(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  texture: WebGLTexture,
) {
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const time = uniform("t"),
    span = uniform("span");
  let plate: string | undefined;
  return {
    canvas,
    configure({ light, sky, season, wind }: Props) {
      gl.uniform1i(uniform("night"), Number(light === "night"));
      gl.uniform1i(uniform("rain"), Number(sky === "rain"));
      gl.uniform1i(uniform("snow"), Number(sky === "snow"));
      gl.uniform1i(
        uniform("clearDay"),
        Number(sky === "clear" && light === "sun"),
      );
      gl.uniform1f(
        uniform("wind"),
        0.28 + 1.6 * Math.tanh(Math.max(0, wind) / 13),
      );
      gl.uniform3fv(uniform("season"), seasonalTint[season]);
      gl.uniform1f(
        uniform("haze"),
        sky === "fog"
          ? 1
          : sky === "overcast"
            ? 0.5
            : sky === "partly cloudy"
              ? 0.14
              : 0,
      );
    },
    load(image: HTMLImageElement) {
      if (gl.isContextLost()) return false;
      if (plate !== image.src) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        plate = image.src;
      }
      return true;
    },
    paint(seconds: number) {
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(span, Math.min(1440, (900 * canvas.width) / canvas.height));
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!canvas.dataset.ready) canvas.dataset.ready = "true";
    },
  };
}

function sizeCanvas(canvas: HTMLCanvasElement, dpr: number) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h || document.hidden) return "hidden";
  const scale = Math.min(dpr, Math.sqrt(2_073_600 / (w * h)));
  const width = Math.floor(w * scale),
    height = Math.floor(h * scale);
  if (canvas.width === width && canvas.height === height) return "unchanged";
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return "resized";
}

export function OpticalLight({ light, sky, wind, season }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const throttled = useRef(false);
  const [gpu, setGpu] = useState<ReturnType<typeof createRenderer>>();
  const { shaderDpr, enableAmbientShaders, pageHidden, tier } =
    useFidelityTier();

  // Keep the context across weather, visibility and motion changes. A fresh
  // canvas on mount also isolates Strict Mode's setup/cleanup replay.
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    let dispose: (() => void) | undefined;
    const initialize = () => {
      if (window.WebGL2RenderingContext)
        dispose = initializeRenderer(canvas, setGpu);
    };
    const lost = (event: Event) => {
      event.preventDefault();
      delete canvas.dataset.ready;
      // Loss invalidates every GL object, including the cached plate upload.
      dispose?.();
      dispose = undefined;
      setGpu(undefined);
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", initialize);
    host.current!.append(canvas);
    const cancel = afterFirstPaint(() => {
      canvas.dataset.painted = "true";
      sizeCanvas(canvas, shaderDpr);
      initialize();
    });
    return () => {
      cancel();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", initialize);
      canvas.remove();
      dispose?.();
    };
  }, []);

  useLayoutEffect(() => {
    if (!gpu || pageHidden) return;
    const { canvas } = gpu;
    let frame = 0;
    let lastPaint = 0;
    let prevRaf: number | undefined;
    let slowFrames = 0;
    const paint = (now: number) => {
      lastPaint = now;
      gpu.paint(enableAmbientShaders ? now / 1000 : 0);
    };
    const resize = (force = false, now = performance.now()) => {
      const size = sizeCanvas(
        canvas,
        throttled.current ? Math.min(shaderDpr, 1) : shaderDpr,
      );
      if (size === "resized" || (force && size === "unchanged")) paint(now);
    };
    const animate = (now: number) => {
      if (document.hidden) return;
      if (!throttled.current) {
        slowFrames =
          prevRaf !== undefined && now - prevRaf > 34 ? slowFrames + 1 : 0;
        prevRaf = now;
        if (slowFrames === 4) {
          throttled.current = true;
          resize(false, now);
        }
      }
      const interval = throttled.current ? 66 : tier === "mobile" ? 50 : 32;
      const elapsed = now - lastPaint;
      if (
        elapsed >= interval &&
        (elapsed >= 120 || !document.querySelector("dialog[open]"))
      ) {
        paint(now);
      }
      frame = requestAnimationFrame(animate);
    };
    const observer = new ResizeObserver(() => resize());
    const image = new Image();
    const stop = () => {
      image.onload = image.onerror = null;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    image.onerror = () => {
      delete canvas.dataset.ready;
    };
    image.onload = () => {
      if (document.hidden || !gpu.load(image)) return;
      gpu.configure({ light, sky, wind, season });
      resize(true);
      observer.observe(canvas);
      if (enableAmbientShaders) frame = requestAnimationFrame(animate);
    };
    image.src = light === "night" ? "/art/night.webp" : "/art/satin.webp";
    return stop;
  }, [
    gpu,
    light,
    sky,
    wind,
    season,
    shaderDpr,
    enableAmbientShaders,
    pageHidden,
    tier,
  ]);

  return <div ref={host} className="optical-light" aria-hidden="true" />;
}
