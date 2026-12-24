import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminPage, Choice, Field, Panel, SwitchRow, fieldClass } from '@/components/admin/site/parts';
import { useSettingsForm } from '@/components/admin/site/useSettingsForm';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { BOT_LIMITS } from '@/lib/botSettings';
import type { BotAnswer, BotOptions } from '@/lib/botSettings';

const Prompts = ({ prompts, onChange }: { prompts: string[]; onChange: (prompts: string[]) => void }) => {
  const [lines, setLines] = useState(prompts.join('\n'));
  return (
    <Field label="Buttons with ready questions" note={`One per line, up to ${BOT_LIMITS.prompts}.`}>
      {(id) => (
        <textarea id={id} rows={5} value={lines} className={fieldClass}
          onChange={(event) => {
            setLines(event.target.value);
            onChange(event.target.value.split('\n').map((line) => line.trim().slice(0, BOT_LIMITS.prompt)).filter(Boolean).slice(0, BOT_LIMITS.prompts));
          }} />
      )}
    </Field>
  );
};

const problemWith = (form: BotOptions) => {
  if (!form.name.trim() || !form.greeting.trim()) return 'The assistant needs a name and a greeting.';
  if (form.answers.some((item) => !item.question.trim() || !item.answer.trim())) return 'Every answer of yours needs both a question and an answer.';
  return null;
};

const AdminBot = () => {
  const { visibility, theme, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveTheme = useSettingsSaver('theme');
  const { form, change, dirty, saved } = useSettingsForm(theme.bot);
  const locked = !loaded || !ready || saveVisibility.isPending || saveTheme.isPending;
  const problem = problemWith(form);
  const changeAnswer = (id: string, patch: Partial<BotAnswer>) => change({ answers: form.answers.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  const save = <Button onClick={() => saveTheme.mutate({ ...theme, bot: form }, { onSuccess: saved })} disabled={locked || !dirty || !!problem}>{saveTheme.isPending ? 'Saving' : 'Save changes'}</Button>;

  return (
    <AdminPage title="Assistant" intro="The I logo in the corner of your site. It answers from your projects, flag services and resume facts, and passes messages on to you." action={save}>
      {problem && <p role="alert" className="mb-4 text-sm text-red-400">{problem}</p>}
      <Panel title="Show or hide">
        <SwitchRow label="Show the assistant" note="Saved at once." checked={visibility.chatBot} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, chatBot: on })} />
        <SwitchRow label="Greeting bubble" note="A short invitation beside the logo, once per visit." checked={form.showHello} onChange={(showHello) => change({ showHello })} />
        <SwitchRow label="WhatsApp button in answers" checked={form.showWhatsApp} onChange={(showWhatsApp) => change({ showWhatsApp })} />
      </Panel>
      <Panel title="Messages to you" note="They arrive by email, through the same service as your contact form.">
        <SwitchRow label="Visitors can leave a message" checked={form.takeMessages} onChange={(takeMessages) => change({ takeMessages })} />
        <SwitchRow label="Send me a copy of every chat" note="Sent when the visitor stops writing, closes the chat or leaves. The chat tells visitors about it." checked={form.sendChats} onChange={(sendChats) => change({ sendChats })} />
      </Panel>
      <Panel title="Words">
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name">{(id) => <input id={id} value={form.name} maxLength={BOT_LIMITS.name} onChange={(event) => change({ name: event.target.value })} className={fieldClass} />}</Field>
            <Choice label="Corner" value={form.place} onChange={(place) => change({ place })} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} />
          </div>
          <Field label="Greeting">{(id) => <textarea id={id} rows={3} value={form.greeting} maxLength={BOT_LIMITS.greeting} onChange={(event) => change({ greeting: event.target.value })} className={fieldClass} />}</Field>
          <Prompts prompts={form.prompts} onChange={(prompts) => change({ prompts })} />
        </div>
      </Panel>
      <Panel title="Your own answers" note="Teach it anything: prices, timing, offers. These come before everything else it knows.">
        <div className="grid gap-4">
          {form.answers.map((item) => (
            <div key={item.id} className="grid gap-2 rounded-lg border border-border p-4">
              <div className="flex gap-2">
                <input aria-label="Question" placeholder="How long does a website take?" value={item.question} maxLength={BOT_LIMITS.question} onChange={(event) => changeAnswer(item.id, { question: event.target.value })} className={fieldClass} />
                <Button type="button" variant="outline" size="icon" className="shrink-0" aria-label="Delete this answer" onClick={() => change({ answers: form.answers.filter((other) => other.id !== item.id) })}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <textarea aria-label="Answer" placeholder="Your answer" rows={2} value={item.answer} maxLength={BOT_LIMITS.answer} onChange={(event) => changeAnswer(item.id, { answer: event.target.value })} className={fieldClass} />
            </div>
          ))}
        </div>
        {form.answers.length < BOT_LIMITS.answers && (
          <Button type="button" variant="outline" className="mt-4" onClick={() => change({ answers: [...form.answers, { id: crypto.randomUUID(), question: '', answer: '' }] })}><Plus className="mr-1.5 h-4 w-4" />Add an answer</Button>
        )}
      </Panel>
      <div className="mb-10">{save}</div>
    </AdminPage>
  );
};

export default AdminBot;
