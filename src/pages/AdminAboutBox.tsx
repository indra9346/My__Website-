import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import AboutBox from '@/components/AboutBox';
import { AdminPage, Choice, Field, MediaField, Panel, Range, SwitchRow, fieldClass } from '@/components/admin/site/parts';
import { useSettingsForm } from '@/components/admin/site/useSettingsForm';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { BOX_KINDS, BOX_TITLES, BOX_TITLE_LIMIT } from '@/lib/aboutBox';
import type { AboutBox as Box, BoxKind, BoxScreen, BoxView } from '@/lib/aboutBox';
import { safeLink } from '@/lib/flagSettings';
import { safeMedia } from '@/lib/siteSettings';

const KIND_NAMES: Record<BoxKind, string> = { flag: 'Flag', robot: 'AI Core box', image: 'Picture', video: 'Video', none: 'Nothing' };
const SCREENS: { value: BoxScreen; label: string }[] = [
  { value: 'small', label: 'Phone and tablet' },
  { value: 'large', label: 'Laptop' },
];
const nameOf = (screen: BoxScreen) => SCREENS.find((item) => item.value === screen)!.label;

const problemWith = (form: Box): string | null => {
  for (const { value, label } of SCREENS) {
    const view = form[value];
    if (view.kind === 'image' && !safeMedia(view.image)) return `${label}: upload a picture or paste an https:// link.`;
    if (view.kind === 'video' && !safeMedia(view.video)) return `${label}: upload a video or paste an https:// link.`;
    if (view.link && !safeLink(view.link)) return `${label}: the link must be https://…, /a-page or #contact.`;
  }
  return null;
};

const AdminAboutBox = () => {
  const { visibility, theme, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveTheme = useSettingsSaver('theme');
  const { form, change, dirty, saved } = useSettingsForm(theme.aboutBox);
  const [screen, setScreen] = useState<BoxScreen>('small');
  const locked = !loaded || !ready || saveVisibility.isPending || saveTheme.isPending;
  const problem = problemWith(form);
  const view = form[screen];
  const other: BoxScreen = screen === 'small' ? 'large' : 'small';
  const set = (patch: Partial<BoxView>) => change({ [screen]: { ...view, ...patch } });
  // The heading follows the choice until it has been written by hand.
  const pick = (kind: BoxKind) => set({ kind, ...(view.title === BOX_TITLES[view.kind] ? { title: BOX_TITLES[kind] } : {}) });

  const [shown, setShown] = useState(view);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(view), 300);
    return () => window.clearTimeout(timer);
  }, [view]);

  const save = <Button onClick={() => saveTheme.mutate({ ...theme, aboutBox: form }, { onSuccess: saved })} disabled={locked || !dirty || !!problem}>{saveTheme.isPending ? 'Saving' : 'Save changes'}</Button>;

  return (
    <AdminPage title="About box" intro="The spot beside your experience list in the About section. Choose what stands there, separately for phones and laptops." action={save}>
      {problem && <p role="alert" className="mb-4 text-sm text-red-400">{problem}</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <Panel title="Show or hide">
            <SwitchRow label="Show this box" note="For all screens. Saved at once." checked={visibility.aiCorePanel} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, aiCorePanel: on })} />
          </Panel>
          <Panel title="What stands there">
            <div className="grid gap-5">
              <Choice label="Screen you are setting" value={screen} options={SCREENS} onChange={(next) => setScreen(next)} />
              <Choice label={`Show on ${nameOf(screen).toLowerCase()}`} value={view.kind} options={BOX_KINDS.map((kind) => ({ value: kind, label: KIND_NAMES[kind] }))} onChange={pick} />
              {view.kind === 'flag' && (
                <Field label="Face of the flag">
                  {(id) => (
                    <select id={id} value={theme.flag.slides.some((slide) => slide.id === view.face) ? view.face : ''} onChange={(event) => set({ face: event.target.value })} className={fieldClass}>
                      <option value="">All faces, one after the other</option>
                      {theme.flag.slides.map((slide) => <option key={slide.id} value={slide.id}>{slide.name || 'Untitled'}{slide.enabled ? '' : ' (off)'}</option>)}
                    </select>
                  )}
                </Field>
              )}
              {view.kind === 'flag' && (
                <p className="text-sm text-muted-foreground">Words, pictures, videos and wind are set on the <Link to="/admin/flag" className="font-medium text-neon-cyan underline">Flag page</Link>.</p>
              )}
              {view.kind === 'image' && <MediaField label="Picture" kind="image" folder="flag" value={view.image} onChange={(image) => set({ image })} />}
              {view.kind === 'video' && <MediaField label="Video" note="Plays without sound and repeats. MP4 or WebM." kind="video" folder="flag" value={view.video} onChange={(video) => set({ video })} />}
              {(view.kind === 'image' || view.kind === 'video') && (
                <Field label="A click on it opens" note="#contact, #projects, a page like /ai-content, or an https:// link. Empty: nothing.">
                  {(id) => <input id={id} value={view.link} onChange={(event) => set({ link: event.target.value })} className={fieldClass} />}
                </Field>
              )}
              {view.kind !== 'none' && (
                <>
                  <Field label="Heading" note="Empty: no heading.">
                    {(id) => <input id={id} value={view.title} maxLength={BOX_TITLE_LIMIT} onChange={(event) => set({ title: event.target.value })} className={fieldClass} />}
                  </Field>
                  <Range label="Size" value={view.size} min={50} max={100} step={5} unit="%" onChange={(size) => set({ size })} />
                </>
              )}
              <div>
                <Button type="button" variant="outline" className="h-auto whitespace-normal" onClick={() => change({ [other]: { ...view } })}>Use the same on {nameOf(other).toLowerCase()}</Button>
              </div>
            </div>
          </Panel>
        </div>
        <aside className="order-first lg:order-none">
          <div className="glass overflow-hidden rounded-lg p-4 lg:sticky lg:top-6">
            <h3 className="mb-3 font-semibold">Preview: {nameOf(screen).toLowerCase()}</h3>
            {shown.kind === 'none' ? <p className="text-sm text-muted-foreground">Nothing stands here. Your experience list uses the space.</p> : <AboutBox key={screen + shown.kind} view={shown} flag={theme.flag} shown />}
          </div>
        </aside>
      </div>
      <div className="mb-10">{save}</div>
    </AdminPage>
  );
};

export default AdminAboutBox;
