import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useAI } from '@/context/AIContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { activeParts } from '@/lib/siteSettings';
import { useIsMobile } from '@/hooks/use-mobile';

const SEEN_KEY = 'avatar-intro-seen';
const seen = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};
const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private mode */
  }
};

/** Decides when the intro on the home page plays: by itself on arrival, or from its button. */
export const useHeroIntro = () => {
  const { visibility, avatar, loaded } = useSiteSettings();
  const { aiModeState } = useAI();
  const reducedMotion = useReducedMotion();
  const isMobile = useIsMobile();
  const [playRequest, setPlayRequest] = useState(0);

  const available = visibility.avatarIntro && activeParts(avatar).length > 0 && (avatar.showOnMobile || !isMobile) && aiModeState === 'inactive';
  const play = useCallback(() => {
    markSeen();
    setPlayRequest((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!loaded || !available || reducedMotion || avatar.start !== 'auto' || playRequest > 0) return undefined;
    if (avatar.repeat === 'once' && seen()) return undefined;
    const timer = window.setTimeout(() => {
      // Someone already reading further down, or arriving on a section link, is left alone.
      if (window.scrollY < window.innerHeight * 0.3 && !document.hidden) play();
    }, avatar.delaySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [loaded, available, reducedMotion, avatar.start, avatar.repeat, avatar.delaySeconds, playRequest, play]);

  return { available, avatar, playRequest, play };
};
