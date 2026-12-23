import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { AvatarOptions } from '@/lib/siteSettings';

type Props = {
  src: string;
  background: AvatarOptions['clipBackground'];
  visible: boolean;
  /** The clip before the visible one, while it fades away on top of it. */
  fading?: boolean;
  muted: boolean;
  loop?: boolean;
  /** Set to let the person turn into vapour over this many seconds. */
  dissolve?: number;
  /** The button in this film sinks in: a little at the press, fully when `deep` is set. */
  push?: { x: number; y: number; deep: boolean } | null;
};

const KEY = { green: [0, 1, 0], blue: [0, 0, 1] } as const;
const VERTEX = 'attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }';
// Measures how much of the backdrop colour (read from the clip's own top corner) is mixed into
// each pixel, then takes exactly that much away. Hair and edges stay clean, without a green rim.
// High precision matters: phones really use the low one, and then the picture turns soft and blocky.
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv; uniform sampler2D t; uniform vec3 k; uniform float gone; uniform float shape; uniform float wide; uniform vec3 push;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float cloud(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
float excess(vec3 c){ vec3 rest = c * (1. - k); return dot(c, k) - max(rest.r, max(rest.g, rest.b)); }
void main(){
  // Turning into vapour: the picture is drawn up in soft curls while patches of it thin out.
  vec2 at = uv; float left = 1.;
  if (gone > 0.) {
    vec2 q = vec2(uv.x * shape, uv.y); float n = cloud(q * 7. + vec2(0., gone * 1.6));
    vec2 curl = vec2(cloud(q * 5. + 11. + gone) - .5, cloud(q * 5. + 23. - gone) - .3);
    at += curl * vec2(.10 / shape, .13) * gone * gone;
    left = (1. - smoothstep(n * .62, n * .62 + .38, gone));
  }
  float sunk = 0.;
  if (push.z > 0.) {
    vec2 b = (at - push.xy) * vec2(shape, 1.); float r = length(b);
    sunk = push.z * (1. - smoothstep(.050, .058, r));
    at += (at - push.xy) * .085 * sunk + vec2(0., -.0012) * sunk;
  }
  vec3 c = texture2D(t, at).rgb;
  vec3 screen = texture2D(t, vec2(.015, .02)).rgb;
  c *= 1. - .13 * sunk;
  float full = excess(screen);
  if (full < .15) { screen = k * .7; full = .7; }
  float mixed = clamp(excess(c) / (full * .9), 0., 1.);
  float alpha = smoothstep(.06, .97, 1. - mixed);
  vec3 person = max(c - screen * mixed, 0.);
  person -= k * max(excess(person), 0.);
  // Light bounced off the backdrop tints skin and hair along the outline; take that out there only.
  float edge = max(max(excess(texture2D(t, at + vec2(.004, 0.)).rgb), excess(texture2D(t, at - vec2(.004, 0.)).rgb)),
    max(excess(texture2D(t, at + vec2(0., .007)).rgb), excess(texture2D(t, at - vec2(0., .007)).rgb))) / full;
  float limit = person.r > person.b ? (person.r + person.b) * .5 + .02 : person.g;
  if (k.g > .5) person.g = mix(person.g, min(person.g, limit), smoothstep(.1, .5, edge));
  // Taking a little too much green leaves a pink rim on white and black clothes: bring it back to grey.
  if (k.g > .5) person.g = mix(person.g, max(person.g, min(person.r, person.b)), smoothstep(.02, .2, max(edge, mixed)));
  // The lower right of the built-in wide films is empty backdrop: only what is solid counts there.
  if (wide > .5 && at.x > .875 && at.x < .937 && at.y > .785 && at.y < .88) {
    float solid = smoothstep(.66, .97, alpha); person *= solid / max(alpha, .001); alpha = solid;
  }
  gl_FragColor = vec4(min(person, vec3(alpha)), alpha) * left; }`;

/** A talking clip whose green or blue background is removed while it plays. */
const LiveClip = forwardRef<HTMLVideoElement, Props>(({ src, background, visible, fading = false, muted, loop = false, dissolve = 0, push = null }, ref) => {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [plain, setPlain] = useState(background === 'none');
  const dissolving = useRef({ seconds: 0, since: 0 });
  useEffect(() => {
    dissolving.current = { seconds: dissolve, since: performance.now() };
  }, [dissolve]);
  const pushing = useRef(push);
  pushing.current = push;
  useImperativeHandle(ref, () => video.current as HTMLVideoElement);

  useEffect(() => {
    if (background === 'none') {
      setPlain(true);
      return undefined;
    }
    setPlain(false);
    const source = video.current;
    const surface = canvas.current;
    const gl = surface?.getContext('webgl', { premultipliedAlpha: true, alpha: true });
    if (!source || !surface || !gl) {
      setPlain(true);
      return undefined;
    }
    const program = gl.createProgram()!;
    ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).forEach(([type, code]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(program, 'k'), KEY[background]);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    ([[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const)
      .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D, name, value));

    const gone = gl.getUniformLocation(program, 'gone');
    const shape = gl.getUniformLocation(program, 'shape');
    const wide = gl.getUniformLocation(program, 'wide');
    const sink = gl.getUniformLocation(program, 'push');
    let sunk = 0;
    let frame = 0;
    let drawnAt = -1;
    let goneAt = -1;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      // A picture that has not changed is not drawn again: the clip runs smoother.
      const { seconds, since } = dissolving.current;
      const part = seconds ? Math.min(1, (performance.now() - since) / (seconds * 1000)) : 0;
      if (source.readyState < 2 || (source.currentTime === drawnAt && part === goneAt)) return;
      const fresh = source.currentTime !== drawnAt;
      drawnAt = source.currentTime;
      if (surface.width !== source.videoWidth || surface.height !== source.videoHeight) {
        surface.width = source.videoWidth;
        surface.height = source.videoHeight;
        gl.viewport(0, 0, surface.width, surface.height);
      }
      try {
        if (part !== goneAt) {
          goneAt = part;
          gl.uniform1f(gone, part);
        }
        gl.uniform1f(shape, surface.width / surface.height);
        gl.uniform1f(wide, /^\/avatar\/[124]-/.test(src) && surface.width > surface.height * 1.5 ? 1 : 0);
        const button = pushing.current;
        if (button || sunk) {
          const goal = button ? (button.deep ? 1 : 0.4) : 0;
          sunk += (goal - sunk) * (button?.deep ? 0.35 : 0.2);
          gl.uniform3f(sink, button?.x ?? 0, button?.y ?? 0, sunk);
        }
        if (fresh) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } catch {
        // The clip's server does not allow reading its pixels: show the clip as it is.
        cancelAnimationFrame(frame);
        setPlain(true);
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [src, background]);

  const readShape = () => {
    const source = video.current;
    if (source?.videoWidth) box.current?.style.setProperty('--clip-shape', String(source.videoWidth / source.videoHeight));
  };

  return (
    <div className="avatar-live" data-visible={visible} data-fading={fading} style={plain && dissolve ? { opacity: 0, transition: `opacity ${dissolve}s ease` } : undefined}>
      <div ref={box} className="avatar-clip">
      <video ref={video} src={src} crossOrigin={background === 'none' ? undefined : 'anonymous'} playsInline preload="auto" muted={muted} loop={loop} onLoadedMetadata={readShape} style={{ opacity: plain ? 1 : 0 }} />
      {background !== 'none' && <canvas ref={canvas} aria-hidden="true" style={{ opacity: plain ? 0 : 1 }} />}
      </div>
    </div>
  );
});
LiveClip.displayName = 'LiveClip';

export default LiveClip;
