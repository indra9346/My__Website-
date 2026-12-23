import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { AvatarOptions, EndingOptions } from '@/lib/siteSettings';

export type Spot = { x: number; y: number; /** Width of the button on the screen. */ size: number };
type Props = {
  options: EndingOptions;
  /** Where the buzzer is, from the top left corner of this layer. Setting it starts the outflow. */
  from: Spot | null;
  muted: boolean;
  phone: boolean;
  /** The film of the person at the button. They stay in front until the cloud closes over them. */
  person: () => HTMLVideoElement | null;
  background: AvatarOptions['clipBackground'];
  /** The button gives way completely: from here on everything pours out. */
  onBurst: () => void;
  onOver: () => void;
};

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
// One film holds three pictures: clear water above (grey is nothing, brighter is shine, darker is
// body), below it the thickness and the light of the smoke. Its middle is the middle of the buzzer.
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D film, person, hand; uniform vec2 size, from, span; uniform vec4 stand; uniform vec3 key;
uniform float at, ready, smoke, water, gold, button, front, matte;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float excess(vec3 c){ vec3 rest = c * (1. - key); return dot(c, key) - max(rest.r, max(rest.g, rest.b)); }
vec2 low(vec2 uv, float side){ return vec2((clamp(uv.x, .004, .996) + side) * .5, (2. + clamp(uv.y, .004, .996)) / 3.); }
void main(){
  if (ready < .5) { gl_FragColor = vec4(0.); return; }
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), d = px - from, uv = .5 + d / span;
  float n = noise(px / size.y * 9.) * .65 + noise(px / size.y * 21.) * .35;
  // What stands in front of the outflow: the logo itself, the hand on it, and the person.
  float before = 0.;
  if (front > 0.) {
    vec2 b = d / button; float r = length(b);
    before = 1. - smoothstep(.285, .315, r);
    if (matte > .5 && max(abs(b.x), abs(b.y)) < .62) before = max(before, texture2D(hand, .5 + b / 1.25).r);
    vec2 on = (px - stand.xy) / stand.zw;
    if (stand.z > 0. && on.x > 0. && on.x < 1. && on.y > 0. && on.y < 1. && (matte < .5 || r > .5)) {
      float full = max(excess(texture2D(person, vec2(.015, .02)).rgb), .15);
      before = max(before, smoothstep(.25, .8, 1. - clamp(excess(texture2D(person, on).rgb) / (full * .9), 0., 1.)) * (on.x > .87 && on.y > .78 ? 0. : 1.));
    }
    before *= 1. - smoothstep(0., .55, at - 3.3 + (n - .5) * .7);
  }
  float open = 1. - before;
  vec3 colour = vec3(0.); float alpha = 0.;
  if (smoke > 0.) {
    float a = texture2D(film, low(uv, 0.)).r, light = texture2D(film, low(uv, 1.)).r;
    // A soft shadow on the wall lifts pale smoke off a pale wall.
    vec2 off = vec2(.008, .015) ; float under = 0.;
    under += texture2D(film, low(uv - off, 0.)).r + texture2D(film, low(uv - off * 1.9, 0.)).r;
    under += texture2D(film, low(uv - off * vec2(2., .6), 0.)).r + texture2D(film, low(uv - off * vec2(.3, 1.6), 0.)).r;
    // The thin first wisps are drawn firmer than the cloud, or they are lost on the pale wall.
    float early = 1. - smoothstep(2.9, 3.15, at);
    a = mix(smoothstep(.015, 1., a), 1. - pow(1. - smoothstep(.02, 1., a), 2.3), early) * min(smoke, 1.);
    light = mix(light, smoothstep(.5, 1., light), early);
    float shade = min(under * .25 * mix(.20, .52, early), .34) * open;
    vec3 dark = mix(mix(vec3(.85, .835, .81), vec3(.79, .785, .78), early), vec3(.72, .57, .32), gold), lit = mix(vec3(1.), vec3(1., .94, .76), gold);
    vec3 c = mix(dark, lit, smoothstep(.12, .97, light)); a *= open;
    colour = vec3(.22, .19, .14) * shade * (1. - a) + c * a; alpha = a + shade * (1. - a);
  }
  if (water > 0. && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) {
    float w = texture2D(film, vec2(uv.x, clamp(uv.y, .002, .997) * 2. / 3.)).r * 2. - .996;
    float shine = smoothstep(.05, .95, w), body = clamp((-w - .03) * .95, 0., .8);
    float k = min(water, 1.3) * open * (1. - smoothstep(4.9, 6.2, at) * .85);
    float b = min(body * k, 1.), h = min(shine * k * 1.15, 1.);
    colour = colour * (1. - b) + vec3(.36, .55, .68) * b; alpha = b + alpha * (1. - b);
    colour = colour * (1. - h) + vec3(1.) * h; alpha = h + alpha * (1. - h);
  }
  gl_FragColor = vec4(colour, alpha); }`;

const NAMES = ['film', 'person', 'hand', 'size', 'from', 'span', 'stand', 'key', 'at', 'ready', 'smoke', 'water', 'gold', 'button', 'front', 'matte'] as const;
/** In the film the slow start lasts this long; then everything bursts out. */
const BURST_AT = 3;
const FILM_SECONDS = 8.45;

/** Smoke and water that burst out of the buzzer, over everything, and clear away by themselves. */
const SmokeBurst = forwardRef<HTMLVideoElement, Props>(({ options, from, muted, phone, person, background, onBurst, onOver }, ref) => {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const over = useRef(onOver);
  over.current = onOver;
  const burst = useRef(onBurst);
  burst.current = onBurst;
  const who = useRef(person);
  who.current = person;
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
    const texture = (unit: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      ([[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const)
        .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D, name, value));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    };
    [0, 1, 2].forEach(texture);
    // The hand resting on the button in the site's own film. A film of your own has the bare hand on green.
    let matte = 0;
    if (!options.clipUrl) {
      const hand = new Image();
      hand.onload = () => {
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, hand);
        matte = 1;
      };
      hand.src = '/avatar/press-hand.webp';
    }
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
      gl.uniform1i(at.film, 0);
      gl.uniform1i(at.person, 1);
      gl.uniform1i(at.hand, 2);
      gl.uniform2f(at.size, surface.width, surface.height);
      gl.uniform2f(at.from, spot.x * dpr, spot.y * dpr);
      gl.uniform2f(at.span, tall * shape * dpr, tall * dpr);
      gl.uniform1f(at.button, spot.size * dpr);
      gl.uniform1f(at.smoke, options.smoke ? options.smokeStrength / 90 : 0);
      gl.uniform1f(at.water, options.water ? options.waterStrength / 70 : 0);
      gl.uniform1f(at.gold, options.smokeTone === 'gold' ? 1 : 0);
      gl.uniform3f(at.key, 0, background === 'blue' ? 0 : 1, background === 'blue' ? 1 : 0);
      const man = background === 'none' ? null : who.current();
      const place = man?.parentElement?.getBoundingClientRect();
      if (place) gl.uniform4f(at.stand, (place.left - box.left) * dpr, (place.top - box.top) * dpr, place.width * dpr, place.height * dpr);
      else gl.uniform4f(at.stand, 0, 0, 0, 0);

      const slow = options.buildSeconds;
      const fast = options.smokeSpeed / 1.25;
      if (source) {
        source.currentTime = slow ? 0 : BURST_AT;
        source.playbackRate = slow ? Math.min(4, Math.max(0.4, BURST_AT / slow)) : fast;
      }
      source?.play().catch(() => {
        source.muted = true;
        source.play().catch(() => undefined);
      });
      const began = performance.now();
      const lasts = slow + (FILM_SECONDS - BURST_AT) / fast + 0.8;
      let shown = -1;
      let seen = -1;
      let blown = false;
      let frame = 0;
      const stop = () => {
        cancelAnimationFrame(frame);
        source?.pause();
        gl.clear(gl.COLOR_BUFFER_BIT);
      };
      const blow = () => {
        if (blown) return;
        blown = true;
        if (source) source.playbackRate = fast;
        burst.current();
      };
      const draw = () => {
        const seconds = (performance.now() - began) / 1000;
        const now = source?.currentTime ?? 0;
        // The film sets the moment; the clock only steps in when the film does not run.
        if (now >= BURST_AT - 0.03 || seconds > slow + 1) blow();
        if (seconds > lasts || source?.ended) {
          stop();
          over.current();
          return;
        }
        frame = requestAnimationFrame(draw);
        const ready = !!source && source.readyState >= 2;
        const covered = now > 4.4;
        try {
          if (ready && now !== shown) {
            shown = now;
            gl.activeTexture(gl.TEXTURE0);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, source);
          } else if (ready) return;
          if (man && !covered && man.readyState >= 2 && man.currentTime !== seen) {
            seen = man.currentTime;
            gl.activeTexture(gl.TEXTURE1);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, man);
          }
        } catch {
          gl.uniform4f(at.stand, 0, 0, 0, 0);
        }
        gl.uniform1f(at.matte, matte);
        gl.uniform1f(at.front, covered ? 0 : 1);
        gl.uniform1f(at.ready, ready ? 1 : 0);
        gl.uniform1f(at.at, now);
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
    if (!stop) {
      burst.current();
      over.current();
    }
    return stop;
  }, [from]);

  return (
    <div ref={layer} className="avatar-burst" aria-hidden="true">
      <video ref={film} src={phone ? '/avatar/smoke-phone.mp4' : '/avatar/smoke.mp4'} muted={muted} playsInline preload="auto" />
      <canvas ref={canvas} />
    </div>
  );
});
SmokeBurst.displayName = 'SmokeBurst';

export default SmokeBurst;
