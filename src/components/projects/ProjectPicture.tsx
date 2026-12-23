import { useEffect, useMemo, useState } from 'react';
import { Code } from 'lucide-react';
import thumbs from '@/lib/projectThumbs.json';

/**
 * The picture of a project card. Tries the small copy kept on this site first, then a resized copy
 * made by the host (for pictures added later in the admin), then the original. A phone on a weak
 * line gets one more try before the plain icon takes over.
 */
const sourcesFor = (src: string, large: boolean) => {
  const small = (thumbs as Record<string, string>)[src];
  const list: string[] = [];
  const ours = import.meta.env.PROD && /^https:\/\/hhqadycmsxsedlvdfcnn\.supabase\.co\//.test(src);
  if (large && ours) list.push(`/_vercel/image?url=${encodeURIComponent(src)}&w=1200&q=75`);
  else if (small && !large) list.push(`/projects/thumbs/${small}`);
  else if (ours) list.push(`/_vercel/image?url=${encodeURIComponent(src)}&w=640&q=75`);
  list.push(src);
  if (small && large) list.push(`/projects/thumbs/${small}`);
  if (!src.startsWith('data:')) list.push(`${src}${src.includes('?') ? '&' : '?'}retry=1`);
  return list;
};

const ProjectPicture = ({ src, alt, large = false }: { src: string; alt: string; large?: boolean }) => {
  const sources = useMemo(() => sourcesFor(src, large), [src, large]);
  // The card's picture is already here, so the large one never starts from an empty frame.
  const waiting = large ? (thumbs as Record<string, string>)[src] : undefined;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setAttempt(0), [sources]);

  if (attempt >= sources.length) return <Code size={48} className="text-neon-cyan" aria-label={alt} />;
  return (
    <img
      key={sources[attempt]}
      src={sources[attempt]}
      alt={alt}
      // The small copies are light enough to fetch ahead, so a fast scroll never meets an empty card.
      loading={sources[attempt].startsWith('/projects/thumbs/') || large ? 'eager' : 'lazy'}
      decoding="async"
      style={waiting ? { background: `url(/projects/thumbs/${waiting}) center / cover` } : undefined}
      onError={() => setAttempt((count) => count + 1)}
      className={`w-full ${large ? '' : 'h-full object-cover transition-transform duration-700 group-hover:scale-110'}`}
    />
  );
};

export default ProjectPicture;
