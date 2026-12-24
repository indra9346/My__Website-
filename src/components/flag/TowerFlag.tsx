import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useAI } from '@/context/AIContext';
import { PROJECTS_QUERY_KEY, fetchProjects } from '@/lib/projects';
import { activeSlides, flagNumbers } from '@/lib/flagSettings';
import type { FlagOptions, FlagSlide } from '@/lib/flagSettings';
import { smoothScrollToId } from '@/lib/smoothScroll';
import { printSlide, wordsOf } from './printFlag';
import type { TowerScene } from './towerScene';
import '@/styles/tower-flag.css';

const CLIPS = { wide: '/avatar/tower.mp4', phone: '/avatar/tower-phone.mp4' };

type Props = {
  flag: FlagOptions;
  /** The page has formed: the scene may load and rise. */
  shown: boolean;
  /** In the admin all faces are shown, whatever their dates, starting with this one. */
  only?: string;
  className?: string;
};

/** Indra on the tower, holding the pole of a waving flag. What the flag shows is set in the admin. */
const TowerFlag = ({ flag, shown, only, className = '' }: Props) => {
  const reducedMotion = useReducedMotion();
  const { aiModeState } = useAI();
  const { data: projects } = useQuery({ queryKey: PROJECTS_QUERY_KEY, queryFn: fetchProjects });
  const counts = useMemo(() => flagNumbers(projects), [projects]);
  const slides = useMemo(() => (only ? flag.slides.filter((slide) => slide.id === only) : activeSlides(flag)), [flag, only]);

  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clip = useRef<HTMLVideoElement>(null);
  const scene = useRef<TowerScene | null>(null);
  const [ready, setReady] = useState(false);
  const [personLive, setPersonLive] = useState(false);
  const [flat, setFlat] = useState('');
  const [failed, setFailed] = useState(false);
  const [face, setFace] = useState<FlagSlide | null>(slides[0] ?? null);
  const [seen, setSeen] = useState(false);
  const [awake, setAwake] = useState(!document.hidden);
  const [introPlaying, setIntroPlaying] = useState(false);

  const options = useRef(flag);
  options.current = flag;

  // Three.js is fetched only when the scene comes near the screen.
  useEffect(() => {
    if (!holder.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: '120px' });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const onChange = () => setAwake(!document.hidden);
    const onIntro = (event: Event) => setIntroPlaying((event as CustomEvent<boolean>).detail);
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('avatar-intro', onIntro);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('avatar-intro', onIntro);
    };
  }, []);

  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (shown && seen) setWanted(true);
  }, [shown, seen]);

  useEffect(() => {
    if (!wanted || !canvas.current || !holder.current) return undefined;
    let off = false;
    let observer: ResizeObserver | undefined;
    const surface = canvas.current;
    const box = holder.current;
    const lost = (event: Event) => {
      event.preventDefault();
      scene.current?.stop();
      setFailed(true);
    };
    surface.addEventListener('webglcontextlost', lost);
    import('./towerScene')
      .then(({ TowerScene: Scene }) => {
        if (off) return;
        const made = new Scene(surface, options.current, !!reducedMotion, setFace, () => setPersonLive(true));
        scene.current = made;
        const measure = () => made.resize(box.clientWidth, box.clientHeight);
        measure();
        observer = new ResizeObserver(measure);
        observer.observe(box);
        made.setClip(clip.current);
        setReady(true);
      })
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
      surface.removeEventListener('webglcontextlost', lost);
      observer?.disconnect();
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
      setPersonLive(false);
    };
  }, [wanted, reducedMotion]);

  useEffect(() => {
    if (!ready) return;
    scene.current?.setOptions(flag);
    scene.current?.setClip(clip.current);
    scene.current?.setSlides(slides, counts);
  }, [ready, flag, slides, counts]);

  const running = ready && shown && seen && awake && !introPlaying && aiModeState === 'inactive' && !failed;
  useEffect(() => {
    if (running) scene.current?.start();
    else scene.current?.stop();
  }, [running]);

  // Without 3D graphics the flag is still there, only flat.
  useEffect(() => {
    if (!failed || !slides[0]) return undefined;
    let off = false;
    printSlide({ ...slides[0], background: 'cloth' }, flag, counts).then((print) => !off && setFlat(print.toDataURL('image/webp', 0.9)));
    return () => {
      off = true;
    };
  }, [failed, slides, flag, counts]);

  const link = flag.link;
  const open = useCallback(() => {
    if (link.startsWith('#')) smoothScrollToId(link.slice(1), { offset: 80 });
  }, [link]);
  const onMove = (event: PointerEvent<HTMLElement>) => {
    const place = event.currentTarget.getBoundingClientRect();
    scene.current?.touch((event.clientX - place.left) / place.width, (event.clientY - place.top) / place.height, true);
  };

  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
  const words = face ? wordsOf(face, counts) : '';
  const target = {
    className: 'tower-flag-touch',
    'aria-label': words || 'Flag',
    onPointerMove: onMove,
    onPointerDown: onMove,
    onPointerLeave: () => scene.current?.touch(0, 0, false),
  };

  return (
    <div ref={holder} className={`tower-flag ${className}`} data-shown={shown} data-size={flag.showPerson ? 'person' : 'flag'}>
      {flag.showSky && <span className="tower-flag-sky" aria-hidden="true" />}
      {flag.showPerson && !personLive && <img className="tower-flag-still" src="/avatar/tower-still.webp" alt="" width={486} height={1080} decoding="async" />}
      {wanted && flag.showPerson && (
        <video ref={clip} className="tower-flag-clip" src={phone ? CLIPS.phone : CLIPS.wide} muted loop playsInline preload="auto" tabIndex={-1} aria-hidden="true" />
      )}
      {!failed && <canvas ref={canvas} aria-hidden="true" />}
      {failed && flat && <img className="tower-flag-flat" src={flat} alt="" style={{ background: flag.cloth }} />}
      {slides.length > 0 &&
        (link ? (
          <a href={link} {...(link.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' })} {...target} onClick={(event) => {
            if (!link.startsWith('#')) return;
            event.preventDefault();
            open();
          }} />
        ) : (
          <div role="img" {...target} />
        ))}
    </div>
  );
};

export default TowerFlag;
