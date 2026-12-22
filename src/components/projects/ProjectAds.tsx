import { useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Clapperboard } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { ProjectAd } from '@/lib/projectAds';

// "AI ads" button on a project card. The ads open in a viewer, so a card stays small
// and no video is downloaded until someone asks for it.
const ProjectAds = ({ ads, projectTitle }: { ads: ProjectAd[]; projectTitle: string }) => {
  const [index, setIndex] = useState(0);
  if (!ads.length) return null;
  const ad = ads[Math.min(index, ads.length - 1)];
  const step = (by: number) => setIndex((current) => (Math.min(current, ads.length - 1) + by + ads.length) % ads.length);

  return (
    <Dialog onOpenChange={(open) => open && setIndex(0)}>
      <DialogTrigger className="inline-flex items-center gap-1.5 rounded-full border border-neon-cyan/40 px-2.5 py-1 text-xs font-medium text-neon-cyan hover:bg-neon-cyan/10 transition-colors">
        <Clapperboard size={13} aria-hidden="true" />
        AI ads{ads.length > 1 ? ` (${ads.length})` : ''}
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto rounded-xl">
        <DialogTitle className="pr-8 text-lg">{ad.title}</DialogTitle>
        <DialogDescription className={ad.caption ? 'whitespace-pre-line' : 'sr-only'}>{ad.caption || `AI ad for ${projectTitle}`}</DialogDescription>
        <div className="flex justify-center overflow-hidden rounded-lg bg-black">
          {ad.media_type === 'video' ? (
            <video key={ad.id} src={ad.media_url} poster={ad.poster_url ?? undefined} controls autoPlay playsInline className="max-h-[60vh] w-full object-contain" />
          ) : (
            <img key={ad.id} src={ad.media_url} alt={ad.title} className="max-h-[60vh] w-full object-contain" />
          )}
        </div>
        <div className="flex min-h-9 items-center justify-between gap-3">
          {ads.length > 1 ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <button type="button" onClick={() => step(-1)} aria-label="Previous ad" className="rounded-full border border-border p-1.5 hover:text-foreground"><ChevronLeft size={16} /></button>
              {Math.min(index, ads.length - 1) + 1} of {ads.length}
              <button type="button" onClick={() => step(1)} aria-label="Next ad" className="rounded-full border border-border p-1.5 hover:text-foreground"><ChevronRight size={16} /></button>
            </div>
          ) : <span />}
          {ad.link_url && (
            <a href={ad.link_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              {ad.link_label || 'Open'} <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProjectAds;
