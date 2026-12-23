import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { AvatarOptions } from '@/lib/siteSettings';

type Props = {
  src: string;
  background: AvatarOptions['clipBackground'];
  visible: boolean;
  muted: boolean;
  /** The person walks in from the right edge or out past the left edge during this clip. */
  walk?: 'in' | 'out';
};

const smooth = (value: number) => {
  const t = Math.min(Math.max(value, 0), 1);
  return t * t * (3 - 2 * t);
};
/** On a screen wider than the clip: how far to its side the clip stands, from -1 (left edge) to 1 (right edge). */
const sideAt = (walk: Props['walk'], progress: number) => {
  if (walk === 'in') return 1 - smooth(progress / 0.62);
  if (walk === 'out') return -smooth((progress - 0.42) / 0.56);
  return 0;
};

const KEY = { green: [0, 1, 0], blue: [0, 0, 1] } as const;
const VERTEX = 'attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }';
// Measures how much of the backdrop colour (read from the clip's own top corner) is mixed into
// each pixel, then takes exactly that much away. Hair and edges stay clean, without a green rim.
const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D t; uniform vec3 k;
float excess(vec3 c){ vec3 rest = c * (1. - k); return dot(c, k) - max(rest.r, max(rest.g, rest.b)); }
void main(){ vec3 c = texture2D(t, uv).rgb;
  vec3 screen = texture2D(t, vec2(.015, .02)).rgb;
  float full = excess(screen);
  if (full < .15) { screen = k * .7; full = .7; }
  float mixed = clamp(excess(c) / (full * .9), 0., 1.);
  float alpha = smoothstep(.06, .97, 1. - mixed);
  vec3 person = max(c - screen * mixed, 0.);
  person -= k * max(excess(person), 0.);
  gl_FragColor = vec4(min(person, vec3(alpha)), alpha); }`;

/** A talking clip whose green or blue background is removed while it plays. */
const LiveClip = forwardRef<HTMLVideoElement, Props>(({ src, background, visible, muted, walk }, ref) => {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [plain, setPlain] = useState(background === 'none');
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

    let frame = 0;
    let drawnAt = -1;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      // A picture that has not changed is not drawn again: the clip runs smoother.
      if (source.readyState < 2 || source.currentTime === drawnAt) return;
      drawnAt = source.currentTime;
      if (surface.width !== source.videoWidth || surface.height !== source.videoHeight) {
        surface.width = source.videoWidth;
        surface.height = source.videoHeight;
        gl.viewport(0, 0, surface.width, surface.height);
      }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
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

  // Keep the walk in step with the clip itself, so a slow connection cannot pull them apart.
  useEffect(() => {
    const source = video.current;
    const frameBox = box.current;
    if (!source || !frameBox) return undefined;
    let frame = 0;
    let placedAt = '';
    const place = () => {
      if (walk) frame = requestAnimationFrame(place);
      const now = `${source.currentTime} ${window.innerWidth} ${window.innerHeight} ${source.videoWidth}`;
      if (now === placedAt) return;
      placedAt = now;
      const room = Math.max(0, ((frameBox.parentElement?.clientWidth ?? 0) - frameBox.offsetWidth) / 2);
      const progress = source.duration ? source.currentTime / source.duration : 0;
      frameBox.style.transform = `translateX(calc(-50% + ${(room * sideAt(walk, progress)).toFixed(1)}px))`;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [walk]);

  const readShape = () => {
    const source = video.current;
    if (source?.videoWidth) box.current?.style.setProperty('--clip-shape', String(source.videoWidth / source.videoHeight));
  };

  return (
    <div className="avatar-live" data-visible={visible}>
      <div ref={box} className="avatar-clip">
      <video ref={video} src={src} crossOrigin={background === 'none' ? undefined : 'anonymous'} playsInline preload="auto" muted={muted} onLoadedMetadata={readShape} style={{ opacity: plain ? 1 : 0 }} />
      {background !== 'none' && <canvas ref={canvas} aria-hidden="true" style={{ opacity: plain ? 0 : 1 }} />}
      </div>
    </div>
  );
});
LiveClip.displayName = 'LiveClip';

export default LiveClip;
