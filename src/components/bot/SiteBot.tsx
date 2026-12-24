import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Loader2, SendHorizontal, X } from 'lucide-react';
import iLogo from '@/assets/i-logo.svg';
import { useAI } from '@/context/AIContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { PROJECTS_QUERY_KEY, fetchProjects } from '@/lib/projects';
import { sendMessage } from '@/lib/sendMessage';
import { smoothScrollToId } from '@/lib/smoothScroll';
import type { AriaContext } from '@/components/ai/aria/engine';
import type { BotLink } from './brain';
import '@/styles/site-bot.css';

type Line = { id: number; from: 'bot' | 'visitor'; text: string; links?: BotLink[]; next?: string[]; form?: boolean };

const HELLO_KEY = 'site-bot-hello';
const QUIET_MS = 90_000;
/** Copies of one visit's chat are kept to two, so a long talk does not flood the inbox. */
const MAX_COPIES = 2;

const MessageForm = ({ draft, onSent }: { draft: string; onSent: (name: string) => void }) => {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState(draft);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [problem, setProblem] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const reach = contact.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reach);
    if (!isEmail && reach.replace(/\D/g, '').length < 8) {
      setProblem('Enter an email address or a phone number, so Indra can reply.');
      return;
    }
    setProblem('');
    setState('sending');
    const sent = await sendMessage({ _subject: `Portfolio chat: message from ${name.trim()}`, name: name.trim(), ...(isEmail ? { email: reach } : { phone: reach }), message: message.trim() });
    if (!sent) {
      setState('idle');
      setProblem('It could not be sent. Please try again, or use WhatsApp or email.');
      return;
    }
    setState('sent');
    onSent(name.trim());
  };

  if (state === 'sent') return <p className="site-bot-done"><Check size={16} aria-hidden="true" /> Sent to Indra</p>;
  return (
    <form className="site-bot-form" onSubmit={submit}>
      <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} autoComplete="name" /></label>
      <label>Email or phone<input value={contact} onChange={(event) => setContact(event.target.value)} required maxLength={120} autoComplete="email" /></label>
      <label>Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} required maxLength={2000} rows={3} /></label>
      {problem && <p role="alert" className="site-bot-problem">{problem}</p>}
      <button type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <SendHorizontal size={16} aria-hidden="true" />}
        {state === 'sending' ? 'Sending' : 'Send to Indra'}
      </button>
    </form>
  );
};

/** The I logo in the corner: it answers questions about Indra and passes messages on to him. */
const SiteBot = () => {
  const { visibility, theme } = useSiteSettings();
  const { bot, flag } = theme;
  const { aiModeState } = useAI();
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  const { data: projects } = useQuery({ queryKey: PROJECTS_QUERY_KEY, queryFn: fetchProjects });

  const [open, setOpen] = useState(false);
  const [hello, setHello] = useState(false);
  const [introPlaying, setIntroPlaying] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const ctx = useRef<AriaContext>({});
  const count = useRef(0);
  const busy = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const talk = useRef({ lines: [] as Line[], sent: 0, copies: 0 });
  talk.current.lines = lines;

  const available = visibility.chatBot && !/^\/(admin|auth)/.test(pathname) && aiModeState === 'inactive' && !introPlaying;

  useEffect(() => {
    const onIntro = (event: Event) => setIntroPlaying((event as CustomEvent<boolean>).detail);
    window.addEventListener('avatar-intro', onIntro);
    return () => window.removeEventListener('avatar-intro', onIntro);
  }, []);

  useEffect(() => {
    if (!available || !bot.showHello || open) return undefined;
    try {
      if (sessionStorage.getItem(HELLO_KEY)) return undefined;
    } catch {
      return undefined;
    }
    const show = window.setTimeout(() => {
      setHello(true);
      try {
        sessionStorage.setItem(HELLO_KEY, '1');
      } catch {
        /* private mode */
      }
    }, 5000);
    return () => window.clearTimeout(show);
  }, [available, bot.showHello, open]);
  useEffect(() => {
    if (!hello) return undefined;
    const hide = window.setTimeout(() => setHello(false), 9000);
    return () => window.clearTimeout(hide);
  }, [hello]);

  // Indra gets the chat once the visitor falls silent, closes it or leaves the page.
  const { sendChats } = bot;
  const sendCopy = useCallback(() => {
    const now = talk.current;
    const fresh = now.lines.slice(now.sent);
    if (!sendChats || now.copies >= MAX_COPIES || !fresh.some((line) => line.from === 'visitor')) return;
    now.sent = now.lines.length;
    now.copies += 1;
    if (import.meta.env.DEV) return;
    const message = fresh.map((line) => `${line.from === 'visitor' ? 'Visitor' : 'Assistant'}: ${line.text}`).join('\n\n').slice(0, 12000);
    void sendMessage({ _subject: 'Someone talked to your portfolio assistant', page: window.location.href, message });
  }, [sendChats]);
  useEffect(() => {
    if (!lines.length) return undefined;
    const timer = window.setTimeout(sendCopy, QUIET_MS);
    return () => window.clearTimeout(timer);
  }, [lines, sendCopy]);
  useEffect(() => {
    window.addEventListener('pagehide', sendCopy);
    return () => window.removeEventListener('pagehide', sendCopy);
  }, [sendCopy]);

  const add = (line: Omit<Line, 'id'>) => setLines((current) => [...current, { ...line, id: (count.current += 1) }]);

  const show = () => {
    setHello(false);
    setOpen(true);
    if (!lines.length) add({ from: 'bot', text: bot.greeting, next: bot.prompts });
  };
  const close = useCallback(() => {
    setOpen(false);
    sendCopy();
    window.setTimeout(() => button.current?.focus(), 0);
  }, [sendCopy]);

  useEffect(() => {
    if (!open) return undefined;
    // On a phone the keyboard would cover the greeting, so the field waits for a tap there.
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [lines, thinking, reducedMotion]);

  const ask = async (question: string) => {
    const text = question.trim().slice(0, 500);
    if (!text || busy.current) return;
    busy.current = true;
    add({ from: 'visitor', text });
    setDraft('');
    setThinking(true);
    try {
      const [{ think }] = await Promise.all([import('./brain'), new Promise((done) => window.setTimeout(done, reducedMotion ? 0 : 550))]);
      const reply = think(text, ctx.current, { bot, flag, projects });
      ctx.current = reply.ctx;
      let words = reply.text;
      if (reply.unsure) {
        // Where the Claude answers are switched on, they take the questions this engine cannot.
        const remote = await import('@/components/ai/aria/remote');
        if (remote.ARIA_LLM_ENABLED) {
          try {
            let full = '';
            for await (const piece of remote.streamAriaAnswer([{ role: 'user', content: text }], new AbortController().signal)) full += piece;
            if (full.trim()) words = full.trim();
          } catch {
            /* the answer above stands */
          }
        }
      }
      add({ from: 'bot', text: words, links: reply.links, next: reply.next, form: reply.form });
    } catch {
      add({ from: 'bot', text: 'Something went wrong on my side. Please ask again.' });
    } finally {
      busy.current = false;
      setThinking(false);
    }
  };

  const follow = (href: string) => {
    if (window.matchMedia('(max-width: 640px)').matches) close();
    smoothScrollToId(href.slice(1), { offset: 80 });
  };

  if (!available) return null;
  const last = lines[lines.length - 1];
  const asked = [...lines].reverse().find((line) => line.from === 'visitor');

  return (
    <div className="site-bot" data-place={bot.place} data-open={open}>
      <AnimatePresence>
        {open && (
          <motion.section
            key="panel"
            className="site-bot-panel"
            role="dialog"
            aria-label={bot.name}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <header>
              <img src={iLogo} alt="" width={38} height={38} />
              <div>
                <strong>{bot.name}</strong>
                <small>{bot.sendChats ? 'Indra gets a copy of this chat' : 'Answers about Indra and his work'}</small>
              </div>
              <button type="button" onClick={close} aria-label="Close chat"><X size={19} aria-hidden="true" /></button>
            </header>
            <div ref={log} className="site-bot-log" role="log" aria-live="polite" data-lenis-prevent>
              {lines.map((line) => (
                <motion.div key={line.id} className="site-bot-line" data-from={line.from} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.25 }}>
                  <p>{line.text}</p>
                  {!!line.links?.length && (
                    <div className="site-bot-links">
                      {line.links.map((link) =>
                        link.href.startsWith('#') ? (
                          <button key={link.href + link.label} type="button" onClick={() => follow(link.href)}>{link.label}</button>
                        ) : (
                          <a key={link.href + link.label} href={link.href} target="_blank" rel="noopener noreferrer">{link.label}<ArrowUpRight size={13} aria-hidden="true" /></a>
                        ),
                      )}
                    </div>
                  )}
                  {line.form && (
                    <MessageForm
                      draft={[...lines].reverse().find((item) => item.from === 'visitor' && item.id < line.id && !bot.prompts.includes(item.text) && !/\b(message|msg)\b/i.test(item.text))?.text ?? ''}
                      onSent={(name) => add({ from: 'bot', text: `Thank you${name ? `, ${name}` : ''}! Your message is with Indra. He will reply to you himself.`, next: ['Show me live projects'] })}
                    />
                  )}
                </motion.div>
              ))}
              {thinking && <div className="site-bot-line" data-from="bot"><p className="site-bot-dots" aria-label="Thinking"><i /><i /><i /></p></div>}
              {!thinking && !!last?.next?.length && (
                <div className="site-bot-next">
                  {last.next.filter((item) => item !== asked?.text).map((item) => (
                    <button key={item} type="button" onClick={() => ask(item)}>{item}</button>
                  ))}
                </div>
              )}
            </div>
            <form className="site-bot-ask" onSubmit={(event) => { event.preventDefault(); void ask(draft); }}>
              <input ref={input} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about Indra" aria-label="Your question" maxLength={500} enterKeyHint="send" />
              <button type="submit" disabled={!draft.trim() || thinking} aria-label="Send"><SendHorizontal size={18} aria-hidden="true" /></button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {hello && !open && (
          <motion.button key="hello" type="button" className="site-bot-hello" onClick={show} initial={{ opacity: 0, x: bot.place === 'right' ? 14 : -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
            Ask me anything about Indra
          </motion.button>
        )}
      </AnimatePresence>
      <button ref={button} type="button" className="site-bot-button" onClick={open ? close : show} aria-expanded={open} aria-label={open ? 'Close chat' : `Open chat: ${bot.name}`}>
        <span className="site-bot-ring" aria-hidden="true" />
        <img src={iLogo} alt="" width={60} height={60} />
      </button>
    </div>
  );
};

export default SiteBot;
