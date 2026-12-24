import { bool, isObject, oneOf, text } from './readValues';

// The assistant behind the I logo in the corner of the site.

export type BotAnswer = { id: string; question: string; answer: string };
export type BotOptions = {
  name: string;
  greeting: string;
  /** Buttons shown before the first question. */
  prompts: string[];
  /** Your own questions and answers. They come before everything else the assistant knows. */
  answers: BotAnswer[];
  place: 'right' | 'left';
  /** Send Indra a copy of every conversation. */
  sendChats: boolean;
  /** Let visitors leave a message in the chat. */
  takeMessages: boolean;
  showWhatsApp: boolean;
  /** The small greeting beside the logo, shown once per visit. */
  showHello: boolean;
};

export const BOT_LIMITS = { name: 24, greeting: 220, prompt: 40, prompts: 6, answers: 40, question: 160, answer: 800 } as const;

export const DEFAULT_BOT: BotOptions = {
  name: 'Ask I',
  greeting: "Hi! I'm Indra's assistant. Ask me about his projects, services or skills, or leave him a message.",
  prompts: ['What services do you offer?', 'Show me live projects', 'What is your tech stack?', 'Send Indra a message'],
  answers: [],
  place: 'right',
  sendChats: true,
  takeMessages: true,
  showWhatsApp: true,
  showHello: true,
};

export const readBot = (raw: unknown): BotOptions => {
  if (!isObject(raw)) return DEFAULT_BOT;
  const base = DEFAULT_BOT;
  return {
    name: text(raw.name).trim().slice(0, BOT_LIMITS.name) || base.name,
    greeting: text(raw.greeting).trim().slice(0, BOT_LIMITS.greeting) || base.greeting,
    prompts: Array.isArray(raw.prompts) ? raw.prompts.map((item) => text(item).trim().slice(0, BOT_LIMITS.prompt)).filter(Boolean).slice(0, BOT_LIMITS.prompts) : base.prompts,
    answers: (Array.isArray(raw.answers) ? raw.answers : [])
      .filter(isObject)
      .slice(0, BOT_LIMITS.answers)
      .map((item, index) => ({
        id: text(item.id) || `a${index}`,
        question: text(item.question).slice(0, BOT_LIMITS.question),
        answer: text(item.answer).slice(0, BOT_LIMITS.answer),
      })),
    place: oneOf(raw.place, ['right', 'left'] as const, base.place),
    sendChats: bool(raw.sendChats, base.sendChats),
    takeMessages: bool(raw.takeMessages, base.takeMessages),
    showWhatsApp: bool(raw.showWhatsApp, base.showWhatsApp),
    showHello: bool(raw.showHello, base.showHello),
  };
};
