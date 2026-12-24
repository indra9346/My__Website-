// Saved settings are plain JSON. These readers keep what is usable and fall back otherwise.

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
export const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
export const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
export const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Only site-relative or https files may be loaded as media. */
export const safeMedia = (value: unknown): string => {
  const url = text(value).trim();
  return /^https:\/\//i.test(url) || /^\/(?!\/)/.test(url) ? url : '';
};
