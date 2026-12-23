import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { EndingOptions } from '@/lib/siteSettings';

export type Spot = { x: number; y: number };
type Props = {
  options: EndingOptions;
  /** Where the buzzer is, from the top left corner of this layer. Setting it starts the burst. */
  from: Spot | null;
  muted: boolean;
  phone: boolean;
  onOver: () => void;
};

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
// The smoke is a rendered cloud on black: its brightness is its thickness. Around it a sheet of water runs
// outwards from the buzzer and leaves drops behind that catch the light.
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D film; uniform vec2 size, from, span; uniform float s, dpr, ready, smoke, water, gold, reach;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float front(float age){ return 1.2 * (1. - exp(-age * 1.35)); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), d = px - from;
  float r = length(d) / reach;
  vec3 colour = vec3(0.); float alpha = 0.;
  if (water > 0.) {
    vec2 q = d / (dpr * 150.);
    float n = noise(q + s * .5) * .6 + noise(q * 2.3 - s * .7) * .4;
    float back = r - front(s) + (n - .5) * .16;
    float sheet = smoothstep(.015, -.03, back) * exp(back * 4.2) * exp(-s * .75);
    float slope = (cos(back * 62. + n * 9.) + .5 * cos(back * 118. - n * 14.)) * sheet;
    float light = slope * (dot(d / max(length(d), 1.), vec2(-.6, -.8)) * .7 + .45);
    float shine = pow(max(light, 0.), 1.4), shade = max(-light, 0.);
    float a = clamp(shine * .95 + shade * .3, 0., 1.) * water;
    colour = mix(vec3(.42, .35, .22), vec3(1.), shine / max(shine + shade, .001)) * a; alpha = a;
    // drops
    float cell = 54. * dpr; vec2 id = floor(px / cell); float h = hash(id + 3.1);
    if (h < .34) {
      vec2 mid = (id + .5 + (vec2(hash(id + 8.7), hash(id + 1.9)) - .5) * .5) * cell;
      float age = s - .08 + log(max(1. - length(mid - from) / reach / 1.2, .02)) / 1.35;
      float big = mix(.05, .17, pow(hash(id + 5.3), 2.)) * cell * smoothstep(0., .12, age);
      mid.y += max(age - .5, 0.) * max(age - .5, 0.) * big * .35;
      vec2 e = (px - mid) / max(big, .001); e.y *= .9; float m = length(e);
      float body = smoothstep(1., .86, m) * smoothstep(0., .08, age) * (1. - smoothstep(1.7, 3.1, age)) * water;
      float rim = smoothstep(.45, 1., m);
      float spot = smoothstep(.34, .12, length(e - vec2(-.34, -.4)));
      float glow = smoothstep(.2, 1., e.y * .8 + .2) * (1. - rim * .6);
      vec3 drop = mix(vec3(.86, .82, .72), vec3(.38, .31, .19), rim * (.55 - .35 * e.y)); drop = mix(drop, vec3(1.), max(spot, glow * .65));
      float da = body * clamp(.2 + rim * .5 + spot + glow * .35, 0., 1.);
      colour = drop * da + colour * (1. - da); alpha = da + alpha * (1. - da);
    }
  }
  if (ready > 0. && smoke > 0.) {
    vec2 uv = .5 + d / span;
    float thick = texture2D(film, uv).r;
    // Light from the upper left gives every fold of the cloud a bright and a shaded side.
    float fold = texture2D(film, uv + vec2(.006, .010)).r - texture2D(film, uv - vec2(.006, .010)).r
      + .7 * (texture2D(film, uv + vec2(.016, .026)).r - texture2D(film, uv - vec2(.016, .026)).r);
    float a = smoothstep(.055, .6, thick) * smoke;
    vec3 dark = mix(vec3(.70, .675, .62), vec3(.66, .50, .24), gold), lit = mix(vec3(1., .998, .985), vec3(1., .93, .74), gold);
    vec3 c = mix(dark, lit, clamp(smoothstep(.1, .98, thick) * 1.02 - fold * .95 * smoothstep(.15, .5, thick), 0., 1.));
    colour = c * a + colour * (1. - a); alpha = a + alpha * (1. - a);
  }
  gl_FragColor = vec4(colour, alpha); }`;

const NAMES = ['size', 'from', 'span', 's', 'dpr', 'ready', 'smoke', 'water', 'gold', 'reach'] as const;
/** The smoke film: length in seconds at normal speed. */
const FILM_SECONDS = 6.8;

/** Smoke and water that burst out of the buzzer, over everything, and clear away by themselves. */
const SmokeBurst = forwardRef<HTMLVideoElement, Props>(({ options, from, muted, phone, onOver }, ref) => {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const over = useRef(onOver);
  over.current = onOver;
  const fire = useRef<((spot: Spot) => () => void) | null>(null);
  useImperativeHandle(ref, () => film.current as HTMLVideoElement);

  // Everything is prepared while the person is still talking, so the press itself costs nothing.
  useEffect(() => {
    const surface = canvas.current;
    const gl = surface?.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!surface || !gl) return undefined;
    const program = gl.createProgram()!;
    ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).forEach(([type, code]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    ([[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const)
      .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D, name, value));
    const at = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<(typeof NAMES)[number], WebGLUniformLocation>;

    fire.current = (spot) => {
      const box = layer.current!.getBoundingClientRect();
      // Smoke is soft: a million points are plenty, and slow graphics cards keep up.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1.3e6 / (box.width * box.height)));
      surface.width = Math.round(box.width * dpr);
      surface.height = Math.round(box.height * dpr);
      gl.viewport(0, 0, surface.width, surface.height);
      const wide = Math.max(spot.x, box.width - spot.x);
      const high = Math.max(spot.y, box.height - spot.y);
      const source = film.current;
      const shape = source?.videoWidth ? source.videoWidth / source.videoHeight : 16 / 9;
      const tall = Math.max(2 * high, (2 * wide) / shape) * 1.04;
      gl.uniform2f(at.size, surface.width, surface.height);
      gl.uniform2f(at.from, spot.x * dpr, spot.y * dpr);
      gl.uniform2f(at.span, tall * shape * dpr, tall * dpr);
      gl.uniform1f(at.dpr, dpr);
      gl.uniform1f(at.reach, Math.hypot(wide, high) * dpr);
      gl.uniform1f(at.smoke, options.smokeStrength / 100);
      gl.uniform1f(at.water, options.water ? options.waterStrength / 100 : 0);
      gl.uniform1f(at.gold, options.smokeTone === 'gold' ? 1 : 0);
      if (source) source.playbackRate = options.smokeSpeed;
      source?.play().catch(() => {
        source.muted = true;
        source.play().catch(() => undefined);
      });
      const began = performance.now();
      const lasts = options.smoke ? FILM_SECONDS / options.smokeSpeed + 0.4 : 3.6;
      let shown = -1;
      let frame = 0;
      const stop = () => {
        cancelAnimationFrame(frame);
        source?.pause();
        gl.clear(gl.COLOR_BUFFER_BIT);
      };
      const draw = () => {
        const seconds = (performance.now() - began) / 1000;
        if (seconds > lasts) {
          stop();
          over.current();
          return;
        }
        frame = requestAnimationFrame(draw);
        const ready = !!source && source.readyState >= 2 && !source.ended;
        if (ready && source.currentTime !== shown) {
          shown = source.currentTime;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, source);
        }
        gl.uniform1f(at.ready, ready ? 1 : 0);
        gl.uniform1f(at.s, seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      draw();
      return stop;
    };
    return () => {
      fire.current = null;
    };
    // The burst in the admin preview uses the options of the moment it was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!from) return undefined;
    const stop = fire.current?.(from);
    if (!stop) over.current();
    return stop;
  }, [from]);

  return (
    <div ref={layer} className="avatar-burst" aria-hidden="true">
      {options.smoke && <video ref={film} src={phone ? '/avatar/smoke-phone.mp4' : '/avatar/smoke.mp4'} muted={muted} playsInline preload="auto" />}
      <canvas ref={canvas} />
    </div>
  );
});
SmokeBurst.displayName = 'SmokeBurst';

export default SmokeBurst;
