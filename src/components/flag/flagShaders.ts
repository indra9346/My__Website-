// The cloth and the person. All sizes are in CSS pixels of the scene.

export const CLOTH_VERTEX = /* glsl */ `
uniform float time; uniform float wind; uniform vec2 size; uniform float open; uniform float gust; uniform vec3 hand;
varying vec2 at; varying vec3 facing; varying float depth;
// Where a point of the cloth is right now. The edge at the pole is tied; the far edge swings free.
vec3 cloth(vec2 p) {
  float u = p.x, v = p.y, t = time;
  float free = pow(u, .82) * (1. - .35 * exp(-u * 9.));
  float force = wind * (1. + gust * .55);
  float wave = sin(5.4 * u - t * 2.5 + v * 1.5) * .56
    + sin(9.7 * u - t * 3.9 - v * 2.3 + sin(t * .7) * .8) * .25
    + sin(2.6 * u - t * 1.25 + v * 3.1) * .34
    + sin(17. * u - t * 6.1 + v * 4.6) * .055;
  float z = wave * free * size.x * .185 * (.35 + force);
  // The pointer presses the cloth in, like a hand.
  vec2 d = (p - hand.xy) * vec2(1., size.y / size.x);
  z -= hand.z * exp(-dot(d, d) * 14.) * size.x * .16 * free;
  float slack = 1. - .055 * force * u - .02 * sin(t * 1.7) * u;
  float droop = (.05 + .16 * (1. - clamp(force, 0., 1.))) * u * u * (1. + .25 * sin(t * 1.1));
  float x = size.x * u * slack * mix(.14, 1., open);
  z *= mix(2.2, 1., open);
  float flutter = sin(8. * u - t * 3.3) * .012 * free * force;
  return vec3(x, -size.y * (v + droop * mix(1.7, 1., open) + flutter + .012 * sin(v * 3.14159) * (1. - u)), z);
}
void main() {
  at = vec2(uv.x, 1. - uv.y);
  vec3 here = cloth(at);
  vec3 along = cloth(at + vec2(.006, 0.)) - here;
  vec3 down = cloth(at + vec2(0., .006)) - here;
  facing = normalize(cross(down, along));
  depth = here.z / size.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(here, 1.);
}`;

export const CLOTH_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 base; uniform vec2 size; uniform float turn; uniform float shown;
uniform sampler2D printA; uniform sampler2D printB; uniform sampler2D mediaA; uniform sampler2D mediaB;
// x: 0 none, 1 cover, 2 contain; y: shape of the picture; z: shade
uniform vec3 lookA; uniform vec3 lookB;
varying vec2 at; varying vec3 facing; varying float depth;
vec3 face(sampler2D print, sampler2D media, vec3 look, vec2 p) {
  vec3 c = base;
  if (look.x > .5) {
    float r = look.y / (size.x / size.y);
    vec2 s = look.x < 1.5 ? (r > 1. ? vec2(1. / r, 1.) : vec2(1., r)) : (r > 1. ? vec2(1., r) : vec2(1. / r, 1.));
    vec2 q = (p - .5) * s + .5;
    if (q.x >= 0. && q.x <= 1. && q.y >= 0. && q.y <= 1.) c = texture2D(media, vec2(q.x, 1. - q.y)).rgb * (1. - look.z);
  }
  vec4 ink = texture2D(print, vec2(p.x, 1. - p.y));
  return mix(c, ink.rgb, ink.a);
}
void main() {
  // The next face runs along the cloth with the wind.
  float swap = smoothstep(0., .22, turn * 1.22 - at.x);
  vec3 c = swap <= 0. ? face(printA, mediaA, lookA, at) : swap >= 1. ? face(printB, mediaB, lookB, at)
    : mix(face(printA, mediaA, lookA, at), face(printB, mediaB, lookB, at), swap);
  vec2 side = min(at, 1. - at) * size;
  float hem = min(side.x, side.y);
  c *= 1. - .22 * smoothstep(1.6, .4, abs(hem - 7.));
  // The strong band the ropes are tied to.
  c = mix(c, vec3(.86, .83, .76), smoothstep(8.5, 7.5, at.x * size.x));
  vec3 n = normalize(facing);
  if (!gl_FrontFacing) n = -n;
  vec3 sun = normalize(vec3(-.45, .55, .75));
  float light = dot(n, sun);
  float fold = clamp(.62 + depth * 1.9, .55, 1.12);
  vec2 thread = at * size;
  float weave = .985 + .015 * sin(thread.x * 2.1) * sin(thread.y * 2.1);
  c *= (.42 + .82 * max(light, 0.)) * mix(1., fold, .7) * weave;
  // Light runs over dark cloth as a soft sheen; that is what makes the folds readable.
  float glint = pow(max(dot(n, normalize(sun + vec3(0., 0., 1.))), 0.), 22.);
  float rim = pow(1. - abs(n.z), 2.);
  c += vec3(1., .96, .88) * (glint * .20 + rim * .22 * max(light + .25, 0.) + .07 * smoothstep(.45, .95, light));
  float edge = smoothstep(0., 1.3, hem);
  gl_FragColor = vec4(c, 1.) * edge * shown;
}`;

export const PERSON_VERTEX = /* glsl */ `
varying vec2 at;
void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

// Takes the green backdrop out of the clip; the same measure as the intro uses (LiveClip.tsx).
export const PERSON_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D clip; uniform float shown; varying vec2 at;
float excess(vec3 c) { return c.g - max(c.r, c.b); }
void main() {
  vec3 c = texture2D(clip, at).rgb;
  vec3 back = texture2D(clip, vec2(.02, .98)).rgb;
  float full = max(excess(back), .15);
  float mixed = clamp(excess(c) / (full * .9), 0., 1.);
  float alpha = smoothstep(.06, .97, 1. - mixed);
  vec3 person = max(c - back * mixed, 0.);
  person.g -= max(excess(person), 0.);
  person.g = mix(person.g, max(person.g, min(person.r, person.b)), smoothstep(.02, .2, mixed));
  gl_FragColor = vec4(min(person, vec3(alpha)), alpha) * shown * smoothstep(0., .2, at.y);
}`;
