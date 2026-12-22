import { explainDbError, isMissingSetup, portfolioDb, removeMedia } from './siteSettings';

export type AiVideo = {
  id: string;
  title: string;
  caption: string | null;
  video_url: string;
  poster_url: string | null;
  /** Width divided by height, so the page keeps the right space before the video loads. */
  aspect_ratio: number | null;
  active: boolean;
  display_order: number;
  created_at: string;
};
export type AiVideoRow = Omit<AiVideo, 'id' | 'created_at'>;

export const AI_VIDEOS_QUERY_KEY = ['portfolio-ai-videos'];
const table = () => portfolioDb.from('portfolio_ai_videos');

/** Visitors receive only the videos that are switched on; the admin receives all of them. */
export const fetchAiVideos = async (): Promise<AiVideo[]> => {
  const { data, error } = await table().select('*').order('display_order', { ascending: true }).order('created_at', { ascending: true });
  if (error) {
    if (isMissingSetup(error)) return [];
    throw explainDbError(error);
  }
  return data ?? [];
};

const changed = (data: unknown[] | null) => {
  if (!data?.length) throw new Error('Nothing was changed. Log out, log in again and retry.');
};
export const saveAiVideo = async (id: string | null, row: Partial<AiVideoRow>) => {
  const { data, error } = id ? await table().update(row).eq('id', id).select('id') : await table().insert(row).select('id');
  if (error) throw explainDbError(error);
  changed(data);
};
export const deleteAiVideo = async (video: AiVideo) => {
  const { data, error } = await table().delete().eq('id', video.id).select('id');
  if (error) throw explainDbError(error);
  changed(data);
  await removeMedia([video.video_url, video.poster_url]);
};
/** Gives the videos positions 1, 2, 3… in this order. */
export const orderAiVideos = async (videos: AiVideo[]) => {
  for (const [index, video] of videos.entries()) {
    if (video.display_order !== index + 1) await saveAiVideo(video.id, { display_order: index + 1 });
  }
};

/** Shape of a video, or null when this browser cannot play it. */
export const readShape = (url: string): Promise<number | null> =>
  new Promise((resolve) => {
    const video = document.createElement('video');
    const finish = (shape: number | null) => {
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      resolve(shape);
    };
    const timer = window.setTimeout(() => finish(null), 15000);
    video.muted = true;
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish(video.videoWidth && video.videoHeight ? Number((video.videoWidth / video.videoHeight).toFixed(4)) : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
