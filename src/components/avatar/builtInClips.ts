import walks from '@/lib/avatarWalks.json';

/**
 * What the site knows about its own clips. Your uploaded clips work without any of this.
 * `edges` holds, frame by frame, how far the leading edge (walking in) or the trailing edge (walking
 * out) of the person is from the middle of the clip, measured in clip heights.
 */
type Walk = { fps: number; edges: (number | null)[] };
const WALKS: Record<string, Walk> = walks;
/** Every clip is filmed 16:9 around the middle; the walk-out has extra floor added on its left. */
const FILM_SHAPE = 16 / 9;

const nameOf = (url: string) => /^\/avatar\/([1-4]-(?:walk-in|talk|walk-out|press))\.mp4$/.exec(url)?.[1];

/** Width and height of the part of the stage a clip can use, as CSS lays it out. */
export type StageBox = { width: number; height: number };

/** Upright screens get a lighter copy that holds only the middle, equally sharp. */
export const clipFor = (url: string, box: StageBox) => (nameOf(url) && box.width <= box.height ? url.replace('.mp4', '-phone.mp4') : url);

// On a stage wider than the film, the clip stands against its right edge.
const sidesOf = ({ width, height }: StageBox) => {
  const right = Math.min(width / height, FILM_SHAPE) / 2;
  return { right, left: width / height - right };
};

/** The moment just before the person steps into view, so nobody waits in front of an empty stage. */
export const startOf = (url: string, box: StageBox) => {
  const walk = WALKS[nameOf(url) ?? ''];
  if (!walk || !url.includes('walk-in')) return 0;
  const { right } = sidesOf(box);
  let frame = 0;
  walk.edges.forEach((edge, position) => {
    if (edge !== null && edge > right && position < walk.edges.length / 2) frame = position;
  });
  return frame / walk.fps;
};

/** The moment the person is completely out of view, or 0 when the clip simply plays to its end. */
export const goneAt = (url: string, box: StageBox) => {
  const walk = WALKS[nameOf(url) ?? ''];
  if (!walk || !url.includes('walk-out')) return 0;
  const { left } = sidesOf(box);
  const frame = walk.edges.findIndex((edge) => edge === null || edge < -left);
  return frame > 0 ? frame / walk.fps : 0;
};
