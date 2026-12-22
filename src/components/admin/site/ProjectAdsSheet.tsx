import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/use-toast';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { ADS_QUERY_KEY, deleteAd, isAdLive, saveAd } from '@/lib/projectAds';
import type { ProjectAd, ProjectAdRow } from '@/lib/projectAds';
import { normalizeLink } from '@/lib/projects';
import type { Project } from '@/lib/projects';
import { safeMedia } from '@/lib/siteSettings';
import { Choice, Field, MediaField, SetupNeeded, SwitchRow, fieldClass } from './parts';

type AdForm = { title: string; caption: string; media_type: 'image' | 'video'; media_url: string; poster_url: string; link_url: string; link_label: string; active: boolean; order: string; starts: string; ends: string };

// <input type="datetime-local"> works in the admin's own time zone.
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const blank = (order: number): AdForm => ({ title: '', caption: '', media_type: 'video', media_url: '', poster_url: '', link_url: '', link_label: '', active: true, order: String(order), starts: '', ends: '' });
const fill = (ad: ProjectAd): AdForm => ({
  title: ad.title, caption: ad.caption ?? '', media_type: ad.media_type, media_url: ad.media_url, poster_url: ad.poster_url ?? '', link_url: ad.link_url ?? '',
  link_label: ad.link_label ?? '', active: ad.active, order: String(ad.display_order), starts: toLocal(ad.starts_at), ends: toLocal(ad.ends_at),
});

const toRow = (form: AdForm, projectId: string): ProjectAdRow => {
  const title = form.title.trim();
  if (!title) throw new Error('Title is required.');
  const media = safeMedia(form.media_url);
  if (!media) throw new Error(`Upload the ${form.media_type}, or paste an https:// link to it.`);
  const poster = safeMedia(form.poster_url);
  if (form.poster_url.trim() && !poster) throw new Error('The cover picture must be an upload or an https:// link.');
  const order = Number(form.order);
  if (!form.order.trim() || !Number.isInteger(order) || order < 1 || order > 9999) throw new Error('Position must be a whole number, 1 or more.');
  const starts = form.starts ? new Date(form.starts) : null;
  const ends = form.ends ? new Date(form.ends) : null;
  if (starts && ends && ends <= starts) throw new Error('The end must be after the start.');
  return {
    project_id: projectId, title, caption: form.caption.trim() || null, media_type: form.media_type, media_url: media,
    poster_url: form.media_type === 'video' ? poster || null : null, link_url: normalizeLink(form.link_url, 'Button link'), link_label: form.link_label.trim() || null,
    active: form.active, display_order: order, starts_at: starts?.toISOString() ?? null, ends_at: ends?.toISOString() ?? null,
  };
};

const statusOf = (ad: ProjectAd) => {
  if (!ad.active) return 'Off';
  if (isAdLive(ad)) return 'Live';
  return ad.ends_at && Date.parse(ad.ends_at) <= Date.now() ? 'Ended' : 'Scheduled';
};

const ProjectAdsSheet = ({ project, ads, onClose }: { project: Project | null; ads: ProjectAd[]; onClose: () => void }) => {
  const { visibility, ready } = useSiteSettings();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ProjectAd | 'new' | null>(null);
  const [form, setForm] = useState<AdForm>(blank(1));
  const [error, setError] = useState('');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ADS_QUERY_KEY });

  const save = useMutation({
    mutationFn: ({ id, row }: { id: string | null; row: Partial<ProjectAdRow> }) => saveAd(id, row),
    onSuccess: () => { toast({ title: 'Saved', description: 'The ad was updated.' }); setEditing(null); },
    onError: (problem: Error) => { setError(problem.message); if (!editing) toast({ title: 'Not saved', description: problem.message, variant: 'destructive' }); },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: deleteAd,
    onSuccess: () => toast({ title: 'Deleted', description: 'The ad was removed.' }),
    onError: (problem: Error) => toast({ title: 'Not deleted', description: problem.message, variant: 'destructive' }),
    onSettled: refresh,
  });

  const open = (ad: ProjectAd | 'new') => {
    setError('');
    setForm(ad === 'new' ? blank(Math.max(0, ...ads.map((item) => item.display_order)) + 1) : fill(ad));
    setEditing(ad);
  };
  const set = (patch: Partial<AdForm>) => { setForm((current) => ({ ...current, ...patch })); setError(''); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!project || !editing) return;
    try {
      save.mutate({ id: editing === 'new' ? null : editing.id, row: toRow(form, project.id) });
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  return (
    <Sheet open={!!project} onOpenChange={(isOpen) => { if (!isOpen) { setEditing(null); onClose(); } }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>AI ads</SheetTitle>
          <SheetDescription>{project?.title}</SheetDescription>
        </SheetHeader>
        <div className="mt-6">
          {!ready && <SetupNeeded />}
          {!visibility.projectAds && <p className="mb-4 text-sm text-amber-300">AI ads are switched off for the whole site on the “Show or hide” page.</p>}
          {!editing ? (
            <>
              {ads.length === 0 && <p className="mb-4 text-sm text-muted-foreground">No ads for this project yet.</p>}
              <ul className="space-y-3">
                {ads.map((ad) => (
                  <li key={ad.id} className="rounded-lg border border-border p-3">
                    <div className="flex gap-3">
                      {ad.media_type === 'image' || ad.poster_url ? <img src={ad.poster_url || ad.media_url} alt="" className="h-16 w-24 shrink-0 rounded-md bg-black object-contain" /> : <video src={ad.media_url} preload="metadata" muted className="h-16 w-24 shrink-0 rounded-md bg-black object-contain" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{ad.title}</p>
                        <p className="text-xs text-muted-foreground">Position {ad.display_order} · {ad.media_type === 'video' ? 'Video' : 'Picture'} · {statusOf(ad)}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="sm" onClick={() => open(ad)} aria-label={`Edit ${ad.title}`}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="sm" disabled={remove.isPending} onClick={() => window.confirm(`Delete “${ad.title}”? This cannot be undone.`) && remove.mutate(ad.id)} aria-label={`Delete ${ad.title}`}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                    <SwitchRow label="Show this ad" checked={ad.active} disabled={save.isPending} onChange={(active) => save.mutate({ id: ad.id, row: { active } })} />
                  </li>
                ))}
              </ul>
              <Button className="mt-4" disabled={!ready} onClick={() => open('new')}><Plus className="mr-2 h-4 w-4" />Add an ad</Button>
            </>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <Field label="Title">{(id) => <input id={id} value={form.title} maxLength={120} required onChange={(event) => set({ title: event.target.value })} className={fieldClass} />}</Field>
              <Choice label="Type" value={form.media_type} onChange={(media_type) => set({ media_type, media_url: '' })} options={[{ value: 'video', label: 'Video' }, { value: 'image', label: 'Picture' }]} />
              <MediaField label={form.media_type === 'video' ? 'Video' : 'Picture'} note={`Up to 50 MB. ${form.media_type === 'video' ? 'MP4 or WebM file, not a YouTube page.' : ''}`} kind={form.media_type} folder="ads" value={form.media_url} onChange={(media_url) => set({ media_url })} />
              {form.media_type === 'video' && <MediaField label="Cover picture (optional)" kind="image" folder="ads" value={form.poster_url} onChange={(poster_url) => set({ poster_url })} />}
              <Field label="Caption (optional)">{(id) => <textarea id={id} rows={2} maxLength={400} value={form.caption} onChange={(event) => set({ caption: event.target.value })} className={fieldClass} />}</Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Button link (optional)">{(id) => <input id={id} value={form.link_url} onChange={(event) => set({ link_url: event.target.value })} placeholder="https://" className={fieldClass} />}</Field>
                <Field label="Button text">{(id) => <input id={id} value={form.link_label} maxLength={40} onChange={(event) => set({ link_label: event.target.value })} placeholder="Open" className={fieldClass} />}</Field>
                <Field label="Show from (optional)">{(id) => <input id={id} type="datetime-local" value={form.starts} onChange={(event) => set({ starts: event.target.value })} className={fieldClass} />}</Field>
                <Field label="Show until (optional)">{(id) => <input id={id} type="datetime-local" value={form.ends} onChange={(event) => set({ ends: event.target.value })} className={fieldClass} />}</Field>
                <Field label="Position" note="1 shows first.">{(id) => <input id={id} type="number" min={1} step={1} value={form.order} onChange={(event) => set({ order: event.target.value })} className={fieldClass} />}</Field>
              </div>
              <SwitchRow label="Show this ad" checked={form.active} onChange={(active) => set({ active })} />
              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={save.isPending || !ready}>{save.isPending ? 'Saving…' : 'Save ad'}</Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ProjectAdsSheet;
