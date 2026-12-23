import type { AvatarOptions } from './siteSettings';

// The visitor's own browser supplies these voices, so the best match differs per device.
const PREFERRED = [/prabhat.*natural/i, /ravi/i, /rishi/i, /andrew.*natural/i, /brian.*natural/i, /google uk english male/i, /ryan.*natural/i, /daniel/i];

export const hasSpeech = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export const englishVoices = (): SpeechSynthesisVoice[] =>
  hasSpeech() ? window.speechSynthesis.getVoices().filter((voice) => /^en/i.test(voice.lang)) : [];

export const pickVoice = (name: string): SpeechSynthesisVoice | null => {
  const voices = englishVoices();
  const chosen = name && voices.find((voice) => voice.name === name);
  if (chosen) return chosen;
  for (const pattern of PREFERRED) {
    const match = voices.find((voice) => pattern.test(voice.name));
    if (match) return match;
  }
  return voices.find((voice) => /en[-_]IN/i.test(voice.lang)) ?? voices[0] ?? null;
};

/** Comfortable reading time, used for captions without sound. */
export const readingMs = (text: string) => Math.max(2200, (text.trim().split(/\s+/).length / 2.5) * 1000 + 700);

/** Whole sentences, a few at a time: some browsers go silent in the middle of a long text. */
const breaths = (text: string) => {
  const sentences: string[] = text.trim().match(/[^\n]+?(?:[.!?]+(?=\s|$)|\n|$)/g) ?? [];
  return sentences.reduce<string[]>((list, sentence) => {
    const last = list[list.length - 1];
    if (last && last.length + sentence.length < 170) list[list.length - 1] = `${last} ${sentence.trim()}`;
    else if (sentence.trim()) list.push(sentence.trim());
    return list;
  }, []);
};

/** Speaks the text and calls `onDone` once. Returns a function that stops it silently. */
export const speak = (text: string, voice: AvatarOptions['voice'], onDone: () => void): (() => void) => {
  const lines = breaths(text);
  let position = 0;
  let stopped = false;
  let guard = 0;
  let pause = 0;
  const match = pickVoice(voice.name);
  const say = () => {
    if (stopped) return;
    if (position >= lines.length) {
      stopped = true;
      onDone();
      return;
    }
    const line = lines[position];
    position += 1;
    const expected = readingMs(line) / voice.rate;
    const startedAt = Date.now();
    let over = false;
    const next = (wait: number) => {
      if (over || stopped) return;
      over = true;
      window.clearTimeout(guard);
      pause = window.setTimeout(say, wait);
    };
    // Some browsers never report the end of a sentence; the intro must not wait forever.
    guard = window.setTimeout(() => next(0), expected * 1.8 + 3000);
    const utterance = new SpeechSynthesisUtterance(line);
    if (match) utterance.voice = match;
    utterance.lang = match?.lang ?? 'en-IN';
    utterance.rate = voice.rate;
    utterance.pitch = voice.pitch;
    utterance.volume = voice.volume;
    // Others say a sentence is over at once without speaking it: keep its reading time.
    utterance.onend = () => {
      const spent = Date.now() - startedAt;
      next(spent > expected * 0.35 ? 60 : expected - spent);
    };
    // No voice on this device: wait as long as reading takes.
    utterance.onerror = () => next(Math.max(0, expected - (Date.now() - startedAt)));
    window.speechSynthesis.speak(utterance);
  };
  window.speechSynthesis.cancel();
  say();
  return () => {
    stopped = true;
    window.clearTimeout(guard);
    window.clearTimeout(pause);
    window.speechSynthesis.cancel();
  };
};
