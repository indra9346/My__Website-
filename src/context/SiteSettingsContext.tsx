import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_SETTINGS, SETTINGS_QUERY_KEY, cacheSettings, cachedSettings, fetchSettings } from '@/lib/siteSettings';
import type { SiteSettings } from '@/lib/siteSettings';
import { useAI } from './AIContext';

type Value = SiteSettings & {
  /** False while the settings come from the defaults or this device's memory. */
  loaded: boolean;
  /** False when the database tables for these settings do not exist yet. */
  ready: boolean;
  isLight: boolean;
};

const SiteSettingsContext = createContext<Value>({ ...DEFAULT_SETTINGS, loaded: false, ready: true, isLight: true });

export const SiteSettingsProvider = ({ children }: { children: ReactNode }) => {
  const [initial] = useState(cachedSettings);
  const { aiModeState } = useAI();
  const { data, isError } = useQuery({ queryKey: SETTINGS_QUERY_KEY, queryFn: fetchSettings, staleTime: 60_000, retry: 1 });
  const settings = data?.settings ?? initial;

  useEffect(() => {
    if (data?.ready) cacheSettings(data.settings);
  }, [data]);

  // AI mode is its own dark world, so the light theme steps aside while it is open.
  const isLight = settings.visibility.lightGoldTheme;
  const applyLight = isLight && aiModeState === 'inactive';
  const { goldStrength } = settings.theme;
  const { compactCards } = settings.visibility;
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = applyLight ? 'light-gold' : 'dark';
    root.dataset.gold = goldStrength;
    root.dataset.compact = String(compactCards);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', applyLight ? '#fbf6e6' : '#0f172a');
  }, [applyLight, goldStrength, compactCards]);

  const value = useMemo<Value>(
    () => ({ ...settings, loaded: !!data || isError, ready: data?.ready ?? true, isLight }),
    [settings, data, isError, isLight],
  );
  return <SiteSettingsContext.Provider value={value}>{children}</SiteSettingsContext.Provider>;
};

export const useSiteSettings = () => useContext(SiteSettingsContext);
