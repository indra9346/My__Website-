import { answer, normalize } from '@/components/ai/aria/engine';
import type { AriaContext } from '@/components/ai/aria/engine';
import { buildProjectGroups, cleanText, projectGroupMeta } from '@/lib/projects';
import type { Project } from '@/lib/projects';
import type { FlagOptions } from '@/lib/flagSettings';
import type { BotOptions } from '@/lib/botSettings';
import { ARIA_PROFILE } from '../../../supabase/functions/_shared/aria-knowledge';

// What the assistant says. It answers only from this site: the admin's own answers first, then the
// live projects and services, then the facts of the resume. It never makes anything up.

export type BotLink = { label: string; href: string };
export type BotReply = { text: string; links: BotLink[]; next: string[]; form?: boolean; unsure?: boolean; ctx: AriaContext };
export type BotFacts = { bot: BotOptions; flag: FlagOptions; projects: Project[] | undefined };

const FILLER = new Set('a an the is are was were do does did you your he his him indra me my i we us of in on at to for with and or it its this that there have has had can could will would what which who how when where why tell show give about any please'.split(' '));
const wordsIn = (line: string) => normalize(line).split(' ').filter((word) => word && !FILLER.has(word));
const stem = (word: string) => (word.length > 4 ? word.replace(/(ing|es|s)$/, '') : word);

/** How much of the shorter line's meaning is in the other one, from 0 to 1. */
const likeness = (a: string, b: string) => {
  const left = new Set(wordsIn(a).map(stem));
  const right = new Set(wordsIn(b).map(stem));
  if (!left.size || !right.size) return normalize(a) === normalize(b) ? 1 : 0;
  let shared = 0;
  left.forEach((word) => {
    if (right.has(word)) shared += 1;
  });
  return (2 * shared) / (left.size + right.size);
};

const short = (text: string | null, limit = 260) => {
  const line = cleanText(text ?? '').replace(/\s+/g, ' ');
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit);
  const sentence = cut.lastIndexOf('. ');
  return sentence > limit * 0.4 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;.]+$/, '')}…`;
};
const titleOf = (project: Project) => cleanText(project.title ?? '') || 'Untitled project';
const web = (href: string | null) => (href && /^https?:\/\//i.test(href.trim()) ? href.trim() : '');
const linksOf = (project: Project): BotLink[] =>
  [web(project.Demo) && { label: `Open ${titleOf(project)}`, href: web(project.Demo) }, web(project.github) && { label: 'Source code', href: web(project.github) }].filter((link): link is BotLink => !!link);

const COMMON = new Set(['project', 'projects', 'website', 'site', 'app', 'platform', 'management', 'system', 'services', 'service', 'online', 'web', 'data', 'portfolio', 'digital', 'solutions', 'full', 'stack', 'video', 'student']);
const findLiveProject = (question: string, projects: Project[]) => {
  const asked = ` ${normalize(question)} `;
  const joined = asked.replace(/ /g, '');
  let best: { project: Project; score: number } | undefined;
  projects.forEach((project) => {
    const title = normalize(titleOf(project));
    if (!title) return;
    const names = titleOf(project).split(/\s[-–|:]\s|\s?\(/)[0];
    const name = normalize(names);
    let score = 0;
    if (asked.includes(` ${title} `)) score = 100 + title.length;
    else if (name && !COMMON.has(name) && (asked.includes(` ${name} `) || (name.length > 5 && joined.includes(name.replace(/ /g, ''))))) score = 60 + name.length;
    else {
      const own = name.split(' ').filter((word) => word.length > 3 && !COMMON.has(word));
      const hits = own.filter((word) => asked.includes(` ${word} `)).length;
      if (own.length && hits === own.length) score = 20 + hits;
    }
    if (score && (!best || score > best.score)) best = { project, score };
  });
  return best?.project;
};

const has = (line: string, ...patterns: RegExp[]) => patterns.some((pattern) => pattern.test(line));
const list = (lines: string[]) => lines.map((line) => `• ${line}`).join('\n');
const MESSAGE = 'Send Indra a message';

export const think = (question: string, ctx: AriaContext, { bot, flag, projects = [] }: BotFacts): BotReply => {
  const say = (text: string, extra: Partial<BotReply> = {}): BotReply => ({ text, links: [], next: [], ctx, ...extra });
  const line = question.toLowerCase();
  const offer = bot.takeMessages ? [MESSAGE] : [];
  const contact: BotLink[] = [
    ...(bot.showWhatsApp ? [{ label: 'WhatsApp', href: `https://wa.me/${ARIA_PROFILE.phone.replace(/\D/g, '')}` }] : []),
    { label: 'Email', href: `mailto:${ARIA_PROFILE.email}` },
  ];

  if (bot.takeMessages && has(line, /\b(send|leave|drop|pass|write|give)\b.*\b(message|msg|note|enquiry|inquiry)\b/, /\b(tell|inform|ask|ping|text)\s+(indra|him)\b/, /\b(call|contact|reach|ping)\s+me\b/, /\bmessage\s+(indra|him|you)\b/, /\b(hire|book)\s+(indra|him|you)\b/)) {
    return say('Sure. Fill this in and it goes straight to Indra.', { form: true });
  }

  const own = bot.answers.filter((item) => item.question.trim() && item.answer.trim()).map((item) => ({ item, score: likeness(question, item.question) })).sort((a, b) => b.score - a.score)[0];
  if (own && own.score >= 0.6) return say(own.item.answer, { next: [...bot.prompts.filter((prompt) => prompt !== question).slice(0, 2), ...offer].filter((value, index, all) => all.indexOf(value) === index) });

  const services = [...new Set(flag.slides.filter((slide) => slide.enabled).flatMap((slide) => slide.items))];
  if (has(line, /\b(price|pricing|cost|charge|charges|rate|rates|budget|quote|quotation|fees?|how much)\b/)) {
    return say('The price depends on what you need, so Indra quotes each project himself. Tell him what you want to build and he will reply with a price.', { links: contact, next: [...offer, 'What services do you offer?'] });
  }
  if (services.length && has(line, /\bservices?\b/, /\b(offer|provide)\b/, /\bwhat (can|do) (you|he|indra) (do|build|make)\b/, /\b(marketing|advert\w*|ads|promo\w*|seo|hosting)\b/) && !has(line, /hosting ?baba/)) {
    return say(`Indra can help you with:\n${list(services)}`, { links: contact, next: [...offer, 'Show me live projects', 'What does it cost?'] });
  }

  if (has(line, /\b(salary|ctc|lpa|package|stipend|notice period)\b/)) {
    return say('That is for Indra to answer himself. Ask him directly.', { links: contact, next: offer });
  }
  if (has(line, /\b(work|works|worked|working|job|jobs|company|companies|employer|employers|career)\b.*\b(before|previous|previously|earlier|past|now|currently|history)\b/, /\b(previous|past|current|earlier|last)\s+(job|jobs|role|roles|work|company|companies|employer|employers)\b/, /\bwhere (does|did|do|is|has) .*\bwork/, /\b(work )?experience\b/)) {
    return say(`Indra's experience:\n${list(ARIA_PROFILE.roles.map((role) => (role.company === 'client businesses' ? `${role.title} (${role.period})` : `${role.title}, ${role.company} (${role.period})`)))}`, { links: [{ label: 'About Indra', href: '#about' }], next: ['Show me live projects', ...offer] });
  }
  if (has(line, /\b(join|joining|start date|available|availability|free to|full[- ]time|vacancy|opening|job offer)\b/)) {
    return say(`${ARIA_PROFILE.availability} He is working at the moment, so ask him directly about dates.`, { links: contact, next: [...offer, 'Resume'] });
  }
  if (bot.takeMessages && has(line, /\b(i|we)\s+(need|want|require|am looking for|are looking for)\b/, /\bi'?m looking for\b/, /\b(build|make|create|develop|design)\s+(me|us|my|our)\b/)) {
    return say('Good, that is the kind of work Indra takes on. Leave your contact here and he will come back to you about it.', { form: true, links: contact });
  }

  // "Hosting Baba projects" asks for the whole group, not for one project with that name in it.
  const wholeGroup = /\bprojects\b/.test(line) && buildProjectGroups(projects).some((item) => item.companyName && normalize(question).includes(normalize(item.companyName).split(' ').slice(0, 2).join(' ')));
  const project = projects.length && !wholeGroup ? findLiveProject(question, projects) : undefined;
  if (project) {
    const about = short(project.Description) || 'It is one of the projects on this site.';
    const stack = (project.Tags ?? []).slice(0, 8).join(', ');
    return say(`${titleOf(project)}${project.status === 'ongoing' ? ' (ongoing)' : ''}: ${about}${stack ? `\nBuilt with ${stack}.` : ''}`, {
      links: linksOf(project),
      next: ['Show me live projects', ...offer],
      ctx: { lastIntent: 'projects' },
    });
  }
  if (projects.length && has(line, /\bprojects?\b/, /\b(portfolio|work samples?|recent work|clients?)\b/)) {
    const groups = buildProjectGroups(projects);
    const group = groups.find((item) => (item.companyName && normalize(question).includes(normalize(item.companyName).split(' ').slice(0, 2).join(' '))) || (item.id === 'client' && /\bclients?\b/.test(line)) || (item.id === 'academic' && /\b(academic|college)\b/.test(line)) || (item.id === 'personal' && /\b(personal|open source)\b/.test(line)));
    const tag = !group && projects.flatMap((item) => item.Tags ?? []).find((item) => item.length > 1 && ` ${normalize(question)} `.includes(` ${normalize(item)} `));
    const chosen = group ? group.projects : tag ? projects.filter((item) => item.Tags?.includes(tag)) : null;
    if (chosen) {
      return say(`${group ? `${group.title} (${chosen.length})` : `Projects built with ${tag} (${chosen.length})`}:\n${list(chosen.slice(0, 8).map(titleOf))}${chosen.length > 8 ? `\nand ${chosen.length - 8} more in the Work section.` : ''}`, {
        links: [...chosen.filter((item) => web(item.Demo)).slice(0, 3).map((item) => ({ label: titleOf(item), href: web(item.Demo) })), { label: 'See all work', href: '#projects' }],
        next: chosen.slice(0, 2).map(titleOf),
      });
    }
    const live = projects.filter((item) => web(item.Demo));
    if (has(line, /\b(live|online|links?|demo|visit|open|see)\b/)) {
      const best = [...live].sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite)).slice(0, 5);
      return say(`${live.length} of Indra's ${projects.length} projects are live. Here are some to open:`, { links: [...best.map((item) => ({ label: titleOf(item), href: web(item.Demo) })), { label: 'See all work', href: '#projects' }], next: ['How many projects?', ...offer] });
    }
    return say(`Indra has ${projects.length} projects on this site, and ${live.length} of them are live:\n${list(groups.map((item) => `${item.title}: ${projectGroupMeta(item)}`))}`, {
      links: [{ label: 'See all work', href: '#projects' }],
      next: ['Show me live projects', ...groups.filter((item) => item.id !== 'favorites').slice(0, 2).map((item) => item.title)],
    });
  }

  const { reply, ctx: after } = answer(question, ctx);
  const known = { ctx: after };
  switch (reply.intent) {
    case 'greeting':
      return say('Hello! What would you like to know about Indra and his work?', { ...known, next: bot.prompts });
    case 'goodbye':
      return say('Thanks for visiting! You can reach Indra any time.', { ...known, links: contact });
    case 'about_assistant':
    case 'ai_world':
      return say("I'm the assistant of Indra's portfolio. I answer from what is on this site and in his resume, and I can pass your message on to him.", { ...known, next: bot.prompts });
    case 'contact':
      return say(`You can reach Indra by email at ${ARIA_PROFILE.email} or by phone at ${ARIA_PROFILE.phone}.`, { ...known, links: [...contact, { label: 'LinkedIn', href: ARIA_PROFILE.linkedin }, { label: 'GitHub', href: ARIA_PROFILE.github }], next: offer });
    case 'resume':
      return say("Here is Indra's resume.", { ...known, links: [{ label: 'Open resume', href: ARIA_PROFILE.resume }], next: ['What is your tech stack?', ...offer] });
    case 'availability':
      return say(`${ARIA_PROFILE.availability} Tell him what you have in mind.`, { ...known, links: contact, next: offer });
    case 'skills':
      return say(`Indra's skills:\n${list(ARIA_PROFILE.skills.map((group) => `${group.label}: ${group.items.join(', ')}`))}`, { ...known, next: ['Show me live projects', 'Education'] });
    case 'education':
      return say(`Education:\n${list(ARIA_PROFILE.education.map((item) => `${item.qualification}, ${item.school} (${item.year}, ${item.score})`))}`, { ...known, next: ['Certifications', 'Skills'] });
    case 'certifications':
      return say(`Certifications:\n${list([...ARIA_PROFILE.certifications])}`, { ...known, links: [{ label: 'Google Skills profile', href: ARIA_PROFILE.googleSkills }], next: ['Skills'] });
    case 'unknown':
      return say(`I don't have that in Indra's portfolio.${bot.takeMessages ? ' I can pass your question on to him.' : ` You can ask him at ${ARIA_PROFILE.email}.`}`, { ...known, unsure: true, next: [...offer, ...bot.prompts.filter((prompt) => prompt !== MESSAGE).slice(0, 2)] });
    default:
      return say(reply.text, { ...known, next: [...reply.suggestions.slice(0, 2), ...offer] });
  }
};
