import * as Dialog from '@radix-ui/react-dialog';
import { Check, Code, ExternalLink, Github, Star, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Project } from '@/lib/projects';
import ProjectPicture from './ProjectPicture';
import '@/styles/project-details.css';

// "Pvt. Ltd." and the like do not end a sentence.
const sentencesOf = (text: string) => text.replace(/(\S+[.!?])\s+(?=[A-Z])/g, (part, word: string) => (/^(pvt|ltd|dr|mr|mrs|ms|st|no|vs|inc|co|e\.g|i\.e|[a-z])\.$/i.test(word) && !/^ltd\.$/i.test(word) ? part : `${word}\n`)).split('\n').map((line) => line.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);

type Props = {
  project: Project;
  image: string | null;
  liveUrl: string | null;
  liveHost: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The project's own ad buttons, when it has any. */
  ads?: ReactNode;
};

/** Everything about one project: a window on large screens, a sheet from the bottom on phones. */
const ProjectDetails = ({ project, image, liveUrl, liveHost, open, onOpenChange, ads }: Props) => {
  const title = project.title ?? 'Project';
  const [lead, ...points] = sentencesOf(project.Description ?? '');
  const tags = project.Tags ?? [];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="project-veil" />
        <Dialog.Content className="project-sheet" aria-describedby={undefined}>
          <div className="project-sheet-scroll">
            <div className="project-sheet-picture">
              {image ? <ProjectPicture src={image} alt={`${title} screenshot`} large /> : <Code size={56} aria-hidden="true" />}
            </div>
            <div className="project-sheet-body">
              <p className="project-sheet-meta">
                <span data-status={project.status}>{project.status === 'ongoing' ? 'Ongoing' : 'Completed'}</span>
                {project.company || project.category}
                {project.is_favorite && <Star size={14} fill="currentColor" aria-label="Favorite" />}
              </p>
              <Dialog.Title className="project-sheet-title">{title}</Dialog.Title>
              {lead && <p className="project-sheet-lead">{lead}</p>}
              {points.length === 1 && <p className="project-sheet-text">{points[0]}</p>}
              {points.length > 1 && (
                <ul className="project-sheet-points">
                  {points.map((point) => (
                    <li key={point}><Check size={16} aria-hidden="true" /><span>{point}</span></li>
                  ))}
                </ul>
              )}
              {tags.length > 0 && (
                <>
                  <h4 className="project-sheet-label">Built with</h4>
                  <ul className="project-sheet-tags">{tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>
                </>
              )}
              {ads}
            </div>
          </div>
          {(liveUrl || project.github) && (
            <div className="project-sheet-actions">
              {liveUrl && (
                <a href={liveUrl} target="_blank" rel="noopener noreferrer" data-main="true" aria-label={`Open the live site: ${liveHost}`}>
                  Open live site <ExternalLink size={16} aria-hidden="true" />
                </a>
              )}
              {project.github && (
                <a href={project.github} target="_blank" rel="noopener noreferrer"><Github size={17} aria-hidden="true" /> View code</a>
              )}
              {liveHost && <span className="project-sheet-host">{liveHost}</span>}
            </div>
          )}
          <Dialog.Close className="project-sheet-close" aria-label="Close"><X size={20} aria-hidden="true" /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default ProjectDetails;
