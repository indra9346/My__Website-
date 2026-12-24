import { bool, isObject, number, oneOf, safeMedia, text } from './readValues';

// What is printed on the flag of the home page, and how the scene behaves.

/** 'typed' shows the value as written; the others are counted live from the projects. */
export const NUMBER_SOURCES = ['typed', 'projects', 'live', 'ongoing', 'clients'] as const;
export type NumberSource = (typeof NUMBER_SOURCES)[number];
export type FlagNumber = { id: string; label: string; source: NumberSource; value: string };

/** One face of the flag. Words can be printed on plain cloth, on a picture or on a video. */
export type FlagSlide = {
  id: string;
  name: string;
  enabled: boolean;
  background: 'cloth' | 'image' | 'video';
  media: string;
  /** Fill the cloth, or show the whole picture. */
  fit: 'cover' | 'contain';
  /** How much the picture is darkened behind the words, in percent. */
  shade: number;
  showLogo: boolean;
  logoSize: number;
  title: string;
  subtitle: string;
  items: string[];
  numbers: FlagNumber[];
  footer: string;
  seconds: number;
  /** Optional first and last day (YYYY-MM-DD), for promotions. */
  from: string;
  until: string;
};

export type FlagOptions = {
  slides: FlagSlide[];
  cloth: string;
  ink: string;
  accent: string;
  /** Empty: the site's own I logo. */
  logo: string;
  size: number;
  wind: number;
  speed: number;
  /** Where a click on the flag leads: '#contact', a page of the site or an https link. */
  link: string;
  showPerson: boolean;
  showSky: boolean;
  showOnMobile: boolean;
};

export const FLAG_LIMITS = { slides: 8, title: 40, subtitle: 80, item: 48, items: 10, numbers: 4, label: 18, value: 12, footer: 60 } as const;

export const DEFAULT_FLAG: FlagOptions = {
  slides: [
    {
      id: 'services',
      name: 'My services',
      enabled: true,
      background: 'cloth',
      media: '',
      fit: 'cover',
      shade: 45,
      showLogo: true,
      logoSize: 34,
      title: 'DEVELOPER',
      subtitle: 'I build it, launch it and promote it',
      items: ['Full stack websites & apps', 'Online stores & ERP systems', 'AI apps & chatbots', 'Digital marketing', 'Ads & promo videos', 'Hosting & support'],
      numbers: [
        { id: 'n1', label: 'Projects', source: 'projects', value: '' },
        { id: 'n2', label: 'Live online', source: 'live', value: '' },
        { id: 'n3', label: 'Ongoing', source: 'ongoing', value: '' },
      ],
      footer: 'WhatsApp +91 93464 76951',
      seconds: 10,
      from: '',
      until: '',
    },
  ],
  cloth: '#12100c',
  ink: '#ffffff',
  accent: '#f1c84b',
  logo: '',
  size: 100,
  wind: 55,
  speed: 50,
  link: '#contact',
  showPerson: true,
  showSky: true,
  // On phones the flag stands in the About section instead (lib/aboutBox.ts).
  showOnMobile: false,
};

export const newSlide = (background: FlagSlide['background']): FlagSlide => ({
  ...DEFAULT_FLAG.slides[0],
  id: crypto.randomUUID(),
  name: background === 'video' ? 'Video' : background === 'image' ? 'Picture' : 'Promotion',
  background,
  showLogo: background === 'cloth',
  title: background === 'cloth' ? 'SPECIAL OFFER' : '',
  subtitle: '',
  items: [],
  numbers: [],
  footer: '',
});

const colour = (value: unknown, fallback: string) => (/^#[0-9a-f]{6}$/i.test(text(value)) ? text(value) : fallback);
const day = (value: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : '');
export const safeLink = (value: unknown) => {
  const link = text(value).trim();
  return /^#[\w-]+$/.test(link) ? link : safeMedia(link);
};

const readSlide = (source: Record<string, unknown>, index: number): FlagSlide => {
  const base = DEFAULT_FLAG.slides[0];
  return {
    id: text(source.id) || `slide-${index}`,
    name: text(source.name, 'Slide').slice(0, 40),
    enabled: bool(source.enabled, true),
    background: oneOf(source.background, ['cloth', 'image', 'video'] as const, 'cloth'),
    media: safeMedia(source.media),
    fit: oneOf(source.fit, ['cover', 'contain'] as const, 'cover'),
    shade: number(source.shade, base.shade, 0, 90),
    showLogo: bool(source.showLogo, true),
    logoSize: number(source.logoSize, base.logoSize, 12, 60),
    title: text(source.title).slice(0, FLAG_LIMITS.title),
    subtitle: text(source.subtitle).slice(0, FLAG_LIMITS.subtitle),
    items: (Array.isArray(source.items) ? source.items : []).map((item) => text(item).slice(0, FLAG_LIMITS.item)).filter((item) => item.trim()).slice(0, FLAG_LIMITS.items),
    numbers: (Array.isArray(source.numbers) ? source.numbers : [])
      .filter(isObject)
      .slice(0, FLAG_LIMITS.numbers)
      .map((item, place) => ({
        id: text(item.id) || `n${place}`,
        label: text(item.label).slice(0, FLAG_LIMITS.label),
        source: oneOf(item.source, NUMBER_SOURCES, 'typed'),
        value: text(item.value).slice(0, FLAG_LIMITS.value),
      })),
    footer: text(source.footer).slice(0, FLAG_LIMITS.footer),
    seconds: number(source.seconds, base.seconds, 3, 120),
    from: day(source.from),
    until: day(source.until),
  };
};

export const readFlag = (raw: unknown): FlagOptions => {
  if (!isObject(raw)) return DEFAULT_FLAG;
  const base = DEFAULT_FLAG;
  return {
    slides: Array.isArray(raw.slides) ? raw.slides.filter(isObject).slice(0, FLAG_LIMITS.slides).map(readSlide) : base.slides,
    cloth: colour(raw.cloth, base.cloth),
    ink: colour(raw.ink, base.ink),
    accent: colour(raw.accent, base.accent),
    logo: safeMedia(raw.logo),
    size: number(raw.size, base.size, 70, 115),
    wind: number(raw.wind, base.wind, 0, 100),
    speed: number(raw.speed, base.speed, 10, 100),
    link: typeof raw.link === 'string' ? safeLink(raw.link) : base.link,
    showPerson: bool(raw.showPerson, base.showPerson),
    showSky: bool(raw.showSky, base.showSky),
    showOnMobile: bool(raw.showOnMobile, base.showOnMobile),
  };
};

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** The faces a visitor sees today. */
export const activeSlides = (flag: FlagOptions, date = today()) =>
  flag.slides.filter((slide) => slide.enabled && (!slide.from || slide.from <= date) && (!slide.until || slide.until >= date) && (slide.background === 'cloth' || slide.media));

type Counted = { Demo: string | null; status: string; category: string };
export const flagNumbers = (projects: Counted[] | undefined): Record<Exclude<NumberSource, 'typed'>, string> | null =>
  projects
    ? {
        projects: String(projects.length),
        live: String(projects.filter((project) => project.Demo?.trim()).length),
        ongoing: String(projects.filter((project) => project.status === 'ongoing').length),
        clients: String(projects.filter((project) => project.category === 'Client Projects' || project.category === 'Freelance').length),
      }
    : null;
export type FlagCounts = ReturnType<typeof flagNumbers>;
