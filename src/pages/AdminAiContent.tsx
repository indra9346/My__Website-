import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { AdminPage, Field, MediaField, Panel, SwitchRow, fieldClass } from '@/components/admin/site/parts';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { AI_VIDEOS_QUERY_KEY, deleteAiVideo, fetchAiVideos, orderAiVideos, readShape, saveAiVideo } from '@/lib/aiContent';
import type { AiVideo, AiVideoRow } from '@/lib/aiContent';
import { DEFAULT_SETTINGS, MAX_UPLOAD_MB, VIDEO_NAME_LIMITS, acceptFor, removeMedia, safeMedia, uploadMedia } from '@/lib/siteSettings';
import type { VideoPageNames } from '@/lib/siteSettings';

const titleFrom = (fileName: string) => {
  const name = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s[0-9a-f]{8,}$/i, '').trim();
  return (name.charAt(0).toUpperCase() + name.slice(1)).slice(0, 120) || 'AI video';
};

const VideoCard = ({ video, first, last, busy, onSave, onMove, onRemove }: { video: AiVideo; first: boolean; last: boolean; busy: boolean; onSave: (row: Partial<AiVideoRow>) => void; onMove: (by: number) => void; onRemove: () => void }) => {
  const [title, setTitle] = useState(video.title);
  const [caption, setCaption] = useState(video.caption ?? '');
  const [poster, setPoster] = useState(video.poster_url ?? '');
  const posterOk = !poster.trim() || !!safeMedia(poster);
  const dirty = title.trim() !== video.title || caption.trim() !== (video.caption ?? '') || poster.trim() !== (video.poster_url ?? '');
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-border p-3 sm:flex-row">
      <video src={video.video_url} poster={video.poster_url ?? undefined} muted loop playsInline controls preload="metadata" className="max-h-60 w-full shrink-0 rounded-md bg-black object-contain sm:w-44" />
      <div className="min-w-0 flex-1 space-y-3">
        <Field label="Title">{(id) => <input id={id} value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className={fieldClass} />}</Field>
        <Field label="Words under the video (optional)">{(id) => <textarea id={id} rows={2} maxLength={400} value={caption} onChange={(event) => setCaption(event.target.value)} className={fieldClass} />}</Field>
        <MediaField label="Cover picture (optional)" note="Shown while the video loads." kind="image" folder="content" value={poster} onChange={setPoster} />
        <SwitchRow label="Show this video" checked={video.active} disabled={busy} onChange={(active) => onSave({ active })} />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={busy || !dirty || !title.trim() || !posterOk} onClick={() => onSave({ title: title.trim(), caption: caption.trim() || null, poster_url: safeMedia(poster) || null })}>Save changes</Button>
          <Button size="sm" variant="outline" disabled={busy || first} onClick={() => onMove(-1)} aria-label={`Move ${video.title} up`}><ArrowUp className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" disabled={busy || last} onClick={() => onMove(1)} aria-label={`Move ${video.title} down`}><ArrowDown className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={onRemove} aria-label={`Delete ${video.title}`}><Trash2 className="mr-1.5 h-4 w-4" />Delete</Button>
          {!posterOk && <span role="alert" className="text-sm text-red-400">The cover must be an upload or an https:// link.</span>}
        </div>
      </div>
    </li>
  );
};

const NAME_FIELDS = [
  { key: 'button', label: 'Button name', note: 'Shown in the top bar, the phone menu and on the home page.' },
  { key: 'title', label: 'Page title', note: 'The heading of the page and the name of its browser tab.' },
  { key: 'intro', label: 'Line under the title', note: 'Leave it empty to hide it.' },
] as const;

const PageNames = () => {
  const { theme, loaded, ready } = useSiteSettings();
  const saveTheme = useSettingsSaver('theme');
  const [draft, setDraft] = useState<VideoPageNames | null>(null);
  const names = draft ?? theme.videoPage;
  const clean = { showTitles: theme.videoPage.showTitles, button: names.button.trim(), title: names.title.trim(), intro: names.intro.trim() };
  const blank = !clean.button || !clean.title;
  const dirty = NAME_FIELDS.some(({ key }) => clean[key] !== theme.videoPage[key]);
  return (
    <Panel title="Names">
      <div className="space-y-4">
        {NAME_FIELDS.map(({ key, label, note }) => (
          <Field key={key} label={label} note={note}>
            {(id) => <input id={id} value={names[key]} maxLength={VIDEO_NAME_LIMITS[key]} onChange={(event) => setDraft({ ...names, [key]: event.target.value })} className={fieldClass} />}
          </Field>
        ))}
        {blank && <p role="alert" className="text-sm text-red-400">The button and the page need a name.</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!loaded || !ready || !dirty || blank || saveTheme.isPending} onClick={() => saveTheme.mutate({ ...theme, videoPage: clean }, { onSuccess: () => setDraft(null) })}>
            {saveTheme.isPending ? 'Saving…' : 'Save names'}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(DEFAULT_SETTINGS.theme.videoPage)}>Use the standard names</Button>
        </div>
      </div>
    </Panel>
  );
};

const AdminAiContent = () => {
  const { visibility, theme, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveTheme = useSettingsSaver('theme');
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [link, setLink] = useState('');
  const { data: videos = [], isLoading, error } = useQuery({ queryKey: AI_VIDEOS_QUERY_KEY, queryFn: fetchAiVideos });
  const refresh = () => queryClient.invalidateQueries({ queryKey: AI_VIDEOS_QUERY_KEY });

  const change = useMutation({
    mutationFn: (task: () => Promise<void>) => task(),
    onSuccess: () => toast({ title: 'Saved', description: 'Your videos page is up to date.' }),
    onError: (problem: Error) => toast({ title: 'Not saved', description: problem.message, variant: 'destructive' }),
    onSettled: refresh,
  });
  const nextOrder = Math.max(0, ...videos.map((video) => video.display_order)) + 1;
  const busy = change.isPending || !!progress || !ready;

  const upload = async (files: File[]) => {
    if (!files.length || busy) return;
    const failed: string[] = [];
    let added = 0;
    setProblems([]);
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}: ${file.name}`);
      let url = '';
      try {
        const local = URL.createObjectURL(file);
        const shape = await readShape(local);
        URL.revokeObjectURL(local);
        if (!shape) throw new Error('browsers cannot play this file. Export it as an MP4 (H.264).');
        url = await uploadMedia(file, 'video', 'content');
        await saveAiVideo(null, { title: titleFrom(file.name), caption: null, video_url: url, poster_url: null, aspect_ratio: shape, active: true, display_order: nextOrder + added });
        added += 1;
      } catch (problem) {
        failed.push(`${file.name}: ${(problem as Error).message}`);
        if (url) await removeMedia([url]);
      }
    }
    setProgress('');
    setProblems(failed);
    if (picker.current) picker.current.value = '';
    if (added) toast({ title: added === 1 ? 'Video added' : `${added} videos added`, description: 'Now on your videos page.' });
    refresh();
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    upload([...event.dataTransfer.files]);
  };
  const addLink = () => {
    const url = safeMedia(link);
    if (!url) {
      setProblems(['Paste an https:// link that goes straight to an MP4 or WebM file.']);
      return;
    }
    setProblems([]);
    change.mutate(async () => {
      const shape = await readShape(url);
      if (!shape) throw new Error('No video could be played from that link. It must go straight to an MP4 or WebM file, not a YouTube page.');
      await saveAiVideo(null, { title: 'AI video', caption: null, video_url: url, poster_url: null, aspect_ratio: shape, active: true, display_order: nextOrder });
      setLink('');
    });
  };
  const move = (index: number, by: number) => {
    const list = [...videos];
    const [item] = list.splice(index, 1);
    list.splice(index + by, 0, item);
    change.mutate(() => orderAiVideos(list));
  };

  return (
    <AdminPage
      title="Video Content"
      intro="Videos you add here play by themselves, muted and in a loop, on your videos page."
      action={<Button asChild variant="outline"><Link to="/ai-content" target="_blank">Open the page <ExternalLink className="ml-2 h-4 w-4" /></Link></Button>}
    >
      <Panel title="Show it">
        <SwitchRow
          label="Videos page and button"
          note="Off hides the button and closes the page for visitors."
          checked={visibility.aiContent}
          disabled={!loaded || !ready || saveVisibility.isPending}
          onChange={(aiContent) => saveVisibility.mutate({ ...visibility, aiContent })}
        />
        <SwitchRow
          label="Titles on the videos"
          note="Off shows the videos clean, without their names."
          checked={theme.videoPage.showTitles}
          disabled={!loaded || !ready || saveTheme.isPending}
          onChange={(showTitles) => saveTheme.mutate({ ...theme, videoPage: { ...theme.videoPage, showTitles } })}
        />
      </Panel>
      <PageNames />

      <Panel title="Add videos">
        <div onDragOver={(event) => event.preventDefault()} onDrop={drop} className="rounded-lg border-2 border-dashed border-border p-6 text-center">
          <Button type="button" disabled={busy} onClick={() => picker.current?.click()}>
            {progress ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            {progress ? 'Uploading…' : 'Choose videos'}
          </Button>
          <p className="mt-2 text-sm text-muted-foreground" role="status">{progress || `Or drop them here. MP4 or WebM, up to ${MAX_UPLOAD_MB} MB each. You can pick several at once.`}</p>
          <input ref={picker} type="file" multiple accept={acceptFor('video')} className="hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => upload([...(event.target.files ?? [])])} />
        </div>
        {problems.length > 0 && <ul role="alert" className="mt-3 space-y-1 text-sm text-red-400">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
        <div className="mt-4 flex items-end gap-2">
          <div className="min-w-0 flex-1"><Field label="Or add a video by link">{(id) => <input id={id} value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://…/video.mp4" className={fieldClass} />}</Field></div>
          <Button type="button" variant="outline" disabled={busy || !link.trim()} onClick={addLink}>Add link</Button>
        </div>
      </Panel>
      <Panel title={`Your videos (${videos.length})`}>
        {error && <p role="alert" className="text-sm text-red-400">{(error as Error).message}</p>}
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && !error && videos.length === 0 && <p className="text-sm text-muted-foreground">No videos yet.</p>}
        <ul className="space-y-3">
          {videos.map((video, index) => (
            <VideoCard
              key={video.id}
              video={video}
              first={index === 0}
              last={index === videos.length - 1}
              busy={busy}
              onSave={(row) => change.mutate(() => saveAiVideo(video.id, row))}
              onMove={(by) => move(index, by)}
              onRemove={() => window.confirm(`Delete “${video.title}”? The video file is deleted too. This cannot be undone.`) && change.mutate(() => deleteAiVideo(video))}
            />
          ))}
        </ul>
      </Panel>
    </AdminPage>
  );
};

export default AdminAiContent;
