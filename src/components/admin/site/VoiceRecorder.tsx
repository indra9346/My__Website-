import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { uploadMedia } from '@/lib/siteSettings';

// The first one this browser can record; phones and computers all play the first.
const KINDS = [
  { mime: 'audio/mp4', extension: 'm4a' },
  { mime: 'audio/webm', extension: 'webm' },
  { mime: 'audio/ogg', extension: 'ogg' },
];
const LONGEST_SECONDS = 180;

/** Records your own voice for a part of the script, straight from the admin page. */
const VoiceRecorder = ({ onSaved }: { onSaved: (url: string) => void }) => {
  const recorder = useRef<MediaRecorder | null>(null);
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const [state, setState] = useState<'ready' | 'recording' | 'saving'>('ready');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const timer = window.setInterval(() => setSeconds((count) => count + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);
  useEffect(() => {
    if (seconds >= LONGEST_SECONDS && recorder.current?.state === 'recording') recorder.current.stop();
  }, [seconds]);
  // Leaving the page throws an unfinished recording away and frees the microphone.
  useEffect(() => () => {
    const current = recorder.current;
    if (!current) return;
    current.onstop = null;
    if (current.state !== 'inactive') current.stop();
    current.stream.getTracks().forEach((track) => track.stop());
  }, []);

  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;

  const start = async () => {
    setError('');
    const kind = KINDS.find((item) => MediaRecorder.isTypeSupported(item.mime));
    if (!kind) {
      setError('This browser cannot record. Upload a recording instead.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setError('The microphone is blocked. Allow it in the browser and try again.');
      return;
    }
    const pieces: Blob[] = [];
    const current = new MediaRecorder(stream, { mimeType: kind.mime, audioBitsPerSecond: 128000 });
    recorder.current = current;
    current.ondataavailable = (event) => event.data.size && pieces.push(event.data);
    current.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setState('saving');
      try {
        saved.current(await uploadMedia(new File(pieces, `recording.${kind.extension}`, { type: kind.mime }), 'audio', 'avatar'));
      } catch (problem) {
        setError((problem as Error).message);
      } finally {
        setState('ready');
      }
    };
    setSeconds(0);
    current.start();
    setState('recording');
  };

  return (
    <div className="mt-2">
      {state === 'recording' ? (
        <Button type="button" size="sm" variant="destructive" onClick={() => recorder.current?.stop()}>
          <Square className="mr-2 h-3.5 w-3.5" />Stop and keep ({Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')})
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={state === 'saving'} onClick={start}>
          {state === 'saving' ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Mic className="mr-2 h-3.5 w-3.5" />}
          {state === 'saving' ? 'Saving' : 'Record my voice now'}
        </Button>
      )}
      {error && <p role="alert" className="mt-1 text-sm text-red-400">{error}</p>}
    </div>
  );
};

export default VoiceRecorder;
