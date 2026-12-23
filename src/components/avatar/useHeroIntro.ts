import { useCallback, useEffect, useState } from 'react';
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
// Coming back from another page of the site is not a new visit.
let opened = false;

/**
 * Decides when the intro on the home page plays: by itself the moment the site opens, or from its
 * button. Until an opening intro is over, `holding` keeps the home page back.
 */
export const useHeroIntro = () => {
  const { visibility, avatar, loaded } = useSiteSettings();
  const { aiModeState } = useAI();
  const isMobile = useIsMobile();

  const available = visibility.avatarIntro && activeParts(avatar).length > 0 && (avatar.showOnMobile || !isMobile) && aiModeState === 'inactive';
  const [opening] = useState(() => {
    const first = !opened;
    opened = true;
    // Someone who follows a link to a section, or asked for less motion, gets the page itself.
    return first && available && avatar.start === 'auto' && !(avatar.repeat === 'once' && seen()) && !window.location.hash
      && window.scrollY < 100 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [playRequest, setPlayRequest] = useState(opening ? 1 : 0);
  const [over, setOver] = useState(!opening);
  // The page starts to form while the person is still dissolving.
  const [forming, setForming] = useState(false);
  const [waited, setWaited] = useState(false);
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    const delay = window.setTimeout(() => setWaited(true), avatar.delaySeconds * 1000);
    return () => window.clearTimeout(delay);
  }, [avatar.delaySeconds]);
  // The clips load at once; the start waits only a moment for the switches set in the admin.
  useEffect(() => {
    if (loaded) {
      setAnswered(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setAnswered(true), 2500);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  // The admin has switched it off since this device last looked: show the page straight away.
  const calledOff = playRequest === 1 && !over && (!available || avatar.start !== 'auto');
  useEffect(() => {
    if (!calledOff) return;
    setOver(true);
    setPlayRequest(0);
  }, [calledOff]);

  const play = useCallback(() => {
    markSeen();
    // On a phone the button stands below the first screen, and the intro plays at the top.
    window.scrollTo({ top: 0, behavior: 'instant' });
    setPlayRequest((count) => count + 1);
  }, []);
  const reveal = useCallback(() => setForming(true), []);
  const finish = useCallback(() => {
    markSeen();
    setOver(true);
  }, []);

  return { available: available && !calledOff, avatar, playRequest, play, reveal, finish, opening: opening && !over, mayStart: over || (waited && answered), holding: !over && !forming && !calledOff };
};
