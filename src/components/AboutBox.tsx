import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import RobotAssistant from './RobotAssistant';
import TowerFlag from './flag/TowerFlag';
import { activeSlides } from '@/lib/flagSettings';
import type { FlagOptions } from '@/lib/flagSettings';
import type { BoxView } from '@/lib/aboutBox';
import { smoothScrollToId } from '@/lib/smoothScroll';

const LoopVideo = ({ src, label }: { src: string; label: string }) => {
  const reducedMotion = useReducedMotion();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || reducedMotion) return undefined;
    // Plays only while it is on the screen, to spare phones.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) element.play().catch(() => {});
      else element.pause();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [src, reducedMotion]);
  return <video ref={video} src={src} muted loop playsInline controls={!!reducedMotion} preload="metadata" aria-label={label || 'Video'} className="about-box-media" />;
};

const Linked = ({ link, label, children }: { link: string; label: string; children: ReactNode }) =>
  link ? (
    <a
      href={link}
      aria-label={label || 'Open'}
      className="block"
      {...(/^https:/i.test(link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      onClick={(event) => {
        if (!link.startsWith('#')) return;
        event.preventDefault();
        smoothScrollToId(link.slice(1), { offset: 80 });
      }}
    >
      {children}
    </a>
  ) : (
    <>{children}</>
  );

/** What stands beside the experience list. The admin chooses it on the About box page. */
const AboutBox = ({ view, flag, shown }: { view: BoxView; flag: FlagOptions; shown: boolean }) => {
  const chosen = useMemo(() => {
    const one = flag.slides.filter((slide) => slide.id === view.face);
    // A face that was deleted or is not running today makes room for the others.
    return activeSlides({ ...flag, slides: one }).length ? { ...flag, slides: one } : flag;
  }, [flag, view.face]);

  return (
    <div className="about-box">
      {view.title && (
        <h3 className="text-xl font-mono text-neon-cyan mb-6 self-start flex items-center gap-2">
          <span aria-hidden="true">&lt;</span>
          {view.title}
          <span aria-hidden="true">/&gt;</span>
        </h3>
      )}
      <div className="about-box-body" style={{ width: `${view.size}%` }}>
        {view.kind === 'flag' && <TowerFlag flag={chosen} shown={shown} />}
        {view.kind === 'robot' && <RobotAssistant />}
        {view.kind === 'image' && view.image && (
          <Linked link={view.link} label={view.title}>
            <img src={view.image} alt={view.title} loading="lazy" decoding="async" className="about-box-media" />
          </Linked>
        )}
        {view.kind === 'video' && view.video && (
          <Linked link={view.link} label={view.title}>
            <LoopVideo src={view.video} label={view.title} />
          </Linked>
        )}
      </div>
    </div>
  );
};

export default AboutBox;
