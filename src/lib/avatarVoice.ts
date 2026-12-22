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

/** Speaks the text and calls `onDone` once. Returns a function that stops it silently. */
export const speak = (text: string, voice: AvatarOptions['voice'], onDone: () => void): (() => void) => {
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(guard);
    onDone();
  };
  // Some browsers never report the end of a sentence; the intro must not wait forever.
  const guard = window.setTimeout(done, (readingMs(text) / voice.rate) * 1.8 + 3000);
  const startedAt = Date.now();
  const expected = readingMs(text) / voice.rate;
  let fallback = 0;
  const utterance = new SpeechSynthesisUtterance(text);
  const match = pickVoice(voice.name);
  if (match) utterance.voice = match;
  utterance.lang = match?.lang ?? 'en-IN';
  utterance.rate = voice.rate;
  utterance.pitch = voice.pitch;
  utterance.volume = voice.volume;
  utterance.onend = () => {
    if (finished) return;
    // Some browsers say a sentence is over at once without speaking it: keep its reading time.
    const spent = Date.now() - startedAt;
    if (spent > expected * 0.35) done();
    else fallback = window.setTimeout(done, expected - spent);
  };
  utterance.onerror = () => {
    if (finished) return;
    // No voice on this device: leave the caption up for its reading time.
    window.clearTimeout(guard);
    fallback = window.setTimeout(done, readingMs(text));
  };
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return () => {
    finished = true;
    window.clearTimeout(guard);
    window.clearTimeout(fallback);
    window.speechSynthesis.cancel();
  };
};
