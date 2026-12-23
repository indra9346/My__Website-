import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, Play, Volume2 } from 'lucide-react';
import Footer from '@/components/Footer';
import SiteBackground from '@/components/background/SiteBackground';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { AI_VIDEOS_QUERY_KEY, fetchAiVideos } from '@/lib/aiContent';
import type { AiVideo } from '@/lib/aiContent';
import '@/styles/ai-content.css';

/** Plays muted in a loop while it is on screen, and rests while it is not. */
const VideoTile = ({ video, paused, showTitle, onOpen }: { video: AiVideo; paused: boolean; showTitle: boolean; onOpen: () => void }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const reducedMotion = useReducedMotion();
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    // The file starts loading a little before the visitor reaches it.
    const loading = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '500px 0px' });
    const showing = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    loading.observe(element);
    showing.observe(element);
    return () => {
      loading.disconnect();
      showing.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (!element || !near) return undefined;
    element.muted = true;
    if (!onScreen || paused || reducedMotion) {
      element.pause();
      return undefined;
    }
    const play = () => {
      if (!document.hidden) element.play().then(() => setBlocked(false), (error: DOMException) => setBlocked(error.name === 'NotAllowedError'));
    };
    play();
    // Browsers pause videos in a background tab; carry on when the visitor returns.
    document.addEventListener('visibilitychange', play);
    return () => document.removeEventListener('visibilitychange', play);
  }, [near, onScreen, paused, reducedMotion]);

  if (broken) return null;
  return (
    <li className="ai-tile" data-loading={!playing && !blocked && !reducedMotion && onScreen}>
      <button type="button" onClick={onOpen} aria-label={`Open ${video.title} with sound`}>
        <video
          ref={ref}
          src={near ? video.video_url : undefined}
          poster={video.poster_url ?? undefined}
          style={{ aspectRatio: video.aspect_ratio ?? undefined }}
          muted
          loop
          playsInline
          disablePictureInPicture
          preload="auto"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => near && setBroken(true)}
        />
        {!playing && (blocked || reducedMotion) && <span className="ai-tile-play" aria-hidden="true"><Play size={20} fill="currentColor" /></span>}
        <span className="ai-tile-sound" aria-hidden="true"><Volume2 size={15} /></span>
        {showTitle && <span className="ai-tile-text">{video.title}</span>}
      </button>
    </li>
  );
};

const columnsFor = (width: number) => (width >= 1100 ? 4 : width >= 720 ? 3 : 2);

/** Each video goes to the shortest column, so they read left to right and leave no holes. */
const intoColumns = (videos: AiVideo[], count: number) => {
  const columns = Array.from({ length: Math.min(count, Math.max(videos.length, 1)) }, () => ({ height: 0, videos: [] as AiVideo[] }));
  videos.forEach((video) => {
    const shortest = columns.reduce((best, column) => (column.height < best.height - 0.01 ? column : best));
    shortest.videos.push(video);
    shortest.height += 1 / (video.aspect_ratio || 16 / 9) + 0.04;
  });
  return columns.map((column) => column.videos);
};

const AIContent = () => {
  const [columnCount, setColumnCount] = useState(() => columnsFor(window.innerWidth));
  useEffect(() => {
    const onResize = () => setColumnCount(columnsFor(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const { visibility, loaded, theme } = useSiteSettings();
  const names = theme.videoPage;
  const { data: videos, isLoading, isError } = useQuery({ queryKey: AI_VIDEOS_QUERY_KEY, queryFn: fetchAiVideos, enabled: visibility.aiContent });
  const [open, setOpen] = useState<AiVideo | null>(null);
  const shown = (videos ?? []).filter((video) => video.active);

  useEffect(() => {
    const before = document.title;
    window.scrollTo(0, 0);
    return () => {
      document.title = before;
    };
  }, []);
  useEffect(() => {
    document.title = `${names.title} | K S Indra Kumar`;
  }, [names.title]);

  if (loaded && !visibility.aiContent) return <Navigate to="/" replace />;

  return (
    <div className="site-page isolate relative flex min-h-screen flex-col bg-background text-foreground overflow-x-hidden">
      <SiteBackground />
      <header className="ai-head">
        <div className="container mx-auto flex items-center justify-between gap-4 px-4">
          <Link to="/" className="text-lg font-bold gradient-text tracking-wide">
            K S INDRA KUMAR
            <span className="block text-xs text-muted-foreground">Full Stack Developer</span>
          </Link>
          <Link to="/" className="ai-back"><ArrowLeft size={16} aria-hidden="true" /> Home</Link>
        </div>
      </header>
      <main className="container mx-auto flex-1 px-4 pb-8 pt-5">
        <h1 className="ai-title">{names.title}</h1>
        <p className="ai-intro">{names.intro}</p>
        {isLoading && <p className="ai-note" role="status">Loading the videos…</p>}
        {isError && <p className="ai-note" role="alert">The videos could not be loaded. Please refresh the page.</p>}
        {!isLoading && !isError && shown.length === 0 && <p className="ai-note">The first videos are on their way. Please check back soon.</p>}
        <div className="ai-wall">
          {intoColumns(shown, columnCount).map((column, index) => (
            // A single video gets the room of the whole page, as far as its height fits the screen.
            <ul key={index} style={shown.length === 1 ? { maxWidth: `calc(74vh * ${shown[0].aspect_ratio || 16 / 9})` } : undefined}>
              {column.map((video) => <VideoTile key={video.id} video={video} paused={!!open} showTitle={names.showTitles} onOpen={() => setOpen(video)} />)}
            </ul>
          ))}
        </div>
      </main>
      <Footer />
      <Dialog open={!!open} onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
        {open && (
          <DialogContent className={`max-h-[94vh] w-[calc(100vw-1.5rem)] max-w-3xl gap-3 overflow-y-auto rounded-xl p-4 ${names.showTitles ? '' : 'pt-11'}`}>
            <DialogTitle className={names.showTitles ? 'pr-8 text-lg' : 'sr-only'}>{open.title}</DialogTitle>
            <video src={open.video_url} poster={open.poster_url ?? undefined} controls autoPlay loop playsInline className="max-h-[74vh] w-full rounded-lg bg-black object-contain" />
            <DialogDescription className={open.caption ? 'whitespace-pre-line' : 'sr-only'}>{open.caption || open.title}</DialogDescription>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

export default AIContent;
