import { Component, Suspense, lazy, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import ParticlesBackground from '../ParticlesBackground';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useAI } from '@/context/AIContext';

const WavesScene = lazy(() => import('./WavesScene'));

// A device without WebGL simply gets the plain background.
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const hasWebGL = () => {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!context;
  } catch {
    return false;
  }
};

const SiteBackground = () => {
  const { visibility, theme, isLight } = useSiteSettings();
  const { aiModeState } = useAI();
  const reducedMotion = useReducedMotion();
  const [supported] = useState(hasWebGL);
  const [start, setStart] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [introPlaying, setIntroPlaying] = useState(false);
  useEffect(() => {
    const onIntro = (event: Event) => setIntroPlaying((event as CustomEvent<boolean>).detail);
    window.addEventListener('avatar-intro', onIntro);
    return () => window.removeEventListener('avatar-intro', onIntro);
  }, []);

  // The page itself comes first; the pattern loads once it has settled.
  useEffect(() => {
    const timer = window.setTimeout(() => setStart(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  if (!visibility.background3d || !supported) return isLight ? null : <ParticlesBackground />;
  return (
    <div className="site-pattern" aria-hidden="true">
      {start && (
        <Quiet>
          <Suspense fallback={null}>
            <WavesScene
              light={isLight}
              options={theme}
              still={!!reducedMotion || theme.patternMotion === 'still'}
              paused={hidden || introPlaying || aiModeState !== 'inactive'}
            />
          </Suspense>
        </Quiet>
      )}
    </div>
  );
};

export default SiteBackground;
