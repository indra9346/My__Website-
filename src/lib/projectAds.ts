import { explainDbError, isMissingSetup, portfolioDb } from './siteSettings';

export type ProjectAd = {
  id: string;
  project_id: string;
  title: string;
  caption: string | null;
  media_type: 'image' | 'video';
  media_url: string;
  poster_url: string | null;
  link_url: string | null;
  link_label: string | null;
  active: boolean;
  display_order: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};
export type ProjectAdRow = Omit<ProjectAd, 'id' | 'created_at'>;

export const ADS_QUERY_KEY = ['portfolio-project-ads'];

export const isAdLive = (ad: ProjectAd, now = Date.now()) =>
  ad.active && (!ad.starts_at || Date.parse(ad.starts_at) <= now) && (!ad.ends_at || Date.parse(ad.ends_at) > now);

/** Every ad this visitor may see. The admin also receives paused and scheduled ones. */
export const fetchAds = async (): Promise<ProjectAd[]> => {
  const { data, error } = await portfolioDb
    .from('portfolio_project_ads')
    .select('*')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingSetup(error)) return [];
    throw explainDbError(error);
  }
  return data ?? [];
};

const changed = (data: unknown[] | null) => {
  if (!data?.length) throw new Error('Nothing was changed. Log out, log in again and retry.');
};
export const saveAd = async (id: string | null, row: Partial<ProjectAdRow>) => {
  const table = portfolioDb.from('portfolio_project_ads');
  const { data, error } = id ? await table.update(row).eq('id', id).select('id') : await table.insert(row).select('id');
  if (error) throw explainDbError(error);
  changed(data);
};
export const deleteAd = async (id: string) => {
  const { data, error } = await portfolioDb.from('portfolio_project_ads').delete().eq('id', id).select('id');
  if (error) throw explainDbError(error);
  changed(data);
};
