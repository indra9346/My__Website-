import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ImagePlus, Plus, Trash2, Type, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TowerFlag from '@/components/flag/TowerFlag';
import { AdminPage, Choice, Field, MediaField, Panel, Range, SwitchRow, fieldClass } from '@/components/admin/site/parts';
import { useSettingsForm } from '@/components/admin/site/useSettingsForm';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { DEFAULT_FLAG, FLAG_LIMITS, activeSlides, newSlide, safeLink } from '@/lib/flagSettings';
import type { FlagNumber, FlagOptions, FlagSlide, NumberSource } from '@/lib/flagSettings';
import { safeMedia } from '@/lib/siteSettings';

const SOURCES: { value: NumberSource; label: string }[] = [
  { value: 'projects', label: 'All projects (counted live)' },
  { value: 'live', label: 'Live online (counted live)' },
  { value: 'ongoing', label: 'Ongoing (counted live)' },
  { value: 'clients', label: 'Client projects (counted live)' },
  { value: 'typed', label: 'My own number' },
];

// Returns what is wrong with the form, or null when it can be saved.
const problemWith = (form: FlagOptions): string | null => {
  for (const slide of form.slides) {
    const name = slide.name || 'a face';
    if (slide.background !== 'cloth' && !safeMedia(slide.media)) return `“${name}” needs a ${slide.background === 'video' ? 'video' : 'picture'}: upload one or paste an https:// link.`;
    if (slide.from && slide.until && slide.from > slide.until) return `“${name}” ends before it starts.`;
  }
  if (form.logo && !safeMedia(form.logo)) return 'The logo must be an https:// link or an upload.';
  if (form.link && !safeLink(form.link)) return 'The link of the flag must be https://…, /a-page or #contact.';
  return null;
};

const Colour = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <Field label={label}>
    {(id) => <input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-gray-700 bg-transparent p-1" />}
  </Field>
);

const SlideEditor = ({ slide, onChange }: { slide: FlagSlide; onChange: (patch: Partial<FlagSlide>) => void }) => {
  // Kept as typed, so a new empty line can be started.
  const [lines, setLines] = useState(slide.items.join('\n'));
  const changeNumber = (id: string, patch: Partial<FlagNumber>) => onChange({ numbers: slide.numbers.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  const words = (key: 'title' | 'subtitle' | 'footer', label: string) => (
    <Field label={label}>
      {(id) => <input id={id} value={slide[key]} maxLength={FLAG_LIMITS[key]} onChange={(event) => onChange({ [key]: event.target.value })} className={fieldClass} />}
    </Field>
  );
  return (
    <div className="grid gap-5 border-t border-border pt-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name in this list" note="Visitors do not see it.">
          {(id) => <input id={id} value={slide.name} maxLength={40} onChange={(event) => onChange({ name: event.target.value })} className={fieldClass} />}
        </Field>
        <Choice label="Printed on" value={slide.background} onChange={(background) => onChange({ background, media: '' })}
          options={[{ value: 'cloth', label: 'Plain cloth' }, { value: 'image', label: 'Picture' }, { value: 'video', label: 'Video' }]} />
      </div>
      {slide.background !== 'cloth' && (
        <>
          <MediaField label={slide.background === 'video' ? 'Video' : 'Picture'} kind={slide.background} folder="flag" value={slide.media} onChange={(media) => onChange({ media })}
            note={slide.background === 'video' ? 'Plays without sound and repeats. MP4 or WebM; an upright 4:5 video fills the flag best.' : 'An upright 4:5 picture fills the flag best.'} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Choice label="Fit" value={slide.fit} onChange={(fit) => onChange({ fit })} options={[{ value: 'cover', label: 'Fill the flag' }, { value: 'contain', label: 'Show all of it' }]} />
            <Range label="Darken behind the words" value={slide.shade} min={0} max={90} step={5} unit="%" onChange={(shade) => onChange({ shade })} />
          </div>
        </>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <SwitchRow label="I logo" checked={slide.showLogo} onChange={(showLogo) => onChange({ showLogo })} />
        <Range label="Logo size" value={slide.logoSize} min={12} max={60} step={1} unit="%" onChange={(logoSize) => onChange({ logoSize })} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {words('title', 'Big title')}
        {words('subtitle', 'Line under the title')}
      </div>
      <Field label="List with ticks" note={`One line each, up to ${FLAG_LIMITS.items}. The assistant also uses these as your services.`}>
        {(id) => (
          <textarea id={id} rows={7} value={lines} className={fieldClass}
            onChange={(event) => {
              setLines(event.target.value);
              onChange({ items: event.target.value.split('\n').map((line) => line.trim().slice(0, FLAG_LIMITS.item)).filter(Boolean).slice(0, FLAG_LIMITS.items) });
            }} />
        )}
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Numbers</legend>
        <div className="grid gap-3">
          {slide.numbers.map((item) => (
            <div key={item.id} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_7rem_auto]">
              <input aria-label="Label" value={item.label} maxLength={FLAG_LIMITS.label} placeholder="Label" onChange={(event) => changeNumber(item.id, { label: event.target.value })} className={fieldClass} />
              <select aria-label="Where the number comes from" value={item.source} onChange={(event) => changeNumber(item.id, { source: event.target.value as NumberSource })} className={fieldClass}>
                {SOURCES.map((source) => <option key={source.value} value={source.value}>{source.label}</option>)}
              </select>
              <input aria-label="Number" value={item.source === 'typed' ? item.value : ''} disabled={item.source !== 'typed'} maxLength={FLAG_LIMITS.value} placeholder={item.source === 'typed' ? '50+' : 'live'} onChange={(event) => changeNumber(item.id, { value: event.target.value })} className={`${fieldClass} disabled:opacity-50`} />
              <Button type="button" variant="outline" size="icon" aria-label={`Remove ${item.label || 'number'}`} onClick={() => onChange({ numbers: slide.numbers.filter((other) => other.id !== item.id) })}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
        {slide.numbers.length < FLAG_LIMITS.numbers && (
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onChange({ numbers: [...slide.numbers, { id: crypto.randomUUID(), label: '', source: 'typed', value: '' }] })}><Plus className="mr-1.5 h-4 w-4" />Add a number</Button>
        )}
      </fieldset>
      {words('footer', 'Coloured strip at the bottom')}
      <div className="grid gap-5 sm:grid-cols-3">
        <Range label="Stays for" value={slide.seconds} min={3} max={60} step={1} unit=" s" onChange={(seconds) => onChange({ seconds })} />
        <Field label="First day (optional)">{(id) => <input id={id} type="date" value={slide.from} onChange={(event) => onChange({ from: event.target.value })} className={fieldClass} />}</Field>
        <Field label="Last day (optional)">{(id) => <input id={id} type="date" value={slide.until} onChange={(event) => onChange({ until: event.target.value })} className={fieldClass} />}</Field>
      </div>
    </div>
  );
};

const AdminFlag = () => {
  const { visibility, theme, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveTheme = useSettingsSaver('theme');
  const { form, change, dirty, saved } = useSettingsForm(theme.flag);
  const [open, setOpen] = useState(form.slides[0]?.id ?? '');
  const locked = !loaded || !ready || saveVisibility.isPending || saveTheme.isPending;

  // The preview prints again a moment after the last key, not on every one.
  const [shown, setShown] = useState(form);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(form), 450);
    return () => window.clearTimeout(timer);
  }, [form]);

  const problem = problemWith(form);
  const changeSlide = (id: string, patch: Partial<FlagSlide>) => change({ slides: form.slides.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)) });
  const add = (slide: FlagSlide, at = form.slides.length) => {
    change({ slides: [...form.slides.slice(0, at), slide, ...form.slides.slice(at)] });
    setOpen(slide.id);
  };
  const move = (index: number, by: number) => {
    const slides = [...form.slides];
    [slides[index], slides[index + by]] = [slides[index + by], slides[index]];
    change({ slides });
  };
  const full = form.slides.length >= FLAG_LIMITS.slides;
  const today = activeSlides(form).map((slide) => slide.id);
  const save = <Button onClick={() => saveTheme.mutate({ ...theme, flag: form }, { onSuccess: saved })} disabled={locked || !dirty || !!problem}>{saveTheme.isPending ? 'Saving' : 'Save changes'}</Button>;

  return (
    <AdminPage title="Flag" intro="The flag you hold on the home page. Give it one face or several: they change by themselves while it waves." action={save}>
      {problem && <p role="alert" className="mb-4 text-sm text-red-400">{problem}</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <Panel title="Show or hide">
            <SwitchRow label="Show on the home page" note="Saved at once." checked={visibility.homeFlag} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, homeFlag: on })} />
            <SwitchRow label="You on the tower" note="Off leaves only the pole and the flag." checked={form.showPerson} onChange={(showPerson) => change({ showPerson })} />
            <SwitchRow label="City and sky behind" checked={form.showSky} onChange={(showSky) => change({ showSky })} />
            <SwitchRow label="Show at the top of the home page on phones" note="The flag in the About section is set on the About box page." checked={form.showOnMobile} onChange={(showOnMobile) => change({ showOnMobile })} />
          </Panel>

          <Panel title="Faces of the flag" note="Tap a face to edit it. Use dates to run a promotion for some days only.">
            <ul className="grid gap-3">
              {form.slides.map((slide, index) => (
                <li key={slide.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" aria-expanded={open === slide.id} onClick={() => setOpen(open === slide.id ? '' : slide.id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate font-semibold">{slide.name || 'Untitled'}</span>
                      <span className="text-sm text-muted-foreground">{!slide.enabled ? 'Off' : today.includes(slide.id) ? 'Visible today' : slide.background !== 'cloth' && !slide.media ? 'Needs a file' : 'Not on these dates'}</span>
                    </button>
                    <Button type="button" variant="outline" size="icon" aria-label="Move up" disabled={!index} onClick={() => move(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" variant="outline" size="icon" aria-label="Move down" disabled={index === form.slides.length - 1} onClick={() => move(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" variant="outline" size="icon" aria-label="Copy" disabled={full} onClick={() => add({ ...slide, id: crypto.randomUUID(), name: `${slide.name} copy`.slice(0, 40) }, index + 1)}><Copy className="h-4 w-4" /></Button>
                    <Button type="button" variant="outline" size="icon" aria-label="Delete" onClick={() => change({ slides: form.slides.filter((other) => other.id !== slide.id) })}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <SwitchRow label="Use this face" checked={slide.enabled} onChange={(enabled) => changeSlide(slide.id, { enabled })} />
                  {open === slide.id && <SlideEditor slide={slide} onChange={(patch) => changeSlide(slide.id, patch)} />}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={full} onClick={() => add(newSlide('cloth'))}><Type className="mr-1.5 h-4 w-4" />Add words</Button>
              <Button type="button" variant="outline" disabled={full} onClick={() => add(newSlide('image'))}><ImagePlus className="mr-1.5 h-4 w-4" />Add a picture</Button>
              <Button type="button" variant="outline" disabled={full} onClick={() => add(newSlide('video'))}><Video className="mr-1.5 h-4 w-4" />Add a video</Button>
            </div>
          </Panel>

          <Panel title="Cloth and wind">
            <div className="grid gap-5 sm:grid-cols-3">
              <Colour label="Cloth" value={form.cloth} onChange={(cloth) => change({ cloth })} />
              <Colour label="Words" value={form.ink} onChange={(ink) => change({ ink })} />
              <Colour label="Title, ticks and strip" value={form.accent} onChange={(accent) => change({ accent })} />
              <Range label="Size" value={form.size} min={70} max={115} step={5} unit="%" onChange={(size) => change({ size })} />
              <Range label="Strength of the wind" value={form.wind} min={0} max={100} step={5} onChange={(wind) => change({ wind })} />
              <Range label="Speed" value={form.speed} min={10} max={100} step={5} onChange={(speed) => change({ speed })} />
            </div>
            <div className="mt-5 grid gap-5">
              <MediaField label="Another logo" note="Empty uses your I logo." kind="image" folder="flag" value={form.logo} onChange={(logo) => change({ logo })} />
              <Field label="A click on the flag opens" note="#contact, #projects, a page like /ai-content, or an https:// link. Empty: nothing.">
                {(id) => <input id={id} value={form.link} onChange={(event) => change({ link: event.target.value })} className={fieldClass} />}
              </Field>
              <div><Button type="button" variant="outline" onClick={() => { change(DEFAULT_FLAG); setOpen(DEFAULT_FLAG.slides[0].id); }}>Bring back the original flag</Button></div>
            </div>
          </Panel>
        </div>
        <aside className="order-first lg:order-none">
          <div className="glass overflow-hidden rounded-lg p-4 lg:sticky lg:top-6">
            <h3 className="mb-2 font-semibold">Preview</h3>
            <TowerFlag flag={shown} shown only={open || undefined} className="mx-auto max-w-[340px]" />
          </div>
        </aside>
      </div>
      <div className="mb-10">{save}</div>
    </AdminPage>
  );
};

export default AdminFlag;
