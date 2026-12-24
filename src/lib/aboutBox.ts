import { isObject, number, oneOf, safeMedia, text } from './readValues';
import { activeSlides, safeLink } from './flagSettings';
import type { FlagOptions } from './flagSettings';

// The spot beside the experience list in the About section. Phones and laptops choose separately.

export const BOX_KINDS = ['flag', 'robot', 'image', 'video', 'none'] as const;
export type BoxKind = (typeof BOX_KINDS)[number];
export type BoxView = {
  kind: BoxKind;
  /** Empty: no heading. */
  title: string;
  /** Width in percent of the space there is. */
  size: number;
  /** Which face of the flag; empty: all of them in turn. */
  face: string;
  image: string;
  video: string;
  /** Where a click on the picture or video leads. The flag has its own link. */
  link: string;
};
/** 'small' is every screen where the box takes the full width: phones and tablets. */
export type AboutBox = { small: BoxView; large: BoxView };
export type BoxScreen = keyof AboutBox;

export const BOX_TITLE_LIMIT = 40;
export const BOX_TITLES: Record<BoxKind, string> = { flag: 'What I Do', robot: 'AI Core Interface', image: '', video: '', none: '' };
export const SMALL_SCREEN = '(max-width: 1023px)';

const view = (kind: BoxKind): BoxView => ({ kind, title: BOX_TITLES[kind], size: 100, face: '', image: '', video: '', link: '' });
export const DEFAULT_ABOUT_BOX: AboutBox = { small: view('flag'), large: view('robot') };

const readView = (raw: unknown, base: BoxView): BoxView => {
  if (!isObject(raw)) return base;
  return {
    kind: oneOf(raw.kind, BOX_KINDS, base.kind),
    title: text(raw.title, base.title).slice(0, BOX_TITLE_LIMIT),
    size: number(raw.size, base.size, 50, 100),
    face: text(raw.face),
    image: safeMedia(raw.image),
    video: safeMedia(raw.video),
    link: safeLink(raw.link),
  };
};
export const readAboutBox = (raw: unknown): AboutBox => {
  const source = isObject(raw) ? raw : {};
  return { small: readView(source.small, DEFAULT_ABOUT_BOX.small), large: readView(source.large, DEFAULT_ABOUT_BOX.large) };
};

/** False when nothing is left to show, so the list beside it can take the whole width. */
export const boxHasContent = (view: BoxView, flag: FlagOptions) => {
  if (view.kind === 'flag') return flag.showPerson || activeSlides(flag).length > 0;
  if (view.kind === 'image') return !!view.image;
  if (view.kind === 'video') return !!view.video;
  return view.kind === 'robot';
};
