import * as THREE from 'three';
import type { FlagCounts, FlagOptions, FlagSlide } from '@/lib/flagSettings';
import { CLOTH_FRAGMENT, CLOTH_VERTEX, PERSON_FRAGMENT, PERSON_VERTEX } from './flagShaders';
import { PRINT, loadPicture, printSlide } from './printFlag';

/** The clip: its shape, and where the middle of the pole is in it. */
export const CLIP = { shape: 760 / 1688, pole: 0.645, poleWidth: 0.021 };
const FLAG_SHAPE = PRINT.height / PRINT.width;

export type Layout = { person: { left: number; top: number; width: number; height: number }; pole: { x: number; width: number }; flag: { x: number; top: number; width: number; height: number } };

/** Where everything stands in a scene of this size. The page places the still picture with the same numbers. */
export const layoutOf = (width: number, height: number, flag: Pick<FlagOptions, 'size' | 'showPerson'>): Layout => {
  const tall = height * 0.82;
  const wide = tall * CLIP.shape;
  const left = flag.showPerson ? Math.max(-0.05 * wide, 0) : -CLIP.pole * wide + 10;
  const x = left + CLIP.pole * wide;
  const poleWidth = CLIP.poleWidth * wide;
  const room = width - x - poleWidth / 2 - 14;
  const flagWidth = Math.min(room, (height * 0.62) / FLAG_SHAPE) * (flag.size / 100);
  return {
    person: { left, top: height - tall, width: wide, height: tall },
    pole: { x, width: poleWidth },
    flag: { x: x + poleWidth / 2, top: height * 0.045, width: flagWidth, height: flagWidth * FLAG_SHAPE },
  };
};

type Face = { slide: FlagSlide; print: THREE.Texture; media: THREE.Texture | null; video: HTMLVideoElement | null; shape: number };

const blank = () => {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  texture.needsUpdate = true;
  return texture;
};

// Colours go to the screen exactly as printed: nothing here converts between colour spaces.
const plain = <T extends THREE.Texture>(texture: T): T => {
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
};

/** The tower, the pole and the flag on one canvas. Made once; options, faces and size can change. */
export class TowerScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 10, 6000);
  private empty = blank();
  private cloth: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private person: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private pole: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private rings: THREE.Mesh[] = [];
  private clip: HTMLVideoElement | null = null;
  private faces: Face[] = [];
  private index = 0;
  private sinceTurn = 0;
  private turning = -1;
  private clock = 0;
  private last = 0;
  private opened = 0;
  private frame = 0;
  private running = false;
  private edition = 0;
  private press = { x: 0.5, y: 0.5, force: 0, goal: 0 };
  private box = { width: 1, height: 1 };
  private gone = false;

  constructor(
    canvas: HTMLCanvasElement,
    private flag: FlagOptions,
    private still: boolean,
    private onFace: (slide: FlagSlide) => void,
    private onPerson: () => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0, 0);
    const overlay = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    this.cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, 90, 56),
      new THREE.ShaderMaterial({
        vertexShader: CLOTH_VERTEX,
        fragmentShader: CLOTH_FRAGMENT,
        side: THREE.DoubleSide,
        ...overlay,
        depthTest: true,
        depthWrite: true,
        uniforms: {
          time: { value: 3 }, wind: { value: 0.5 }, size: { value: new THREE.Vector2(1, 1) }, open: { value: still ? 1 : 0 }, gust: { value: 0 }, hand: { value: new THREE.Vector3(0.5, 0.5, 0) },
          base: { value: new THREE.Color() }, turn: { value: 0 }, shown: { value: 0 },
          printA: { value: this.empty }, printB: { value: this.empty }, mediaA: { value: this.empty }, mediaB: { value: this.empty },
          lookA: { value: new THREE.Vector3() }, lookB: { value: new THREE.Vector3() },
        },
      }),
    );
    this.person = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({ vertexShader: PERSON_VERTEX, fragmentShader: PERSON_FRAGMENT, ...overlay, uniforms: { clip: { value: this.empty }, shown: { value: 0 } } }),
    );
    // The pole goes on above the picture of the person, in the same grey steel.
    const steel = new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 n; varying vec2 at; void main(){ n = normalize(normalMatrix * normal); at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 n; varying vec2 at; void main(){ float l = .30 + .33 * max(dot(n, normalize(vec3(-.35, .1, .9))), 0.) - .10 * smoothstep(.2, 1., n.x); gl_FragColor = vec4(vec3(.93, .96, 1.) * l, 1.); }',
      depthTest: false,
      depthWrite: false,
    });
    this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 20), steel);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), steel);
    this.rings = [ball, ...[0, 1, 2].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), steel))];
    this.person.renderOrder = 0;
    this.pole.renderOrder = 1;
    this.cloth.renderOrder = 2;
    this.rings.forEach((ring, index) => {
      ring.renderOrder = index ? 3 : 1;
    });
    [this.person, this.pole, this.cloth, ...this.rings].forEach((mesh) => {
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    });
    this.setOptions(flag);
  }

  setOptions(flag: FlagOptions) {
    this.flag = flag;
    const { uniforms } = this.cloth.material;
    uniforms.base.value.set(flag.cloth).convertLinearToSRGB();
    uniforms.wind.value = 0.12 + (flag.wind / 100) * 1.05;
    this.person.visible = flag.showPerson;
    this.resize(this.box.width, this.box.height);
  }

  setClip(video: HTMLVideoElement | null) {
    if (video === this.clip) return;
    this.clip = video;
    this.person.material.uniforms.shown.value = 0;
    if (!video) return;
    if (this.running) video.play().catch(() => {});
    const texture = plain(new THREE.VideoTexture(video));
    this.person.material.uniforms.clip.value = texture;
  }

  /** Prints all faces anew, and swaps them in once every one of them is ready. */
  async setSlides(slides: FlagSlide[], counts: FlagCounts) {
    const edition = ++this.edition;
    const faces = (await Promise.all(slides.map((slide) => this.makeFace(slide, counts)))).filter((face): face is Face => !!face);
    if (this.gone || edition !== this.edition) {
      faces.forEach((face) => this.dropFace(face));
      return;
    }
    const old = this.faces;
    const before = old[this.index]?.slide.id;
    this.faces = faces;
    this.index = Math.max(0, faces.findIndex((face) => face.slide.id === before));
    this.turning = -1;
    this.sinceTurn = 0;
    this.showFaces();
    old.forEach((face) => this.dropFace(face));
    if (!this.running) this.draw();
  }

  private async makeFace(slide: FlagSlide, counts: FlagCounts): Promise<Face | null> {
    const print = plain(new THREE.CanvasTexture(await printSlide(slide, this.flag, counts)));
    print.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const face: Face = { slide, print, media: null, video: null, shape: 1 };
    if (slide.background === 'image') {
      const image = await loadPicture(slide.media);
      if (!image) return null;
      face.media = plain(new THREE.Texture(image));
      face.media.anisotropy = print.anisotropy;
      face.media.needsUpdate = true;
      face.shape = image.naturalWidth / image.naturalHeight || 1;
    } else if (slide.background === 'video') {
      const video = document.createElement('video');
      if (/^https:/i.test(slide.media)) video.crossOrigin = 'anonymous';
      Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', src: slide.media });
      const ready = await new Promise<boolean>((done) => {
        const timer = window.setTimeout(() => done(false), 15000);
        video.onloadeddata = () => {
          window.clearTimeout(timer);
          done(true);
        };
        video.onerror = () => {
          window.clearTimeout(timer);
          done(false);
        };
      });
      if (!ready) {
        print.dispose();
        return null;
      }
      face.video = video;
      face.media = plain(new THREE.VideoTexture(video));
      face.shape = video.videoWidth / video.videoHeight || 1;
    }
    return face;
  }

  private dropFace(face: Face) {
    face.print.dispose();
    face.media?.dispose();
    if (face.video) {
      face.video.pause();
      face.video.removeAttribute('src');
      face.video.load();
    }
  }

  private showFaces() {
    const { uniforms } = this.cloth.material;
    const now = this.faces[this.index];
    const next = this.faces[(this.index + 1) % this.faces.length];
    this.cloth.visible = !!now;
    if (!now) return;
    const put = (face: Face, side: 'A' | 'B') => {
      uniforms[`print${side}`].value = face.print;
      uniforms[`media${side}`].value = face.media ?? this.empty;
      uniforms[`look${side}`].value.set(face.media ? (face.slide.fit === 'cover' ? 1 : 2) : 0, face.shape, face.slide.shade / 100);
    };
    put(now, 'A');
    put(next, 'B');
    uniforms.turn.value = 0;
    this.onFace(now.slide);
    this.playVideos();
  }

  private playVideos() {
    this.faces.forEach((face, index) => {
      if (!face.video) return;
      const wanted = this.running && (index === this.index || (this.turning >= 0 && index === (this.index + 1) % this.faces.length));
      if (wanted) face.video.play().catch(() => {});
      else face.video.pause();
    });
  }

  resize(width: number, height: number) {
    if (width < 2 || height < 2) return;
    this.box = { width, height };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    // One unit is one pixel at the depth of the pole.
    const far = height * 2.1;
    this.camera.fov = (2 * Math.atan(height / 2 / far) * 180) / Math.PI;
    this.camera.aspect = width / height;
    this.camera.position.set(0, 0, far);
    this.camera.far = far * 3;
    this.camera.updateProjectionMatrix();
    const { person, pole, flag } = layoutOf(width, height, this.flag);
    const x = (value: number) => value - width / 2;
    const y = (value: number) => height / 2 - value;
    this.person.scale.set(person.width, person.height, 1);
    this.person.position.set(x(person.left + person.width / 2), y(person.top + person.height / 2), 0);
    const bottom = this.flag.showPerson ? person.top + 2 : height;
    const top = Math.max(6, flag.top - 12);
    this.pole.scale.set(pole.width, bottom - top, pole.width);
    this.pole.position.set(x(pole.x), y((top + bottom) / 2), 0);
    this.rings[0].scale.setScalar(pole.width * 1.7);
    this.rings[0].position.set(x(pole.x), y(top), 0);
    [0.03, 0.5, 0.97].forEach((part, index) => {
      this.rings[index + 1].scale.set(pole.width * 1.35, Math.max(3, pole.width * 0.45), pole.width);
      this.rings[index + 1].position.set(x(pole.x), y(flag.top + flag.height * part), 0);
    });
    this.cloth.position.set(x(flag.x), y(flag.top), 0);
    this.cloth.material.uniforms.size.value.set(flag.width, flag.height);
    if (!this.running) this.draw();
  }

  /** The pointer over the flag, in parts of its size; null when it has left. */
  touch(x: number, y: number, on: boolean) {
    this.press.goal = on ? 1 : 0;
    if (on) Object.assign(this.press, { x, y });
  }

  start() {
    if (this.running || this.gone) return;
    this.running = true;
    this.last = performance.now();
    this.clip?.play().catch(() => {});
    this.playVideos();
    if (this.still) {
      this.running = false;
      this.draw();
      return;
    }
    const loop = (now: number) => {
      if (!this.running) return;
      this.frame = requestAnimationFrame(loop);
      this.advance(Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.draw();
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.clip?.pause();
    this.playVideos();
  }

  private advance(step: number) {
    const { uniforms } = this.cloth.material;
    // Wind is never even: slow gusts, and one with every change of face.
    this.clock += step;
    const gust = Math.max(0, Math.sin(this.clock * 0.53) * 0.6 + Math.sin(this.clock * 0.29 + 1.3) * 0.5) + (this.turning >= 0 ? Math.sin(this.turning * Math.PI) * 0.9 : 0);
    uniforms.gust.value += (gust - uniforms.gust.value) * Math.min(1, step * 2.2);
    uniforms.time.value += step * (0.35 + (this.flag.speed / 100) * 1.3) * (1 + uniforms.gust.value * 0.25);
    if (this.faces.length) {
      this.opened = Math.min(1, this.opened + step / 1.9);
      uniforms.open.value = 1 - Math.pow(1 - this.opened, 3);
    }
    this.press.force += (this.press.goal - this.press.force) * Math.min(1, step * 5);
    const hand = uniforms.hand.value as THREE.Vector3;
    hand.set(hand.x + (this.press.x - hand.x) * Math.min(1, step * 8), hand.y + (this.press.y - hand.y) * Math.min(1, step * 8), this.press.force);

    if (this.faces.length < 2) return;
    if (this.turning < 0) {
      this.sinceTurn += step;
      if (this.sinceTurn >= this.faces[this.index].slide.seconds) {
        this.turning = 0;
        this.playVideos();
      }
      return;
    }
    this.turning = Math.min(1, this.turning + step / 1.5);
    uniforms.turn.value = this.turning;
    if (this.turning < 1) return;
    this.index = (this.index + 1) % this.faces.length;
    this.turning = -1;
    this.sinceTurn = 0;
    this.showFaces();
  }

  private draw() {
    if (this.gone) return;
    const person = this.person.material.uniforms;
    if (this.clip && this.clip.readyState >= 2 && person.shown.value === 0) {
      person.shown.value = 1;
      this.onPerson();
    }
    this.cloth.material.uniforms.shown.value = this.faces.length ? 1 : 0;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    this.gone = true;
    this.faces.forEach((face) => this.dropFace(face));
    (this.person.material.uniforms.clip.value as THREE.Texture).dispose();
    this.empty.dispose();
    [this.person, this.cloth, this.pole, ...this.rings].forEach((mesh) => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    this.renderer.dispose();
  }
}
