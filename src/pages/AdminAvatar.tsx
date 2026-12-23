import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Play, Plus, Trash2, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AvatarIntro from '@/components/avatar/AvatarIntro';
import EndingPanel from '@/components/admin/site/EndingPanel';
import VoiceRecorder from '@/components/admin/site/VoiceRecorder';
import { AdminPage, Choice, Field, MediaField, Panel, Range, SwitchRow, fieldClass } from '@/components/admin/site/parts';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { englishVoices, hasSpeech, pickVoice, speak } from '@/lib/avatarVoice';
import { DEFAULT_SETTINGS, activeParts, isSpoken, safeMedia } from '@/lib/siteSettings';
import type { AvatarOptions, ScriptPart } from '@/lib/siteSettings';

const newId = () => crypto.randomUUID();

// Returns what is wrong with the form, or null when it can be saved.
const problemWith = (form: AvatarOptions): string | null => {
  if (form.looks.some((look) => !safeMedia(look.image))) return 'Every avatar needs a picture: upload one or paste an https:// link.';
  for (const part of form.script) {
    const name = part.label || 'a script part';
    if (part.audioUrl && !safeMedia(part.audioUrl)) return `The recording for “${name}” must be an https:// link or an upload.`;
    if (part.videoUrl && !safeMedia(part.videoUrl)) return `The clip for “${name}” must be an https:// link or an upload.`;
  }
  for (const [name, url] of [['press film', form.ending.clipUrl], ['button picture', form.ending.buzzerImage], ['watermark picture', form.ending.watermarkImage]]) {
    if (url && !safeMedia(url)) return `The ${name} must be an https:// link or an upload.`;
  }
  if (!activeParts(form).length) return 'Write some words, or add a talking clip. Until then visitors see no intro.';
  return null;
};

const AdminAvatar = () => {
  const { visibility, avatar, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveAvatar = useSettingsSaver('avatar');
  const [form, setForm] = useState<AvatarOptions>(avatar);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const stopVoice = useRef<(() => void) | null>(null);
  const previewBox = useRef<HTMLDivElement>(null);

  // Follow the saved settings until something here has been edited.
  useEffect(() => {
    if (!dirty) setForm(avatar);
  }, [avatar, dirty]);
  useEffect(() => {
    if (!hasSpeech()) return undefined;
    const load = () => setVoices(englishVoices());
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      stopVoice.current?.();
    };
  }, []);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<AvatarOptions>) => {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  };
  const changePart = (id: string, patch: Partial<ScriptPart>) => change({ script: form.script.map((part) => (part.id === id ? { ...part, ...patch } : part)) });
  const movePart = (index: number, by: number) => {
    const script = [...form.script];
    [script[index], script[index + by]] = [script[index + by], script[index]];
    change({ script });
  };
  const listen = (text: string) => {
    stopVoice.current?.();
    if (hasSpeech() && text.trim()) stopVoice.current = speak(text, form.voice, () => undefined);
  };
  const problem = problemWith(form);
  const save = () => saveAvatar.mutate(form, { onSuccess: () => setDirty(false) });
  const play = () => {
    stopVoice.current?.();
    previewBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setPreview((count) => count + 1);
  };
  const activeLook = form.looks.find((look) => look.id === form.activeLookId) ?? form.looks[0];
  const autoVoice = pickVoice('');

  return (
    <AdminPage
      title="Avatar"
      intro="A live intro: the person walks in from the right, talks, presses your logo buzzer, and the page forms out of the smoke."
      action={
        <div className="flex gap-2">
          <Button variant="outline" onClick={play} disabled={!!problem}><Play className="mr-2 h-4 w-4" />Preview</Button>
          <Button onClick={save} disabled={!dirty || !!problem || !ready || saveAvatar.isPending}>{saveAvatar.isPending ? 'Saving…' : 'Save changes'}</Button>
        </div>
      }
    >
      {dirty && <p className="mb-4 text-sm text-amber-300">{problem ?? 'You have changes that are not saved yet.'}</p>}

      <Panel title="Show on the site">
        <SwitchRow label="Avatar intro" checked={visibility.avatarIntro} disabled={!loaded || !ready || saveVisibility.isPending} onChange={(on) => saveVisibility.mutate({ ...visibility, avatarIntro: on })} />
        <SwitchRow label="Show on phones" checked={form.showOnMobile} onChange={(showOnMobile) => change({ showOnMobile })} />
        <SwitchRow label="Subtitles" checked={form.showCaptions} onChange={(showCaptions) => change({ showCaptions })} />
        <SwitchRow label="Mute button" note="The intro starts with sound. If the browser blocks it, the first click, tap or key turns the voice on." checked={form.showMute} onChange={(showMute) => change({ showMute })} />
        <SwitchRow label="Tap to hear me" note="A small label, shown only while the browser holds the sound back. Without it, the first tap or click anywhere still turns the voice on and the talk starts again." checked={form.showSoundHint} onChange={(showSoundHint) => change({ showSoundHint })} />
        <SwitchRow label="Skip intro button" note="One tap goes straight to the home page. Scrolling down or pressing Esc does the same." checked={form.showSkip} onChange={(showSkip) => change({ showSkip })} />
        <SwitchRow label="Resume buttons during the intro" note="When off, View Resume and Download Resume come back as soon as the intro ends." checked={form.showResume} onChange={(showResume) => change({ showResume })} />
      </Panel>

      <div ref={previewBox} data-preview className="relative mb-6 aspect-[16/10] min-h-[26rem] w-full overflow-hidden rounded-xl border border-border bg-background">
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
          {activeLook && <img src={activeLook.image} alt="" className="h-3/5 object-contain" />}
          <Button variant="outline" onClick={play} disabled={!!problem}><Play className="mr-2 h-4 w-4" />Play the intro here</Button>
        </div>
        <AvatarIntro options={form} playRequest={preview} />
      </div>

      <EndingPanel value={form.ending} onChange={(ending) => change({ ending })} />

      <Panel title="Avatars" note="Use a full-body picture with the background removed (PNG or WebP). Choose which one appears.">
        <div className="space-y-4">
          {form.looks.map((look) => (
            <div key={look.id} className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row">
              <div className="flex h-36 w-24 shrink-0 items-center justify-center rounded-lg bg-muted">
                {look.image && <img src={look.image} alt="" className="h-32 object-contain" />}
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <Field label="Name">
                  {(id) => <input id={id} value={look.name} maxLength={60} onChange={(event) => change({ looks: form.looks.map((item) => (item.id === look.id ? { ...item, name: event.target.value } : item)) })} className={fieldClass} />}
                </Field>
                <MediaField label="Picture" kind="image" folder="avatar" value={look.image} onChange={(image) => change({ looks: form.looks.map((item) => (item.id === look.id ? { ...item, image } : item)) })} />
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="radio" name="active-look" checked={form.activeLookId === look.id} onChange={() => change({ activeLookId: look.id })} /> Use this avatar
                  </label>
                  {form.looks.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => {
                      const looks = form.looks.filter((item) => item.id !== look.id);
                      change({ looks, activeLookId: form.activeLookId === look.id ? looks[0].id : form.activeLookId });
                    }}><Trash2 className="mr-1.5 h-4 w-4" />Remove</Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" className="mt-4" onClick={() => change({ looks: [...form.looks, { id: newId(), name: 'New avatar', image: '' }] })}><Plus className="mr-2 h-4 w-4" />Add avatar</Button>
      </Panel>

      <Panel title="Script and clips" note="Parts play one after another. Change the words, or add a part, and the live person speaks them: with your own recording when there is one, else with the browser voice. For lips that match every word, upload a new talking clip.">
        <div className="mb-5">
          <Choice label="Background to remove from the clips" value={form.clipBackground} onChange={(clipBackground) => change({ clipBackground })}
            options={[{ value: 'green', label: 'Green screen' }, { value: 'blue', label: 'Blue screen' }, { value: 'none', label: 'Keep it' }]} />
          <SwitchRow label="Live person for new words" note="Words without a clip are spoken by the moving person. The lips move, but do not match each word exactly." checked={form.liveBody} onChange={(liveBody) => change({ liveBody })} />
          <SwitchRow label="Allow the still picture" note="Only used when the live person above is off or cannot load." checked={form.allowPicture} onChange={(allowPicture) => change({ allowPicture })} />
        </div>
        <div className="space-y-4">
          {form.script.map((part, index) => (
            <div key={part.id} className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-auto font-medium">{index + 1}. {part.label || 'Untitled'}</span>
                <Button type="button" variant="ghost" size="sm" disabled={!part.text.trim() || !hasSpeech()} onClick={() => listen(part.text)} aria-label={`Listen to part ${index + 1}`}><Volume2 className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => movePart(index, -1)} aria-label={`Move part ${index + 1} up`}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" disabled={index === form.script.length - 1} onClick={() => movePart(index, 1)} aria-label={`Move part ${index + 1} down`}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => change({ script: form.script.filter((item) => item.id !== part.id) })} aria-label={`Remove part ${index + 1}`}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <SwitchRow label="Use this part" checked={part.enabled} onChange={(enabled) => changePart(part.id, { enabled })} />
              <Field label="Heading">{(id) => <input id={id} value={part.label} maxLength={60} onChange={(event) => changePart(part.id, { label: event.target.value })} className={fieldClass} />}</Field>
              <Field label="Words">{(id) => <textarea id={id} value={part.text} maxLength={1200} rows={3} onChange={(event) => changePart(part.id, { text: event.target.value })} className={fieldClass} />}</Field>
              {(part.text.trim() || part.audioUrl) && (
                <div className="space-y-1.5">
                  {part.videoUrl && (
                    <Choice label="Voice" value={part.voice} onChange={(voice) => changePart(part.id, { voice })}
                      options={[{ value: 'auto', label: 'Automatic' }, { value: 'clip', label: "The clip's own voice" }, { value: 'spoken', label: 'Speak my words' }]} />
                  )}
                  <p className="text-sm text-muted-foreground" data-voice-now>
                    Now heard: {!isSpoken(part) ? 'the voice in the clip' : part.audioUrl ? 'your recording' : 'the browser voice, reading the words above'}.
                  </p>
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <MediaField label="Your voice recording" note="MP3, M4A or WAV" kind="audio" folder="avatar" value={part.audioUrl} onChange={(audioUrl) => changePart(part.id, { audioUrl })} />
                  <VoiceRecorder onSaved={(audioUrl) => { setDirty(true); setForm((current) => ({ ...current, script: current.script.map((item) => (item.id === part.id ? { ...item, audioUrl } : item)) })); }} />
                </div>
                <MediaField label="Talking clip" note="MP4, or WebM with a clear background" kind="video" folder="avatar" value={part.videoUrl} onChange={(videoUrl) => changePart(part.id, { videoUrl })} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => change({ script: [...form.script, { id: newId(), label: '', text: '', audioUrl: '', videoUrl: '', voice: 'auto', enabled: true }] })}><Plus className="mr-2 h-4 w-4" />Add part</Button>
          <Button type="button" variant="ghost" onClick={() => window.confirm('Replace the script here with the standard one? It is only saved when you press Save changes.') && change({ script: DEFAULT_SETTINGS.avatar.script })}>Use the standard script</Button>
        </div>
      </Panel>

      <Panel title="Browser voice" note="Used for parts without your own recording. Voices come from each visitor's device, so they can differ from what you hear.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Voice">
            {(id) => (
              <select id={id} value={form.voice.name} onChange={(event) => change({ voice: { ...form.voice, name: event.target.value } })} className={fieldClass}>
                <option value="">Best match{autoVoice ? ` (${autoVoice.name} here)` : ''}</option>
                {form.voice.name && !voices.some((voice) => voice.name === form.voice.name) && <option value={form.voice.name}>{form.voice.name} (not on this device)</option>}
                {voices.map((voice) => <option key={voice.voiceURI} value={voice.name}>{voice.name}</option>)}
              </select>
            )}
          </Field>
          <Range label="Volume" value={Math.round(form.voice.volume * 100)} min={0} max={100} step={5} unit="%" onChange={(value) => change({ voice: { ...form.voice, volume: value / 100 } })} />
          <Range label="Speed" value={form.voice.rate} min={0.6} max={1.4} step={0.02} unit="×" onChange={(rate) => change({ voice: { ...form.voice, rate } })} />
          <Range label="Pitch" value={form.voice.pitch} min={0.5} max={1.5} step={0.05} onChange={(pitch) => change({ voice: { ...form.voice, pitch } })} />
        </div>
      </Panel>

      <Panel title="Timing and size">
        <div className="grid gap-5 sm:grid-cols-2">
          <Choice label="Starts" value={form.start} onChange={(start) => change({ start })} options={[{ value: 'auto', label: 'By itself' }, { value: 'button', label: 'Only from the button' }]} />
          <Choice label="Plays by itself" value={form.repeat} onChange={(repeat) => change({ repeat })} options={[{ value: 'once', label: 'Once per visit' }, { value: 'every', label: 'Every time the site opens' }]} />
          <Range label="Wait before coming in" value={form.delaySeconds} min={0} max={15} step={0.2} unit=" s" onChange={(delaySeconds) => change({ delaySeconds })} />
          <Range label="Avatar height" value={form.heightPercent} min={40} max={95} step={1} unit="%" onChange={(heightPercent) => change({ heightPercent })} />
          <Range label="Time to come in" value={form.enterSeconds} min={0.5} max={5} step={0.1} unit=" s" onChange={(enterSeconds) => change({ enterSeconds })} />
          <Range label="Time to leave" value={form.exitSeconds} min={0.5} max={5} step={0.1} unit=" s" onChange={(exitSeconds) => change({ exitSeconds })} />
        </div>
      </Panel>
    </AdminPage>
  );
};

export default AdminAvatar;
