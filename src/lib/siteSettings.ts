import { supabase } from '@/integrations/supabase/client';

// Everything the admin can switch or tune on the public site. Each group is one row
// of portfolio_settings; anything missing or malformed falls back to the defaults
// below, so the site always works, even before the database setup has been run.

export type Visibility = {
  lightGoldTheme: boolean;
  background3d: boolean;
  cardTilt: boolean;
  compactCards: boolean;
  avatarIntro: boolean;
  projectAds: boolean;
  aiModeButton: boolean;
  /** The AI Content page of looping videos, and its buttons. */
  aiContent: boolean;
  aiCorePanel: boolean;
};

/** The wording of the videos page (/ai-content) and of the buttons that lead to it. */
export type VideoPageNames = {
  button: string;
  title: string;
  intro: string;
  /** Show each video's own title on it. */
  showTitles: boolean;
};
export const VIDEO_NAME_LIMITS = { button: 20, title: 40, intro: 140 } as const;

export type ThemeOptions = {
  /** Kept in this group because the database accepts only its three existing groups. */
  videoPage: VideoPageNames;
  goldStrength: 'soft' | 'medium' | 'rich';
  patternStrength: 'soft' | 'medium' | 'rich';
  patternSize: 'small' | 'medium' | 'large';
  patternMotion: 'still' | 'calm' | 'lively';
};

export type AvatarLook = { id: string; name: string; image: string };

export type ScriptPart = {
  id: string;
  label: string;
  text: string;
  /** Your own recording of this part. */
  audioUrl: string;
  /** A finished talking clip of this part. Shown in place of the picture. */
  videoUrl: string;
  enabled: boolean;
};

export type AvatarOptions = {
  looks: AvatarLook[];
  activeLookId: string;
  script: ScriptPart[];
  /** Backdrop of the talking clips that is removed while they play. */
  clipBackground: 'none' | 'green' | 'blue';
  /** Let the still picture stand in for parts that have no clip. */
  allowPicture: boolean;
  voice: { name: string; rate: number; pitch: number; volume: number };
  start: 'auto' | 'button';
  repeat: 'once' | 'every';
  delaySeconds: number;
  enterSeconds: number;
  exitSeconds: number;
  heightPercent: number;
  showCaptions: boolean;
  /** Buttons on the stage. All off: the person has the screen to themselves. */
  showMute: boolean;
  showSkip: boolean;
  /** "Tap to hear me", only while the browser is holding the sound back. */
  showSoundHint: boolean;
  /** Keep the resume buttons in the menu while the intro plays. */
  showResume: boolean;
  showOnMobile: boolean;
};

export type SiteSettings = { visibility: Visibility; theme: ThemeOptions; avatar: AvatarOptions };
export type SettingsGroup = keyof SiteSettings;

export const DEFAULT_SETTINGS: SiteSettings = {
  visibility: {
    lightGoldTheme: true,
    background3d: true,
    cardTilt: true,
    compactCards: true,
    avatarIntro: true,
    projectAds: true,
    aiModeButton: false,
    aiContent: true,
    aiCorePanel: true,
  },
  theme: {
    videoPage: { button: 'Video Content', title: 'Video Content', intro: 'Videos I made with AI. Tap one to watch it with sound.', showTitles: false },
    goldStrength: 'soft',
    patternStrength: 'medium',
    patternSize: 'medium',
    patternMotion: 'calm',
  },
  avatar: {
    looks: [{ id: 'default', name: 'Indra, red polo', image: '/avatar/indra-default.webp' }],
    activeLookId: 'default',
    script: [
      { id: 'walk-in', label: 'Walk in from the right', text: '', audioUrl: '', videoUrl: '/avatar/1-walk-in.mp4', enabled: true },
      {
        id: 'talk',
        label: 'Who I am and what I do',
        text: "Hi, I'm Indra Kumar, a full stack developer from Bengaluru. I design and build complete web products, from the database to the live website. Right now, I'm building real client projects at Hosting Baba. Have a look at my work.",
        audioUrl: '',
        videoUrl: '/avatar/2-talk.mp4',
        enabled: true,
      },
      { id: 'walk-out', label: 'Walk out to the left', text: '', audioUrl: '', videoUrl: '/avatar/3-walk-out.mp4', enabled: true },
    ],
    clipBackground: 'green',
    allowPicture: false,
    voice: { name: '', rate: 0.96, pitch: 0.95, volume: 1 },
    start: 'auto',
    repeat: 'every',
    delaySeconds: 0,
    enterSeconds: 1.8,
    exitSeconds: 1.5,
    heightPercent: 78,
    showCaptions: false,
    showMute: false,
    showSkip: false,
    showSoundHint: true,
    showResume: false,
    showOnMobile: true,
  },
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Only site-relative or https files may be loaded as media. */
export const safeMedia = (value: unknown): string => {
  const url = text(value).trim();
  return /^https:\/\//i.test(url) || /^\/(?!\/)/.test(url) ? url : '';
};

const readVisibility = (raw: unknown): Visibility => {
  const source = isObject(raw) ? raw : {};
  const result = { ...DEFAULT_SETTINGS.visibility };
  (Object.keys(result) as (keyof Visibility)[]).forEach((key) => {
    result[key] = bool(source[key], result[key]);
  });
  return result;
};

const readTheme = (raw: unknown): ThemeOptions => {
  const source = isObject(raw) ? raw : {};
  const base = DEFAULT_SETTINGS.theme;
  const names = isObject(source.videoPage) ? source.videoPage : {};
  const name = (key: 'button' | 'title') => text(names[key]).trim().slice(0, VIDEO_NAME_LIMITS[key]) || base.videoPage[key];
  return {
    // The button and the title can never be blank; the line under the title may be.
    videoPage: {
      button: name('button'),
      title: name('title'),
      intro: text(names.intro, base.videoPage.intro).trim().slice(0, VIDEO_NAME_LIMITS.intro),
      showTitles: bool(names.showTitles, base.videoPage.showTitles),
    },
    goldStrength: oneOf(source.goldStrength, ['soft', 'medium', 'rich'] as const, base.goldStrength),
    patternStrength: oneOf(source.patternStrength, ['soft', 'medium', 'rich'] as const, base.patternStrength),
    patternSize: oneOf(source.patternSize, ['small', 'medium', 'large'] as const, base.patternSize),
    patternMotion: oneOf(source.patternMotion, ['still', 'calm', 'lively'] as const, base.patternMotion),
  };
};

const readAvatar = (raw: unknown): AvatarOptions => {
  const source = isObject(raw) ? raw : {};
  const base = DEFAULT_SETTINGS.avatar;
  const voice = isObject(source.voice) ? source.voice : {};
  const looks = (Array.isArray(source.looks) ? source.looks : [])
    .filter(isObject)
    .map((look, index) => ({ id: text(look.id, `look-${index}`), name: text(look.name, 'Avatar'), image: safeMedia(look.image) }))
    .filter((look) => look.image);
  const usableLooks = looks.length ? looks : base.looks;
  const script = Array.isArray(source.script)
    ? source.script.filter(isObject).map((part, index) => ({
        id: text(part.id, `part-${index}`),
        label: text(part.label),
        text: text(part.text),
        audioUrl: safeMedia(part.audioUrl),
        videoUrl: safeMedia(part.videoUrl),
        enabled: bool(part.enabled, true),
      }))
    : base.script;
  const activeLookId = text(source.activeLookId, base.activeLookId);
  return {
    looks: usableLooks,
    activeLookId: usableLooks.some((look) => look.id === activeLookId) ? activeLookId : usableLooks[0].id,
    script,
    clipBackground: oneOf(source.clipBackground, ['none', 'green', 'blue'] as const, base.clipBackground),
    allowPicture: bool(source.allowPicture, base.allowPicture),
    voice: {
      name: text(voice.name),
      rate: number(voice.rate, base.voice.rate, 0.6, 1.4),
      pitch: number(voice.pitch, base.voice.pitch, 0.5, 1.5),
      volume: number(voice.volume, base.voice.volume, 0, 1),
    },
    start: oneOf(source.start, ['auto', 'button'] as const, base.start),
    repeat: oneOf(source.repeat, ['once', 'every'] as const, base.repeat),
    delaySeconds: number(source.delaySeconds, base.delaySeconds, 0, 15),
    enterSeconds: number(source.enterSeconds, base.enterSeconds, 0.5, 5),
    exitSeconds: number(source.exitSeconds, base.exitSeconds, 0.5, 5),
    heightPercent: number(source.heightPercent, base.heightPercent, 40, 95),
    showCaptions: bool(source.showCaptions, base.showCaptions),
    showMute: bool(source.showMute, base.showMute),
    showSkip: bool(source.showSkip, base.showSkip),
    showSoundHint: bool(source.showSoundHint, base.showSoundHint),
    showResume: bool(source.showResume, base.showResume),
    showOnMobile: bool(source.showOnMobile, base.showOnMobile),
  };
};

export const readSettings = (raw: Partial<Record<SettingsGroup, unknown>>): SiteSettings => ({
  visibility: readVisibility(raw.visibility),
  theme: readTheme(raw.theme),
  avatar: readAvatar(raw.avatar),
});

/** The parts a visitor gets: live clips, plus picture parts only if the admin allows them. */
export const activeParts = (avatar: AvatarOptions) =>
  avatar.script.filter((part) => part.enabled && (part.videoUrl || (avatar.allowPicture && (part.text.trim() || part.audioUrl))));

// ── Storage ──────────────────────────────────────────────────────────────────
export const SETTINGS_QUERY_KEY = ['portfolio-settings'];
const CACHE_KEY = 'portfolio-settings-v1';

// The last settings seen on this device, so a returning visitor never sees the
// previous theme flash before the database answers.
export const cachedSettings = (): SiteSettings => {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return readSettings(isObject(raw) ? raw : {});
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const cacheSettings = (settings: SiteSettings) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(settings));
  } catch {
    /* private mode: nothing to remember */
  }
};

// These tables are newer than the generated database types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const portfolioDb = supabase as any;

type DbError = { code?: string; message: string };
export const isMissingSetup = (error: unknown) => {
  const code = (error as DbError | null)?.code;
  return code === 'PGRST205' || code === '42P01';
};

export const explainDbError = (error: DbError): Error => {
  if (isMissingSetup(error)) return new Error('The database setup for this page has not been run yet.');
  if (error.code === '42501') return new Error('This account is not allowed to change the site. Log in with your admin account.');
  return new Error(error.message || 'Something went wrong. Please try again.');
};

export type SettingsResult = { settings: SiteSettings; ready: boolean };

export const fetchSettings = async (): Promise<SettingsResult> => {
  const { data, error } = await portfolioDb.from('portfolio_settings').select('key,value');
  if (error) {
    if (isMissingSetup(error)) return { settings: DEFAULT_SETTINGS, ready: false };
    throw error;
  }
  const raw: Partial<Record<SettingsGroup, unknown>> = {};
  (data as { key: SettingsGroup; value: unknown }[]).forEach((row) => {
    raw[row.key] = row.value;
  });
  return { settings: readSettings(raw), ready: true };
};

export const saveSettings = async <K extends SettingsGroup>(key: K, value: SiteSettings[K]) => {
  const { data, error } = await portfolioDb
    .from('portfolio_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select('key');
  if (error) throw explainDbError(error);
  if (!data?.length) throw new Error('Nothing was saved. Log out, log in again and retry.');
};

// ── Uploads ──────────────────────────────────────────────────────────────────
const BUCKET = 'portfolio-media';
export type MediaFolder = 'avatar' | 'ads' | 'content';
export const MAX_UPLOAD_MB = 50;
const EXTENSIONS: Record<'image' | 'audio' | 'video', string[]> = {
  image: ['png', 'webp', 'jpg', 'jpeg', 'avif'],
  audio: ['mp3', 'm4a', 'wav', 'ogg', 'webm'],
  video: ['mp4', 'webm'],
};
export const acceptFor = (kind: 'image' | 'audio' | 'video') => EXTENSIONS[kind].map((ext) => `.${ext}`).join(',');

export const uploadMedia = async (file: File, kind: 'image' | 'audio' | 'video', folder: MediaFolder) => {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!EXTENSIONS[kind].includes(extension)) throw new Error(`Use one of these file types: ${EXTENSIONS[kind].join(', ')}.`);
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`The file is larger than ${MAX_UPLOAD_MB} MB.`);
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { cacheControl: '31536000', contentType: file.type || undefined });
  if (error) {
    throw new Error(/bucket not found/i.test(error.message) ? 'The database setup for uploads has not been run yet.' : error.message);
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
};

/** Deletes uploaded files that nothing uses any more. Links to other sites are left alone. */
export const removeMedia = async (urls: (string | null)[]) => {
  const base = supabase.storage.from(BUCKET).getPublicUrl('').data.publicUrl;
  const paths = urls.filter((url): url is string => !!url && url.startsWith(base)).map((url) => decodeURIComponent(url.slice(base.length).replace(/^\//, '')));
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
};
