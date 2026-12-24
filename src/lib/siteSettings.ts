import { supabase } from '@/integrations/supabase/client';
import { bool, isObject, number, oneOf, safeMedia, text } from './readValues';
import { DEFAULT_FLAG, readFlag } from './flagSettings';
import type { FlagOptions } from './flagSettings';
import { DEFAULT_BOT, readBot } from './botSettings';
import type { BotOptions } from './botSettings';
import { DEFAULT_ABOUT_BOX, readAboutBox } from './aboutBox';
import type { AboutBox } from './aboutBox';

export { safeMedia };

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
  /** The box beside the experience list, whatever it holds (theme.aboutBox). */
  aiCorePanel: boolean;
  /** Indra on the tower with the flag, on the home page. */
  homeFlag: boolean;
  /** The assistant behind the I logo. */
  chatBot: boolean;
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
  /** These four are kept in this group because the database accepts only its three existing groups. */
  videoPage: VideoPageNames;
  flag: FlagOptions;
  bot: BotOptions;
  aboutBox: AboutBox;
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
  /** Where the voice comes from. 'auto' uses the clip's own voice until the words are changed. */
  voice: 'auto' | 'clip' | 'spoken';
  enabled: boolean;
};

/** What happens after the last words. */
export type EndingOptions = {
  kind: 'buzzer' | 'walk' | 'fade';
  /** Empty: the site's own film. `pressAt`, `buzzerX` and `buzzerY` only matter for your own film. */
  clipUrl: string;
  pressAt: number;
  buzzerX: number;
  buzzerY: number;
  buzzerImage: string;
  /** Seconds of slow, small outflow before the button gives way and everything bursts out. */
  buildSeconds: number;
  smoke: boolean;
  smokeStrength: number;
  smokeSpeed: number;
  smokeTone: 'white' | 'gold';
  water: boolean;
  waterStrength: number;
  sound: boolean;
  /** Seconds the person takes to dissolve, and the wait between the press and the page. */
  dissolveSeconds: number;
  pageDelay: number;
  watermark: boolean;
  watermarkImage: string;
  watermarkOpacity: number;
  watermarkSize: number;
  watermarkPlace: 'center' | 'left' | 'right';
};

export type AvatarOptions = {
  looks: AvatarLook[];
  activeLookId: string;
  script: ScriptPart[];
  /** Backdrop of the talking clips that is removed while they play. */
  clipBackground: 'none' | 'green' | 'blue';
  /** Let the still picture stand in for parts that have no clip. */
  allowPicture: boolean;
  /** Words without a clip of their own are spoken by the live person, not by a still picture. */
  liveBody: boolean;
  ending: EndingOptions;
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
    homeFlag: true,
    chatBot: true,
  },
  theme: {
    videoPage: { button: 'Video Content', title: 'Video Content', intro: 'Videos I made with AI. Tap one to watch it with sound.', showTitles: false },
    flag: DEFAULT_FLAG,
    bot: DEFAULT_BOT,
    aboutBox: DEFAULT_ABOUT_BOX,
    goldStrength: 'soft',
    patternStrength: 'medium',
    patternSize: 'medium',
    patternMotion: 'calm',
  },
  avatar: {
    looks: [{ id: 'default', name: 'Indra, red polo', image: '/avatar/indra-default.webp' }],
    activeLookId: 'default',
    script: [
      { id: 'walk-in', label: 'Walk in from the right', text: '', audioUrl: '', videoUrl: '/avatar/1-walk-in.mp4', voice: 'auto', enabled: true },
      {
        id: 'talk',
        label: 'Who I am and what I do',
        text: "Hi, I'm Indra Kumar, a full stack developer from Bengaluru. I design and build complete web products, from the database to the live website. Right now, I'm building real client projects at Hosting Baba. Have a look at my work.",
        audioUrl: '',
        videoUrl: '/avatar/2-talk.mp4',
        voice: 'auto',
        enabled: true,
      },
      { id: 'walk-out', label: 'Walk out to the left', text: '', audioUrl: '', videoUrl: '/avatar/3-walk-out.mp4', voice: 'auto', enabled: true },
    ],
    clipBackground: 'green',
    allowPicture: false,
    liveBody: true,
    ending: {
      kind: 'buzzer',
      clipUrl: '',
      pressAt: 2.66,
      buzzerX: 37.9,
      buzzerY: 33.4,
      buzzerImage: '',
      smoke: true,
      buildSeconds: 3,
      smokeStrength: 90,
      smokeSpeed: 1.25,
      smokeTone: 'white',
      water: true,
      waterStrength: 70,
      sound: false,
      dissolveSeconds: 1.8,
      pageDelay: 0.9,
      watermark: true,
      watermarkImage: '',
      watermarkOpacity: 8,
      watermarkSize: 62,
      watermarkPlace: 'center',
    },
    voice: { name: '', rate: 0.96, pitch: 0.95, volume: 1 },
    start: 'auto',
    repeat: 'every',
    delaySeconds: 0,
    enterSeconds: 1.8,
    exitSeconds: 1.5,
    heightPercent: 78,
    showCaptions: false,
    showMute: false,
    showSkip: true,
    showSoundHint: false,
    showResume: false,
    showOnMobile: true,
  },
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
    flag: readFlag(source.flag),
    bot: readBot(source.bot),
    aboutBox: readAboutBox(source.aboutBox),
    goldStrength: oneOf(source.goldStrength, ['soft', 'medium', 'rich'] as const, base.goldStrength),
    patternStrength: oneOf(source.patternStrength, ['soft', 'medium', 'rich'] as const, base.patternStrength),
    patternSize: oneOf(source.patternSize, ['small', 'medium', 'large'] as const, base.patternSize),
    patternMotion: oneOf(source.patternMotion, ['still', 'calm', 'lively'] as const, base.patternMotion),
  };
};

const readEnding = (raw: unknown): EndingOptions => {
  const source = isObject(raw) ? raw : {};
  const base = DEFAULT_SETTINGS.avatar.ending;
  return {
    kind: oneOf(source.kind, ['buzzer', 'walk', 'fade'] as const, base.kind),
    clipUrl: safeMedia(source.clipUrl),
    pressAt: number(source.pressAt, base.pressAt, 0, 30),
    buzzerX: number(source.buzzerX, base.buzzerX, 0, 100),
    buzzerY: number(source.buzzerY, base.buzzerY, 0, 100),
    buzzerImage: safeMedia(source.buzzerImage),
    buildSeconds: number(source.buildSeconds, base.buildSeconds, 0, 6),
    smoke: bool(source.smoke, base.smoke),
    smokeStrength: number(source.smokeStrength, base.smokeStrength, 20, 100),
    smokeSpeed: number(source.smokeSpeed, base.smokeSpeed, 0.7, 2),
    smokeTone: oneOf(source.smokeTone, ['white', 'gold'] as const, base.smokeTone),
    water: bool(source.water, base.water),
    waterStrength: number(source.waterStrength, base.waterStrength, 10, 100),
    sound: bool(source.sound, base.sound),
    dissolveSeconds: number(source.dissolveSeconds, base.dissolveSeconds, 0.6, 4),
    pageDelay: number(source.pageDelay, base.pageDelay, 0, 3),
    watermark: bool(source.watermark, base.watermark),
    watermarkImage: safeMedia(source.watermarkImage),
    watermarkOpacity: number(source.watermarkOpacity, base.watermarkOpacity, 2, 30),
    watermarkSize: number(source.watermarkSize, base.watermarkSize, 20, 100),
    watermarkPlace: oneOf(source.watermarkPlace, ['center', 'left', 'right'] as const, base.watermarkPlace),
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
        voice: oneOf(part.voice, ['auto', 'clip', 'spoken'] as const, 'auto'),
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
    liveBody: bool(source.liveBody, base.liveBody),
    ending: readEnding(source.ending),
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

/** The live person who speaks words that have no clip of their own. */
const LIVE_BODY = '/avatar/2-talk.mp4';
export const PRESS_CLIP = '/avatar/4-press.mp4';
export const PRESS_ID = 'buzzer-press';
export const BUZZER_IMAGE = '/avatar/buzzer.webp';

const plain = (words: string) => words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The site's own talking clip says exactly these words; any other words need a voice of their own. */
const saidInClip = (part: ScriptPart) => {
  const own = DEFAULT_SETTINGS.avatar.script.find((item) => item.videoUrl === part.videoUrl);
  return !own || plain(own.text) === plain(part.text);
};

/** True when a recording or a voice speaks the words, while the clip only shows the person talking. */
export const isSpoken = (part: ScriptPart) => {
  if (!part.text.trim() && !part.audioUrl) return false;
  if (!part.videoUrl) return true;
  if (part.voice !== 'auto') return part.voice === 'spoken';
  return !!part.audioUrl || !saidInClip(part);
};

/** The film shown during a part, or '' when only the still picture is left. */
export const filmOf = (part: ScriptPart, avatar: AvatarOptions) =>
  part.videoUrl || (avatar.liveBody && isSpoken(part) ? LIVE_BODY : '');

const isWalkOut = (part: ScriptPart) => part.id === 'walk-out' || part.videoUrl === '/avatar/3-walk-out.mp4';

/** The parts a visitor gets, with the chosen ending in place of the walk out. */
export const activeParts = (avatar: AvatarOptions): ScriptPart[] => {
  const parts = avatar.script.filter(
    (part) => part.enabled && (filmOf(part, avatar) || (avatar.allowPicture && isSpoken(part))) && (avatar.ending.kind === 'walk' || !isWalkOut(part)),
  );
  if (avatar.ending.kind !== 'buzzer' || !parts.length) return parts;
  return [...parts, { id: PRESS_ID, label: 'Presses the buzzer', text: '', audioUrl: '', videoUrl: avatar.ending.clipUrl || PRESS_CLIP, voice: 'clip', enabled: true }];
};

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
export type MediaFolder = 'avatar' | 'ads' | 'content' | 'flag';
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
