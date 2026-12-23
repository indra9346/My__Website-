import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { SkipForward, Volume2, VolumeX } from 'lucide-react';
import { activeParts } from '@/lib/siteSettings';
import type { AvatarOptions, ScriptPart } from '@/lib/siteSettings';
import { hasSpeech, readingMs, speak } from '@/lib/avatarVoice';
import LiveClip from './LiveClip';
import { clipFor, goneAt, startOf } from './builtInClips';
import type { StageBox } from './builtInClips';
import '@/styles/avatar.css';

type Phase = 'idle' | 'load' | 'enter' | 'talk' | 'exit';

type Props = {
  options: AvatarOptions;
  /** Increase this number to play the intro. 0 means nothing was asked for yet. */
  playRequest: number;
  /** The first play covers the page from the very first moment, instead of waiting out of sight. */
  opening?: boolean;
  /** False holds the start back while the clips already load. */
  mayStart?: boolean;
  onFinish?: () => void;
};

const sentencesOf = (text: string) => text.trim().match(/[^.!?]+[.!?]+|\S[^.!?]*$/g)?.map((line) => line.trim()) ?? [];

// Browsers allow sound only after the visitor has clicked or tapped somewhere.
const mayPlaySound = () => navigator.userActivation?.hasBeenActive ?? false;

const AvatarIntro = ({ options, playRequest, opening = false, mayStart = true, onFinish }: Props) => {
  const reducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  // Which sentence of a long clip is being said right now.
  const [sentence, setSentence] = useState(0);
  const clipRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const [phase, setPhase] = useState<Phase>(opening ? 'load' : 'idle');
  const [box, setBox] = useState<StageBox>({ width: window.innerWidth, height: window.innerHeight });
  const openingPlay = opening && playRequest === 1;
  const [index, setIndex] = useState(0);
  const [sound, setSound] = useState(false);
  // Set when the visitor used the mute button, so a later click elsewhere does not undo it.
  const mutedByVisitor = useRef(false);
  const [brokenClips, setBrokenClips] = useState<string[]>([]);

  const parts = useMemo(() => activeParts(options), [options]);
  const look = options.looks.find((item) => item.id === options.activeLookId) ?? options.looks[0];
  const part = parts[Math.min(index, parts.length - 1)];
  const clipOf = (item?: ScriptPart) => (item?.videoUrl && !brokenClips.includes(clipFor(item.videoUrl, box)) ? clipFor(item.videoUrl, box) : '');
  // In a clip the person walks in and out by themselves, so the stage does not move them.
  const clip = clipOf(part);

  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const close = useCallback(() => {
    setPhase((current) => {
      if (current !== 'idle') window.setTimeout(() => finishRef.current?.(), 0);
      return 'idle';
    });
  }, []);
  const leave = useCallback(() => setPhase((current) => (current === 'idle' ? current : 'exit')), []);
  const waitRef = useRef<() => void>();
  const next = useCallback(() => {
    waitRef.current?.();
    if (index + 1 >= parts.length) {
      leave();
      return;
    }
    const go = () => {
      waitRef.current?.();
      setIndex(index + 1);
    };
    // On a slow line the person stands still for a moment; the stage never goes empty.
    const coming = clipRefs.current[parts[index + 1].id];
    if (!coming || coming.error || coming.readyState >= 3) {
      go();
      return;
    }
    const kinds = ['canplay', 'error'];
    const timer = window.setTimeout(go, 12000);
    kinds.forEach((kind) => coming.addEventListener(kind, go));
    waitRef.current = () => {
      window.clearTimeout(timer);
      kinds.forEach((kind) => coming.removeEventListener(kind, go));
      waitRef.current = undefined;
    };
  }, [index, parts, leave]);
  useEffect(() => () => waitRef.current?.(), []);

  // Start only when the picture is ready, so nobody sees an empty stage.
  useEffect(() => {
    if (!playRequest || !parts.length || !look) return undefined;
    let cancelled = false;
    const begin = () => {
      if (cancelled) return;
      setIndex(0);
      setBrokenClips([]);
      mutedByVisitor.current = false;
      setSound(mayPlaySound());
      setPhase('enter');
    };
    if (parts[0].videoUrl) {
      // The clips load on an invisible stage first; see the 'load' effect below.
      setIndex(0);
      setBrokenClips([]);
      setPhase('load');
      return undefined;
    }
    const image = new Image();
    image.onload = begin;
    image.onerror = () => {
      if (!cancelled) finishRef.current?.();
    };
    image.src = look.image;
    return () => {
      cancelled = true;
    };
    // A new request is the only thing that starts the intro; editing options must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playRequest]);

  // The size of the stage decides which copy of a clip is used, and where a walk begins and ends.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (phase !== 'load' || !stage) return;
    const clipBox = stage.querySelector<HTMLElement>('.avatar-clip');
    setBox({ width: stage.clientWidth, height: clipBox?.offsetHeight || stage.clientHeight });
  }, [phase]);

  // The person comes in as soon as the first clip can run; the talk loads meanwhile. If nothing
  // arrives in time, or the visitor has scrolled on, the page simply shows itself.
  useEffect(() => {
    if (phase !== 'load') return undefined;
    const videos = parts.slice(0, 1).map((item) => clipRefs.current[item.id]).filter((video): video is HTMLVideoElement => !!video);
    const since = Date.now();
    const cue = () => videos.forEach((video) => {
      const at = startOf(parts[0].videoUrl, box);
      if (video.readyState >= 1 && Math.abs(video.currentTime - at) > 0.02) video.currentTime = at;
    });
    const check = () => {
      // A tab opened in the background waits until it is looked at.
      if (!mayStart || document.hidden) return;
      const enough = Date.now() - since > 400 ? 3 : 4;
      if (!videos.every((video) => video.error || (video.readyState >= enough && !video.seeking))) return;
      videos.forEach((video) => video.pause());
      const place = stageRef.current?.getBoundingClientRect();
      if (!place || place.bottom < place.height * 0.6 || place.top > window.innerHeight * 0.6) {
        close();
        return;
      }
      mutedByVisitor.current = false;
      setBrokenClips(videos.filter((video) => video.error).map((video) => video.getAttribute('src') ?? ''));
      // Always try with sound first; if the browser refuses, the clip carries on muted.
      setSound(true);
      setPhase('enter');
    };
    const kinds = ['canplay', 'canplaythrough', 'seeked', 'error'];
    cue();
    videos.forEach((video) => {
      video.addEventListener('loadedmetadata', cue);
      kinds.forEach((kind) => video.addEventListener(kind, check));
    });
    const again = window.setInterval(check, 120);
    // Some phones load a clip only once it is played.
    const nudge = window.setTimeout(() => videos.forEach((video) => {
      if (video.readyState >= 3) return;
      video.muted = true;
      video.play().then(() => { video.pause(); cue(); }).catch(() => undefined);
    }), 900);
    let waited = 0;
    const giveUp = window.setInterval(() => {
      waited += document.hidden ? 0 : 1;
      if (waited >= (openingPlay ? 12 : 45)) close();
    }, 1000);
    check();
    return () => {
      window.clearTimeout(nudge);
      window.clearInterval(giveUp);
      window.clearInterval(again);
      videos.forEach((video) => {
        video.removeEventListener('loadedmetadata', cue);
        kinds.forEach((kind) => video.removeEventListener(kind, check));
      });
    };
  }, [phase, parts, close, box, mayStart, openingPlay]);

  // Movement phases. Timers, not animation callbacks, so a background tab cannot leave it stuck.
  const enterMs = (clip ? 0 : reducedMotion ? 0.4 : options.enterSeconds) * 1000;
  const exitMs = (clip ? 0 : reducedMotion ? 0.4 : options.exitSeconds) * 1000;
  useEffect(() => {
    if (phase === 'enter') {
      const timer = window.setTimeout(() => setPhase('talk'), enterMs);
      return () => window.clearTimeout(timer);
    }
    if (phase === 'exit') {
      const timer = window.setTimeout(close, exitMs);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase, enterMs, exitMs, close]);

  // Say the current part: your clip, else your recording, else the browser voice, else captions alone.
  useEffect(() => {
    if (phase !== 'talk' || !part) return undefined;
    // A clip that will not load is skipped. The still picture steps in only if the admin allows it.
    if (!clip && part.videoUrl && !options.allowPicture) {
      next();
      return undefined;
    }

    if (clip) {
      const video = clipRefs.current[part.id];
      if (!video) return undefined;
      video.muted = !sound;
      video.volume = options.voice.volume;
      const failed = () => setBrokenClips((list) => [...list, clip]);
      // Only a clip that stands still for a long time is given up; a short wait is just a slow line.
      let lastTime = -1;
      let still = 0;
      const watch = window.setInterval(() => {
        still = !video.ended && video.currentTime === lastTime ? still + 1 : 0;
        lastTime = video.currentTime;
        if (still >= 6) failed();
      }, 2500);
      // Subtitles change sentence by sentence, in step with the clip.
      const lines = sentencesOf(part.text);
      const total = lines.join(' ').length || 1;
      const ends = lines.map((_, position) => lines.slice(0, position + 1).join(' ').length / total);
      setSentence(0);
      const follow = () => {
        const progress = video.duration ? video.currentTime / video.duration : 0;
        setSentence(Math.max(0, ends.findIndex((end) => progress <= end)));
      };
      // The walk out is over the moment the person has left the screen.
      const gone = goneAt(part.videoUrl, box);
      const watchExit = gone ? window.setInterval(() => video.currentTime >= gone && next(), 40) : 0;
      video.addEventListener('timeupdate', follow);
      video.addEventListener('ended', next);
      video.addEventListener('error', failed);
      video.play().catch((error: DOMException) => {
        if (error.name === 'NotAllowedError' && !video.muted) setSound(false);
        else if (error.name !== 'AbortError') failed();
      });
      return () => {
        window.clearInterval(watch);
        window.clearInterval(watchExit);
        video.removeEventListener('timeupdate', follow);
        video.removeEventListener('ended', next);
        video.removeEventListener('error', failed);
        video.pause();
      };
    }

    const line = part.text.trim();
    const readOnly = () => {
      const timer = window.setTimeout(next, readingMs(line));
      return () => window.clearTimeout(timer);
    };
    if (!sound) return readOnly();

    const sayWithBrowser = () => (line && hasSpeech() ? speak(line, options.voice, next) : readOnly());
    if (!part.audioUrl) return sayWithBrowser();

    let stopFallback: (() => void) | null = null;
    let stopped = false;
    const audio = new Audio(part.audioUrl);
    audio.volume = options.voice.volume;
    const failed = () => {
      if (!stopped && !stopFallback) stopFallback = sayWithBrowser();
    };
    audio.onended = next;
    audio.onerror = failed;
    audio.play().catch(failed);
    return () => {
      stopped = true;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      stopFallback?.();
    };
  }, [phase, part, clip, sound, next, options.voice, options.allowPicture, box]);

  // The browser refused sound: the first click, tap or key anywhere turns the voice on, and a talk
  // that has already begun starts again, so the visitor hears all of it.
  useEffect(() => {
    if (phase === 'idle' || phase === 'load' || sound) return undefined;
    const wake = (event: Event) => {
      if (mutedByVisitor.current || (event as KeyboardEvent).key === 'Escape') return;
      if (event.target instanceof Element && event.target.closest('.avatar-panel')) return;
      // The end of a scroll is a touch too, but it does not allow sound.
      if (event.type === 'touchend' && navigator.userActivation && !navigator.userActivation.isActive) return;
      Object.entries(clipRefs.current).forEach(([id, video]) => {
        if (!video) return;
        // Phones unlock the sound of each clip only inside the tap itself.
        video.muted = false;
        const now = id === part?.id;
        if (now && part.text.trim()) video.currentTime = 0;
        video.play().catch(() => undefined);
        if (!now) video.pause();
      });
      setSound(true);
    };
    const kinds = ['click', 'touchend', 'keydown'];
    kinds.forEach((kind) => document.addEventListener(kind, wake, true));
    return () => kinds.forEach((kind) => document.removeEventListener(kind, wake, true));
  }, [phase, sound, part]);

  const hideResume = phase !== 'idle' && phase !== 'load' && !options.showResume;
  useEffect(() => {
    if (!hideResume) return undefined;
    document.documentElement.dataset.introResume = 'hidden';
    return () => {
      delete document.documentElement.dataset.introResume;
    };
  }, [hideResume]);

  // The moving background rests while the intro plays, so the clip gets the graphics card to itself.
  const playing = phase !== 'idle' && phase !== 'load';
  useEffect(() => {
    if (!playing) return undefined;
    window.dispatchEvent(new CustomEvent('avatar-intro', { detail: true }));
    return () => {
      window.dispatchEvent(new CustomEvent('avatar-intro', { detail: false }));
    };
  }, [playing]);

  // Leaving the hero or the tab ends the intro: no voice from something out of sight.
  useEffect(() => {
    if (phase === 'idle' || phase === 'load' || !stageRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => !entry.isIntersecting && close(), { threshold: 0.2 });
    observer.observe(stageRef.current);
    const onHide = () => document.hidden && close();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && leave();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('keydown', onKey);
    };
  }, [phase, close, leave]);

  if (!parts.length || !look) return null;

  const away = reducedMotion ? { opacity: 0 } : null;
  const figure = {
    start: away ?? { x: '75vw', scale: 1.06, opacity: 1, filter: 'blur(5px)' },
    stay: { x: '0vw', scale: 1, opacity: 1, filter: 'blur(0px)', transition: { duration: enterMs / 1000, ease: [0.16, 1, 0.3, 1] as const } },
    gone: { ...(away ?? { x: '-110vw', scale: 1.06, filter: 'blur(5px)' }), transition: { duration: exitMs / 1000, ease: [0.7, 0, 0.84, 0] as const } },
  };
  const showText = !!part?.text.trim();
  // Once the talking is over there is nothing left to hear.
  const wordsAhead = parts.slice(index).some((item) => item.text.trim() || item.audioUrl) || !parts.some((item) => item.text.trim());
  const hasButtons = options.showMute || options.showSkip;

  return (
    <AnimatePresence>
      {phase !== 'idle' && (
        <motion.div
          ref={stageRef}
          className="avatar-stage"
          data-live={!!clip}
          role="region"
          aria-label="Introduction"
          initial={{ opacity: openingPlay ? 1 : 0 }}
          animate={{ opacity: phase === 'load' && !openingPlay ? 0 : 1 }}
          exit={{ opacity: 0, transition: { duration: 0.7, ease: 'easeInOut' } }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          data-hint={options.showSoundHint && !options.showMute}
          data-loading={phase === 'load'}
          aria-hidden={phase === 'load'}
        >
          {phase === 'load' && openingPlay && <span className="avatar-wait" aria-hidden="true" />}
          {parts.map((item, position) => {
            // This clip and the next one are kept ready, so one runs straight into the other.
            const source = clipOf(item);
            if (!source || position < index || position > index + 1) return null;
            return (
              <LiveClip
                key={item.id}
                ref={(element) => { clipRefs.current[item.id] = element; }}
                src={source}
                background={options.clipBackground}
                visible={position === index}
                muted={!sound}
              />
            );
          })}
          {!clip && phase !== 'load' && (options.allowPicture || !part?.videoUrl) && (
            <motion.div className="avatar-figure" style={{ height: `${options.heightPercent}%` }} variants={figure} initial="start" animate={phase === 'exit' ? 'gone' : 'stay'}>
              <img src={look.image} alt={look.name} draggable={false} />
              <span className="avatar-shadow" aria-hidden="true" />
            </motion.div>
          )}

          {(phase === 'enter' || phase === 'talk') && !sound && wordsAhead && options.showSoundHint && !options.showMute && (
            <button type="button" className="avatar-hint">
              <Volume2 size={19} aria-hidden="true" />
              Tap to hear me
            </button>
          )}

          {phase !== 'load' && (options.showCaptions || hasButtons) && (
          <div className="avatar-panel" data-plain={!options.showCaptions} data-quiet={!!clip && !part?.text.trim()} data-side={index > 0 && !part?.text.trim() ? 'right' : 'left'}>
            {options.showCaptions && (
            <>
            <div className="avatar-lines" aria-live="polite">
              <AnimatePresence mode="wait">
                {phase === 'talk' && part && (
                  <motion.div key={part.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                    {part.label && part.text.trim() && <p className="avatar-label">{part.label}</p>}
                    {showText && <p className="avatar-text">{clip ? sentencesOf(part.text)[sentence] ?? '' : part.text}</p>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="avatar-progress" aria-hidden="true">
              {parts.map((item, position) => (
                <span key={item.id} data-state={position < index || phase === 'exit' ? 'done' : position === index && phase === 'talk' ? 'now' : 'next'} />
              ))}
            </div>
            </>
            )}
            {hasButtons && (
            <div className="avatar-controls">
              {options.showMute && (
              <button type="button" onClick={() => { mutedByVisitor.current = sound; setSound(!sound); }} aria-pressed={sound} className="avatar-button avatar-button-main">
                {sound ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
                {sound ? 'Mute' : 'Turn on sound'}
              </button>
              )}
              {options.showSkip && (
              <button type="button" onClick={leave} className="avatar-button">
                <SkipForward size={16} aria-hidden="true" />
                Skip intro
              </button>
              )}
            </div>
            )}
          </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AvatarIntro;
