import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ThemeOptions } from '@/lib/siteSettings';

// One soft sheet of folded silk lying behind the page: real 3D relief, no loose objects.
const vertexShader = /* glsl */ `
  uniform float uTime, uFold, uScroll;
  varying float vHeight;
  varying vec3 vNormalW, vViewDir;
  varying vec2 vUv;
  float fold(vec2 p) {
    float a = sin(p.x * 0.42 * uFold + p.y * 0.30 * uFold + uTime * 0.32 + uScroll);
    float b = sin(p.x * 0.23 * uFold - p.y * 0.58 * uFold - uTime * 0.21 + uScroll * 0.6);
    float c = sin((p.x + p.y) * 0.85 * uFold + a * 1.4 + uTime * 0.16);
    return (a * 0.62 + b * 0.5 + c * 0.2) / sqrt(uFold);
  }
  void main() {
    vec3 p = position;
    float e = 0.06;
    float h = fold(p.xy);
    vec3 n = normalize(vec3(h - fold(p.xy + vec2(e, 0.0)), h - fold(p.xy + vec2(0.0, e)), e));
    p.z += h;
    vHeight = h;
    vUv = uv;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * n);
    vViewDir = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 uBase, uTint, uShine;
  uniform float uStrength;
  varying float vHeight;
  varying vec3 vNormalW, vViewDir;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 light = normalize(vec3(-0.45, 0.65, 0.62));
    float diffuse = dot(n, light);
    float shine = pow(max(dot(n, normalize(light + normalize(vViewDir))), 0.0), 38.0);
    // fine gold threads that follow the relief like contour lines
    float line = abs(fract(vHeight * 5.0) - 0.5);
    float thread = 1.0 - smoothstep(0.0, fwidth(vHeight * 5.0) * 1.3, 0.5 - line);
    vec3 colour = mix(uTint, uBase, smoothstep(0.15, 0.95, diffuse));
    colour = mix(colour, uShine, shine * 0.55 + thread * 0.42);
    // calm on the left and in the middle where the words are, fuller at the right and bottom
    float place = mix(0.42, 1.0, smoothstep(0.25, 0.95, vUv.x)) * mix(1.0, 0.6, smoothstep(0.35, 0.9, vUv.y));
    gl_FragColor = vec4(colour, uStrength * place);
  }
`;

const STRENGTH = { soft: 0.42, medium: 0.62, rich: 0.85 } as const;
const FOLD = { small: 1.7, medium: 1.15, large: 0.75 } as const;
const SPEED = { still: 0, calm: 1, lively: 2.2 } as const;

const Waves = ({ light, options, still }: { light: boolean; options: ThemeOptions; still: boolean }) => {
  const { invalidate } = useThree();
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    uTime: { value: 0 }, uScroll: { value: 0 }, uFold: { value: 1 }, uStrength: { value: 0.5 },
    uBase: { value: new THREE.Color() }, uTint: { value: new THREE.Color() }, uShine: { value: new THREE.Color() },
  }), []);

  useEffect(() => {
    // The shader writes screen colours directly, so the hex values are taken as they are.
    const set = (colour: THREE.Color, hex: string) => colour.setStyle(hex, THREE.LinearSRGBColorSpace);
    set(uniforms.uBase.value, light ? '#fdfbf5' : '#13203a');
    set(uniforms.uTint.value, light ? '#ead9a8' : '#0b1326');
    set(uniforms.uShine.value, light ? '#d3aa4a' : '#2a7f96');
    uniforms.uStrength.value = STRENGTH[options.patternStrength];
    uniforms.uFold.value = FOLD[options.patternSize];
    invalidate();
  }, [light, options.patternStrength, options.patternSize, uniforms, invalidate]);

  useEffect(() => {
    if (!still) return undefined;
    const redraw = () => invalidate();
    window.addEventListener('scroll', redraw, { passive: true });
    return () => window.removeEventListener('scroll', redraw);
  }, [still, invalidate]);

  useFrame((_, delta) => {
    if (!still) uniforms.uTime.value += Math.min(delta, 0.05) * SPEED[options.patternMotion];
    uniforms.uScroll.value = (window.scrollY / window.innerHeight) * 0.45;
  });

  return (
    <mesh rotation={[-0.62, 0, 0.12]} position={[0, -0.4, 0]}>
      <planeGeometry args={[34, 24, 190, 134]} />
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} />
    </mesh>
  );
};

const WavesScene = ({ light, options, still, paused }: { light: boolean; options: ThemeOptions; still: boolean; paused: boolean }) => (
  <Canvas
    flat
    dpr={[1, 1.5]}
    camera={{ position: [0, 0, 12], fov: 42 }}
    gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
    frameloop={paused ? 'never' : still ? 'demand' : 'always'}
    style={{ pointerEvents: 'none' }}
    // Drawn once at the start even while paused: the first picture is the slow one.
    onCreated={({ gl, scene, camera }) => gl.render(scene, camera)}
  >
    <Waves light={light} options={options} still={still} />
  </Canvas>
);

export default WavesScene;
