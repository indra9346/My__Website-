import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { SkipForward, Volume2, VolumeX } from 'lucide-react';
import { BUZZER_IMAGE, PRESS_ID, activeParts, filmOf, isSpoken } from '@/lib/siteSettings';
import type { AvatarOptions, ScriptPart } from '@/lib/siteSettings';
import { hasSpeech, readingMs, speak } from '@/lib/avatarVoice';
import LiveClip from './LiveClip';
import SmokeBurst from './SmokeBurst';
import type { Spot } from './SmokeBurst';
import type { BuzzerPressed } from '../background/BuzzerMark';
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
  /** On the site the smoke covers the whole window; in the admin preview it stays in its box. */
  wholePage?: boolean;
  /** The page may start to form now, while the person is still dissolving. */
  onReveal?: () => void;
  onFinish?: () => void;
};

const sentencesOf = (text: string) => text.trim().match(/[^.!?]+[.!?]+|\S[^.!?]*$/g)?.map((line) => line.trim()) ?? [];

// Browsers allow sound only after the visitor has clicked or tapped somewhere.
const mayPlaySound = () => navigator.userActivation?.hasBeenActive ?? false;

/** Speaks one part: your recording, else the voice of the device, else only its reading time. */
const say = (part: ScriptPart, sound: boolean, voice: AvatarOptions['voice'], next: () => void): (() => void) => {
  const line = part.text.trim();
  const readOnly = () => {
    const timer = window.setTimeout(next, readingMs(line));
    return () => window.clearTimeout(timer);
  };
  if (!sound) return readOnly();

  const sayWithBrowser = () => (line && hasSpeech() ? speak(line, voice, next) : readOnly());
  if (!part.audioUrl) return sayWithBrowser();

  let stopFallback: (() => void) | null = null;
  let stopped = false;
  const audio = new Audio(part.audioUrl);
  audio.volume = voice.volume;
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
};

/** Seconds between the press and the first wisp of the person dissolving. */
const HOLD = 0.45;
const SMOKE = 'smoke';

const AvatarIntro = ({ options, playRequest, opening = false, mayStart = true, wholePage = false, onReveal, onFinish }: Props) => {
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
  const clipOf = (item?: ScriptPart) => {
    const film = item ? filmOf(item, options) : '';
    return film && !brokenClips.includes(clipFor(film, box)) ? clipFor(film, box) : '';
  };
  // In a clip the person walks in and out by themselves, so the stage does not move them.
  const clip = clipOf(part);

  // The ending: the press, the smoke, the person dissolving and the page forming behind.
  const { ending } = options;
  const bursts = ending.kind === 'buzzer' && !reducedMotion && (ending.smoke || ending.water);
  const [ended, setEnded] = useState<'no' | 'going' | 'open'>('no');
  const [dissolve, setDissolve] = useState(0);
  const [burst, setBurst] = useState<Spot | null>(null);
  // The hand is on the button; `deep` once the button has given way.
  const [push, setPush] = useState<{ x: number; y: number; deep: boolean } | null>(null);
  const buzzer = useRef<HTMLImageElement>(null);
  const timers = useRef<number[]>([]);
  const revealRef = useRef(onReveal);
  revealRef.current = onReveal;
  // The clip that has just ended fades over the next one, so no change of clip can be seen.
  const [fading, setFading] = useState(-1);

  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const close = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setPhase((current) => {
      if (current !== 'idle') window.setTimeout(() => finishRef.current?.(), 0);
      return 'idle';
    });
  }, []);
  const vanish = useCallback(() => {
    if (timers.current.length) return;
    const later = (seconds: number, job: () => void) => timers.current.push(window.setTimeout(job, seconds * 1000));
    setEnded('going');
    setPush((now) => now && { ...now, deep: true });
    const button = buzzer.current?.getBoundingClientRect();
    if (wholePage && button?.width && ending.kind === 'buzzer') {
      const detail = { x: button.left + button.width / 2, y: button.top + button.height / 2, size: button.width, delay: ending.pageDelay };
      window.dispatchEvent(new CustomEvent<BuzzerPressed>('buzzer-pressed', { detail }));
    }
    later(HOLD, () => setDissolve(ending.dissolveSeconds));
    later(ending.pageDelay, () => {
      setEnded('open');
      revealRef.current?.();
    });
    later(Math.max(HOLD + ending.dissolveSeconds, ending.pageDelay + 1.3) + 0.15, close);
  }, [close, ending, wholePage]);
  // The hand has reached the button: a little creeps out first. The burst itself calls `vanish`.
  const pressing = useRef(false);
  const playingNow = useRef('');
  const unlocked = useRef(new WeakSet<HTMLVideoElement>());
  playingNow.current = phase === 'talk' || phase === 'enter' ? part?.id ?? '' : burst ? SMOKE : '';
  const press = useCallback(() => {
    if (pressing.current) return;
    pressing.current = true;
    const film = clipRefs.current[PRESS_ID];
    const button = buzzer.current?.getBoundingClientRect();
    const place = film?.parentElement?.getBoundingClientRect();
    if (button?.width && place?.width && !ending.clipUrl) {
      setPush({ x: (button.left + button.width / 2 - place.left) / place.width, y: (button.top + button.height / 2 - place.top) / place.height, deep: false });
    }
    if (!bursts || !button?.width) {
      vanish();
      return;
    }
    // The person keeps the hand there, calmly, for as long as the slow start lasts.
    if (film && ending.buildSeconds) film.playbackRate = Math.min(1, Math.max(0.4, (film.duration - film.currentTime) / (ending.buildSeconds + 1.4)));
    const corner = wholePage ? null : stageRef.current?.getBoundingClientRect();
    setBurst({ x: button.left + button.width / 2 - (corner?.left ?? 0), y: button.top + button.height / 2 - (corner?.top ?? 0), size: button.width });
  }, [bursts, ending, vanish, wholePage]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const leave = useCallback(() => setPhase((current) => (current === 'idle' ? current : 'exit')), []);
  const waitRef = useRef<() => void>();
  const next = useCallback(() => {
    waitRef.current?.();
    if (index + 1 >= parts.length) {
      // The film of the press may stop on its last picture while the person dissolves.
      if (timers.current.length || pressing.current) return;
      if (ending.kind === 'fade' && clip) vanish();
      else leave();
      return;
    }
    const go = () => {
      waitRef.current?.();
      setFading(index);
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
  }, [index, parts, leave, vanish, ending.kind, clip]);
  useEffect(() => () => waitRef.current?.(), []);
  useEffect(() => {
    if (fading < 0) return undefined;
    const timer = window.setTimeout(() => setFading(-1), 420);
    return () => window.clearTimeout(timer);
  }, [fading]);

  // Start only when the picture is ready, so nobody sees an empty stage.
  useEffect(() => {
    if (!playRequest || !parts.length || !look) return undefined;
    let cancelled = false;
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setEnded('no');
    setDissolve(0);
    setBurst(null);
    setPush(null);
    pressing.current = false;
    setFading(-1);
    const begin = () => {
      if (cancelled) return;
      setIndex(0);
      setBrokenClips([]);
      mutedByVisitor.current = false;
      setSound(mayPlaySound());
      setPhase('enter');
    };
    if (filmOf(parts[0], options)) {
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
      const at = startOf(filmOf(parts[0], options), box);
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
    // Editing options in the admin must not start the loading again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // A clip with its own voice is only muted or unmuted when the sound changes. Stopping and starting
  // it as well can leave a phone standing still for seconds. Spoken words do have to start again.
  const soundNow = useRef(sound);
  soundNow.current = sound;
  const spokenSound = sound && !(clip && part && !isSpoken(part));
  // Say the current part: your clip, else your recording, else the browser voice, else captions alone.
  useEffect(() => {
    if (phase !== 'talk' || !part) return undefined;
    // A clip that will not load is skipped. The still picture steps in only if the admin allows it.
    if (!clip && part.videoUrl && !options.allowPicture) {
      next();
      return undefined;
    }

    if (clip && !isSpoken(part)) {
      const video = clipRefs.current[part.id];
      if (!video) return undefined;
      video.muted = !soundNow.current || (part.id === PRESS_ID && !ending.sound);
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
      // The film shows the hand reaching the button at one exact moment: everything starts there.
      const watchPress = part.id === PRESS_ID ? window.setInterval(() => video.currentTime >= ending.pressAt && press(), 16) : 0;
      video.addEventListener('timeupdate', follow);
      video.addEventListener('ended', next);
      video.addEventListener('error', failed);
      video.play().catch((error: DOMException) => {
        if (error.name === 'NotAllowedError' && !video.muted) {
          // The browser wants a touch before any sound: carry on in silence until then.
          video.muted = true;
          setSound(false);
          video.play().catch(() => undefined);
        }
        else if (error.name !== 'AbortError') failed();
      });
      return () => {
        window.clearInterval(watch);
        window.clearInterval(watchExit);
        window.clearInterval(watchPress);
        video.removeEventListener('timeupdate', follow);
        video.removeEventListener('ended', next);
        video.removeEventListener('error', failed);
        video.pause();
      };
    }

    // Your own words: the person moves as when talking, and a recording or a voice speaks them.
    const body = clip ? clipRefs.current[part.id] : null;
    if (body) {
      body.muted = true;
      body.play().catch(() => undefined);
    }
    const stopSpeaking = say(part, spokenSound, options.voice, next);
    return () => {
      stopSpeaking();
      body?.pause();
    };
  }, [phase, part, clip, spokenSound, next, press, options.voice, options.allowPicture, ending.pressAt, ending.sound, box]);

  // The browser refused sound: the first click, tap or key anywhere turns the voice on, and a talk
  // that has already begun starts again, so the visitor hears all of it. Taps while the clips
  // are loading, or before a refusal is known, unlock the clips as well.
  //
  // Phones unlock each clip only inside the tap itself. An iPhone lets one clip at a time have
  // sound and stops the others, so the ones not on the stage are unlocked in silence.
  const unlock = useCallback((onStage: string) => {
    Object.entries(clipRefs.current).forEach(([id, video]) => {
      if (!video || (onStage && (id === onStage || !video.paused)) || unlocked.current.has(video)) return;
      unlocked.current.add(video);
      video.muted = true;
      const at = video.currentTime;
      video.play().then(() => {
        // It may have become the clip on the stage meanwhile.
        if (playingNow.current === id) return;
        video.pause();
        video.currentTime = at;
      }).catch(() => unlocked.current.delete(video));
    });
  }, []);
  // "Play my intro" makes the clips only after the tap, so that same tap unlocks them here.
  useLayoutEffect(() => {
    if (phase === 'load' && !openingPlay) unlock('');
  }, [phase, openingPlay, unlock]);
  useEffect(() => {
    if (phase === 'idle') return undefined;
    let touch = { x: 0, y: 0 };
    const down = (event: TouchEvent) => { touch = { x: event.touches[0].clientX, y: event.touches[0].clientY }; };
    const wake = (event: Event) => {
      if (mutedByVisitor.current || (event as KeyboardEvent).key === 'Escape') return;
      // The buttons do their own work; everywhere else counts, right up to their edges.
      if (event.target instanceof Element && event.target.closest('.avatar-panel button')) return;
      // The end of a scroll is a touch too, but it does not allow sound. An iPhone sends no click
      // for a tap on a picture, so a touch that stayed in place has to be enough.
      if (event.type === 'touchend') {
        const end = (event as TouchEvent).changedTouches[0];
        if (end && Math.hypot(end.clientX - touch.x, end.clientY - touch.y) > 14) return;
      }
      unlock(phase === 'load' ? '' : part?.id ?? '');
      if (hasSpeech()) window.speechSynthesis.resume();
      if (phase === 'load' || !part) return;
      const video = clipRefs.current[part.id];
      const quiet = isSpoken(part) || (part.id === PRESS_ID && !ending.sound);
      // `sound` can be ahead of the browser, which may still have kept this clip silent.
      if (sound && (!video || quiet || (!video.muted && !video.paused))) return;
      if (video) {
        if (part.text.trim()) video.currentTime = 0;
        video.muted = quiet;
        video.play().catch((error: DOMException) => {
          // A restart also ends up here; only a real refusal goes back to silence.
          if (error.name !== 'NotAllowedError') return;
          video.muted = true;
          setSound(false);
          video.play().catch(() => undefined);
        });
      }
      setSound(true);
    };
    const kinds = ['click', 'touchend', 'keydown'];
    document.addEventListener('touchstart', down, { capture: true, passive: true });
    kinds.forEach((kind) => document.addEventListener(kind, wake, true));
    return () => {
      document.removeEventListener('touchstart', down, true);
      kinds.forEach((kind) => document.removeEventListener(kind, wake, true));
    };
  }, [phase, sound, part, ending.sound, unlock]);

  const hideResume = phase !== 'idle' && phase !== 'load' && !options.showResume;
  useEffect(() => {
    if (!hideResume) return undefined;
    document.documentElement.dataset.introResume = 'hidden';
    return () => {
      delete document.documentElement.dataset.introResume;
    };
  }, [hideResume]);

  // The moving background rests while the intro plays, so the clip gets the graphics card to itself.
  const playing = (phase !== 'idle' && phase !== 'load') || !!burst;
  useEffect(() => {
    if (!playing) return undefined;
    window.dispatchEvent(new CustomEvent('avatar-intro', { detail: true }));
    return () => {
      window.dispatchEvent(new CustomEvent('avatar-intro', { detail: false }));
    };
  }, [playing]);

  // Everything below the first screen rests as well, until the smoke has cleared or the visitor scrolls.
  useEffect(() => {
    if (!playing || !wholePage) return undefined;
    const root = document.documentElement;
    const kinds = ['scroll', 'wheel', 'touchmove', 'keydown'] as const;
    const wakeUp = () => {
      delete root.dataset.introRest;
      kinds.forEach((kind) => window.removeEventListener(kind, wakeUp));
    };
    root.dataset.introRest = '';
    kinds.forEach((kind) => window.addEventListener(kind, wakeUp, { passive: true }));
    return wakeUp;
  }, [playing, wholePage]);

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

  const phone = box.width <= box.height;
  // The smoke loads while the person talks, and outlives the stage until it has cleared.
  const smokeWanted = bursts && ((index > 0 && phase !== 'idle') || !!burst);
  const smoke = smokeWanted && (
    <SmokeBurst
      ref={(element) => { clipRefs.current[SMOKE] = element; }}
      options={ending}
      from={burst}
      person={() => clipRefs.current[PRESS_ID]}
      background={options.clipBackground}
      onBurst={vanish}
      muted={!sound || !ending.sound}
      phone={phone}
      onOver={() => setBurst(null)}
    />
  );

  return (
    <>
    {smoke && (wholePage ? createPortal(smoke, document.body) : smoke)}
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
          data-ending={ended}
          data-buzzer={ending.kind === 'buzzer'}
          aria-hidden={phase === 'load'}
        >
          <span className="avatar-ground" aria-hidden="true" />
          {ending.kind === 'buzzer' && (
            <div className="avatar-clip avatar-wall" data-hung={phase !== 'load'} data-pressed={!!push || ended !== 'no'} aria-hidden="true">
              <img ref={buzzer} src={ending.buzzerImage || BUZZER_IMAGE} alt="" style={ending.clipUrl ? { left: `${ending.buzzerX}%`, top: `${ending.buzzerY}%` } : undefined} />
            </div>
          )}
          {phase === 'load' && openingPlay && <span className="avatar-wait" aria-hidden="true" />}
          {parts.map((item, position) => {
            // This clip and the next one are kept ready, so one runs straight into the other.
            const source = clipOf(item);
            if (!source || (position < index && position !== fading) || position > index + 1) return null;
            return (
              <LiveClip
                key={item.id}
                ref={(element) => { clipRefs.current[item.id] = element; }}
                src={source}
                background={options.clipBackground}
                visible={position === index}
                fading={position === fading}
                muted={!sound || isSpoken(item) || (item.id === PRESS_ID && !ending.sound)}
                loop={isSpoken(item)}
                dissolve={position === index ? dissolve : 0}
                push={item.id === PRESS_ID ? push : null}
              />
            );
          })}
          {!clip && phase !== 'load' && options.allowPicture && (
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
          <div className="avatar-panel" data-over={ended !== 'no'} data-plain={!options.showCaptions} data-quiet={!!clip && !part?.text.trim()} data-side={index > 0 && !part?.text.trim() ? 'right' : 'left'}>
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
              <button type="button" onClick={close} className="avatar-button">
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
    </>
  );
};

export default AvatarIntro;
