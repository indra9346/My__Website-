import { useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, TriangleAlert, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { acceptFor, uploadMedia } from '@/lib/siteSettings';
import type { MediaFolder } from '@/lib/siteSettings';
import { useSiteSettings } from '@/context/SiteSettingsContext';

export const fieldClass =
  'w-full px-3 py-2 bg-gray-900/50 border border-gray-700 rounded-lg text-sm text-foreground focus:outline-none focus:border-neon-cyan';

export const AdminPage = ({ title, intro, action, children }: { title: string; intro: string; action?: ReactNode; children: ReactNode }) => {
  const { ready } = useSiteSettings();
  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/admin" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={15} aria-hidden="true" /> Dashboard
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{intro}</p>
        </div>
        {action}
      </div>
      {!ready && <SetupNeeded />}
      {children}
    </div>
  );
};

export const SetupNeeded = () => (
  <div role="alert" className="mb-6 flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
    <TriangleAlert className="mt-0.5 shrink-0 text-amber-300" size={18} aria-hidden="true" />
    <p>
      <strong>Changes cannot be saved yet.</strong> Run <code className="break-all">supabase/migrations/20261222210000_portfolio_site_controls.sql</code> once in the
      Supabase SQL editor, then reload this page. Until then visitors see the standard settings shown here.
    </p>
  </div>
);

export const Panel = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="glass mb-6 rounded-lg p-5">
    <h3 className="text-lg font-semibold">{title}</h3>
    {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

export const SwitchRow = ({ label, note, checked, disabled, onChange }: { label: string; note?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3.5 last:border-0">
      <div className="min-w-0">
        <label htmlFor={id} className="font-medium">{label}</label>
        {note && <p id={`${id}-note`} className="text-sm text-muted-foreground">{note}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="w-7 text-right text-xs text-muted-foreground" aria-hidden="true">{checked ? 'On' : 'Off'}</span>
        <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-describedby={note ? `${id}-note` : undefined} />
      </div>
    </div>
  );
};

export const Field = ({ label, note, children }: { label: string; note?: string; children: (id: string) => ReactNode }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children(id)}
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
};

export const Choice = <T extends string>({ label, value, options, disabled, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; disabled?: boolean; onChange: (value: T) => void }) => (
  <fieldset disabled={disabled}>
    <legend className="mb-1.5 text-sm font-medium">{label}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
          className={`rounded-full border px-4 py-1.5 text-sm transition-colors disabled:opacity-50 ${option.value === value ? 'border-transparent bg-primary text-primary-foreground' : 'border-gray-700 hover:border-neon-cyan'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  </fieldset>
);

export const Range = ({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (value: number) => void }) => (
  <Field label={`${label}: ${value}${unit}`}>
    {(id) => <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-[hsl(var(--primary))]" />}
  </Field>
);

/** A link field with an upload button beside it. */
export const MediaField = ({ label, note, kind, folder, value, onChange }: { label: string; note?: string; kind: 'image' | 'audio' | 'video'; folder: MediaFolder; value: string; onChange: (url: string) => void }) => {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await uploadMedia(file, kind, folder));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = '';
    }
  };
  return (
    <div>
      <Field label={label} note={note}>
        {(id) => (
          <div className="flex gap-2">
            <input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder="https:// link, or upload" className={`${fieldClass} min-w-0`} />
            <Button type="button" variant="outline" size="sm" className="h-auto shrink-0" disabled={busy} onClick={() => picker.current?.click()} aria-label={`Upload ${label}`}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span className="ml-1.5 hidden sm:inline">{busy ? 'Uploading' : 'Upload'}</span>
            </Button>
          </div>
        )}
      </Field>
      <input ref={picker} type="file" accept={acceptFor(kind)} className="hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => upload(event.target.files?.[0])} />
      {error && <p role="alert" className="mt-1 text-sm text-red-400">{error}</p>}
      {value && kind === 'audio' && <audio src={value} controls preload="none" className="mt-2 h-9 w-full" />}
      {value && kind === 'video' && <video src={value} controls preload="metadata" className="mt-2 max-h-40 rounded-lg" />}
    </div>
  );
};
