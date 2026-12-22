
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Clapperboard, Pencil, Trash2, Plus, Loader2 } from 'lucide-react';
import {
  COMPANIES,
  COMPANY_CATEGORY,
  DEFAULT_CATEGORY,
  PROJECT_CATEGORIES,
  PROJECTS_QUERY_KEY,
  Project,
  ProjectStatus,
  cleanText,
  buildProjectGroups,
  fetchProjects,
  projectGroupMeta,
  normalizeLink,
  parseTags,
  titleKey,
} from '@/lib/projects';
import ProjectGroupMark from '@/components/projects/ProjectGroupMark';
import ProjectAdsSheet from '@/components/admin/site/ProjectAdsSheet';
import { ADS_QUERY_KEY, fetchAds } from '@/lib/projectAds';
import '@/styles/home.css';

type ProjectForm = {
  title: string;
  Description: string;
  Image: string;
  tags: string;
  github: string;
  Demo: string;
  order: string;
  category: string;
  company: string;
  status: ProjectStatus;
  is_favorite: boolean;
  favorite_order: string;
};

type ProjectRow = Omit<Project, 'id' | 'created_at'>;

const emptyForm = (order: number): ProjectForm => ({
  title: '',
  Description: '',
  Image: '',
  tags: '',
  github: '',
  Demo: '',
  order: String(order),
  category: 'Client Projects',
  company: '',
  status: 'completed',
  is_favorite: false,
  favorite_order: '',
});

const toForm = (project: Project): ProjectForm => ({
  title: project.title || '',
  Description: project.Description || '',
  Image: project.Image || '',
  tags: (project.Tags || []).join(', '),
  github: project.github || '',
  Demo: project.Demo || '',
  order: project.Display_Order == null ? '' : String(project.Display_Order),
  category: project.category || DEFAULT_CATEGORY,
  company: project.company || '',
  status: project.status === 'ongoing' ? 'ongoing' : 'completed',
  is_favorite: !!project.is_favorite,
  favorite_order: project.favorite_order == null ? '' : String(project.favorite_order),
});

const StatusBadge = ({ status }: { status: ProjectStatus }) =>
  status === 'ongoing' ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2 py-0.5 rounded-full">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
      Ongoing
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">Completed</span>
  );

// Turns the form into the row that gets saved, or throws a message the admin can act on.
const toRow = (form: ProjectForm): ProjectRow => {
  const title = cleanText(form.title);
  const description = cleanText(form.Description);
  if (!title) throw new Error('Title is required.');
  if (!description) throw new Error('Description is required.');

  const order = Number(form.order);
  if (form.order.trim() === '' || !Number.isInteger(order) || Math.abs(order) > 1_000_000) {
    throw new Error('Order must be a whole number.');
  }

  const favoriteOrder = Number(form.favorite_order);
  if (form.is_favorite && (form.favorite_order.trim() === '' || !Number.isInteger(favoriteOrder) || favoriteOrder < 1)) {
    throw new Error('Favorite position must be a whole number, 1 or more.');
  }

  const liveUrl = normalizeLink(form.Demo, 'Live URL');
  if (liveUrl) {
    const parsedLiveUrl = new URL(liveUrl);
    if (/google\.[a-z.]+$/i.test(parsedLiveUrl.hostname) && /\/(search|url)$/i.test(parsedLiveUrl.pathname)) {
      throw new Error('Live URL must link directly to the project, not a Google search or redirect.');
    }
  }

  const isCompanyProject = form.category === COMPANY_CATEGORY;
  if (isCompanyProject && !form.company) throw new Error('Choose which company this project was for.');

  return {
    title,
    Description: description,
    Image: normalizeLink(form.Image, 'Image URL', true),
    Tags: parseTags(form.tags),
    github: normalizeLink(form.github, 'GitHub URL'),
    Demo: liveUrl,
    Display_Order: order,
    category: form.category,
    company: isCompanyProject ? form.company : null,
    status: form.status,
    is_favorite: form.is_favorite,
    favorite_order: form.is_favorite ? favoriteOrder : null,
  };
};

// Row security turns a blocked write into "0 rows changed" rather than an error,
// so every write asks for the changed rows back and checks it got one.
const NOT_SAVED = 'Nothing was saved. The project may have been deleted, or your login has expired - log out and log in again.';
const NOT_DELETED = 'Nothing was deleted. The project may already be gone, or your login has expired - log out and log in again.';

const explain = (error: { code?: string; message: string }) =>
  error.code === '42501'
    ? new Error('This account is not allowed to change projects. Log in with your admin account.')
    : error;

const AdminProjects = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectForm>(emptyForm(1));
  // Shown inside the form: a toast would sit on top of the Save button.
  const [formError, setFormError] = useState<string | null>(null);

  const { data: projects, isLoading, isError, error, refetch } = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: fetchProjects,
  });

  const { data: ads = [] } = useQuery({ queryKey: ADS_QUERY_KEY, queryFn: fetchAds, retry: 1 });
  const [adsProject, setAdsProject] = useState<Project | null>(null);
  const adsOf = (id: string) => ads.filter(ad => ad.project_id === id);

  const nextOrder = Math.max(0, ...(projects || []).map(p => p.Display_Order ?? 0)) + 1;
  const nextFavoriteOrder = Math.max(0, ...(projects || []).filter(p => p.is_favorite).map(p => p.favorite_order ?? 0)) + 1;

  const saveMutation = useMutation({
    mutationFn: async ({ id, row }: { id: string | null; row: ProjectRow }) => {
      const { data, error } = id
        ? await supabase.from('projects').update(row).eq('id', id).select('id')
        : await supabase.from('projects').insert([row]).select('id');
      if (error) throw explain(error);
      if (!data?.length) throw new Error(NOT_SAVED);
    },
    onSuccess: (_data, { id }) => {
      toast({ title: "Success", description: id ? "Project updated successfully" : "Project added successfully" });
      setIsSheetOpen(false);
    },
    onError: (error: Error) => {
      setFormError(error.message || "Failed to save project");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('projects').delete().eq('id', id).select('id');
      if (error) throw explain(error);
      if (!data?.length) throw new Error(NOT_DELETED);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Project deleted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to delete project", variant: "destructive" });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY }),
  });

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm(nextOrder));
    setFormError(null);
    setIsSheetOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditingId(project.id);
    setForm(toForm(project));
    setFormError(null);
    setIsSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveMutation.isPending) return;

    let row: ProjectRow;
    try {
      row = toRow(form);
    } catch (error) {
      setFormError((error as Error).message);
      return;
    }

    const duplicate = projects?.find(p => p.id !== editingId && titleKey(p.title) === titleKey(row.title));
    if (duplicate && !confirm(`A project called "${cleanText(duplicate.title || '')}" already exists. Save this one as well?`)) {
      return;
    }

    saveMutation.mutate({ id: editingId, row });
  };

  const handleDelete = (project: Project) => {
    if (confirm(`Delete "${cleanText(project.title || 'this project')}"? This cannot be undone.`)) {
      deleteMutation.mutate(project.id);
    }
  };

  const setField = (field: keyof ProjectForm, value: string | boolean) => {
    setForm(current => ({ ...current, [field]: value }));
    setFormError(null);
  };

  // The same groups, in the same order, as the public site shows them.
  const groups = buildProjectGroups(projects || []);
  const categoryOptions = PROJECT_CATEGORIES.includes(form.category) ? PROJECT_CATEGORIES : [...PROJECT_CATEGORIES, form.category];
  const companyNames = COMPANIES.map(c => c.name);
  const companyOptions = !form.company || companyNames.includes(form.company) ? companyNames : [...companyNames, form.company];
  const tagPreview = parseTags(form.tags);

  const inputClass = "w-full px-4 py-2 bg-gray-900/50 border border-gray-700 rounded-lg focus:outline-none focus:border-neon-cyan text-foreground";

  const renderTable = (rows: Project[]) => (
    <div className="glass rounded-lg overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Description</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead>Live URL</TableHead>
            <TableHead>Favorite</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Order</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((project) => {
            const tags = (project.Tags || []).join(', ');
            const isDeleting = deleteMutation.isPending && deleteMutation.variables === project.id;
            return (
              <TableRow key={project.id}>
                <TableCell className="font-medium">{project.title}</TableCell>
                <TableCell className="max-w-[200px] truncate" title={project.Description || ''}>{project.Description}</TableCell>
                <TableCell className="max-w-[150px] truncate" title={tags}>{tags}</TableCell>
                <TableCell className="max-w-[210px] truncate" title={project.Demo || 'Missing live URL'}>
                  {project.Demo ? (
                    <a href={project.Demo} target="_blank" rel="noopener noreferrer" className="text-neon-cyan underline">
                      {project.Demo.replace(/^https?:\/\//, '')}
                    </a>
                  ) : (
                    <span className="text-red-400 text-xs font-semibold">Missing – add live URL</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {project.is_favorite ? <span className="text-amber-200">★ #{project.favorite_order ?? '—'}</span> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{project.category || DEFAULT_CATEGORY}</TableCell>
                <TableCell className="whitespace-nowrap"><StatusBadge status={project.status} /></TableCell>
                <TableCell>{project.Display_Order ?? '-'}</TableCell>
                <TableCell className="text-right space-x-2 whitespace-nowrap">
                  <Button variant="outline" size="sm" onClick={() => setAdsProject(project)} aria-label={`AI ads for ${project.title || 'project'}`}>
                    <Clapperboard className="w-4 h-4 mr-1.5" /> AI ads{adsOf(project.id).length > 0 ? ` (${adsOf(project.id).length})` : ''}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEdit(project)} aria-label={`Edit ${project.title || 'project'}`}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => handleDelete(project)} disabled={deleteMutation.isPending} aria-label={`Delete ${project.title || 'project'}`}>
                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h2 className="text-2xl font-bold">Manage Projects</h2>
        <Button onClick={openAdd} disabled={isLoading || isError} className="bg-neon-cyan hover:bg-neon-cyan/80 text-black">
          <Plus className="w-4 h-4 mr-2" /> Add Project
        </Button>
      </div>
      <p className="-mt-5 mb-6 text-sm text-muted-foreground">
        Set each project’s direct live URL. Projects without a verified URL are marked in red. Use Favorites and its position field to control the featured section at the top of the public Projects page.
      </p>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-neon-cyan"></div>
        </div>
      ) : isError ? (
        <div className="glass rounded-lg p-8 text-center">
          <p className="text-red-400 mb-4">Could not load projects: {(error as Error)?.message || 'unknown error'}</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : !projects?.length ? (
        <div className="glass rounded-lg p-10 text-center text-muted-foreground">
          No projects yet. Click Add Project to create the first one.
        </div>
      ) : (
        groups.map(group => (
          <div key={group.id} className="mb-8">
            <h3 className="flex flex-wrap items-center gap-3 text-lg font-semibold text-neon-cyan mb-3">
              <ProjectGroupMark id={group.id} />
              {group.title}
              <span className="text-xs font-normal text-muted-foreground">{projectGroupMeta(group)}</span>
            </h3>
            {renderTable(group.id === 'favorites' ? group.projects : [...group.ongoing, ...group.completed])}
          </div>
        ))
      )}

      <ProjectAdsSheet project={adsProject} ads={adsProject ? adsOf(adsProject.id) : []} onClose={() => setAdsProject(null)} />

      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>{editingId ? 'Edit Project' : 'Add New Project'}</SheetTitle></SheetHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-6">
            <div>
              <label htmlFor="project-category" className="block mb-2 text-sm font-medium">Category</label>
              <select id="project-category" value={form.category} onChange={(e) => setField('category', e.target.value)} className={inputClass}>
                {categoryOptions.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            {form.category === COMPANY_CATEGORY && (
              <div>
                <label htmlFor="project-company" className="block mb-2 text-sm font-medium">Company</label>
                <select id="project-company" value={form.company} onChange={(e) => setField('company', e.target.value)} className={inputClass} required>
                  <option value="" disabled>Choose a company</option>
                  {companyOptions.map(name => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-amber-100">
                <input
                  type="checkbox"
                  checked={form.is_favorite}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm(current => ({
                      ...current,
                      is_favorite: checked,
                      favorite_order: checked && !current.favorite_order ? String(nextFavoriteOrder) : current.favorite_order,
                    }));
                    setFormError(null);
                  }}
                />
                Show in Favorites at the top
              </label>
              {form.is_favorite && (
                <div>
                  <label htmlFor="project-favorite-order" className="block mb-2 text-sm font-medium">Favorite position</label>
                  <input id="project-favorite-order" type="number" min={1} step={1} value={form.favorite_order} onChange={(e) => setField('favorite_order', e.target.value)} className={inputClass} required />
                  <p className="mt-1 text-xs text-muted-foreground">1 shows first. Use a unique position to set the Favorites order.</p>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="project-status" className="block mb-2 text-sm font-medium">Status</label>
              <select id="project-status" value={form.status} onChange={(e) => setField('status', e.target.value)} className={inputClass}>
                <option value="completed">Completed</option>
                <option value="ongoing">Ongoing</option>
              </select>
            </div>
            <div>
              <label htmlFor="project-title" className="block mb-2 text-sm font-medium">Title</label>
              <input id="project-title" value={form.title} onChange={(e) => setField('title', e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="project-description" className="block mb-2 text-sm font-medium">Description</label>
              <textarea id="project-description" value={form.Description} onChange={(e) => setField('Description', e.target.value)} rows={4} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="project-tags" className="block mb-2 text-sm font-medium">Tags (comma separated)</label>
              <input id="project-tags" value={form.tags} onChange={(e) => setField('tags', e.target.value)} className={inputClass} placeholder="React, TypeScript" />
              {tagPreview.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2" aria-label="Tags that will be saved">
                  {tagPreview.map(tag => (
                    <span key={tag} className="text-xs font-mono px-2 py-1 rounded-full bg-neon-blue/20 text-neon-blue">{tag}</span>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="project-image" className="block mb-2 text-sm font-medium">Image URL</label>
              <input id="project-image" value={form.Image} onChange={(e) => setField('Image', e.target.value)} className={inputClass} placeholder="https://example.com/image.jpg" />
            </div>
            <div>
              <label htmlFor="project-github" className="block mb-2 text-sm font-medium">GitHub URL</label>
              <input id="project-github" value={form.github} onChange={(e) => setField('github', e.target.value)} className={inputClass} placeholder="https://github.com/username/repo" />
            </div>
            <div>
              <label htmlFor="project-demo" className="block mb-2 text-sm font-medium">Live URL</label>
              <input id="project-demo" inputMode="url" value={form.Demo} onChange={(e) => setField('Demo', e.target.value)} className={inputClass} placeholder="https://example.com" />
              <p className="mt-1 text-xs text-muted-foreground">Use the direct project URL. Leave blank only when no live site exists yet.</p>
            </div>
            <div>
              <label htmlFor="project-order" className="block mb-2 text-sm font-medium">Order</label>
              <input id="project-order" type="number" step={1} value={form.order} onChange={(e) => setField('order', e.target.value)} className={inputClass} required />
              <p className="mt-1 text-xs text-muted-foreground">Lower numbers show first on your site.</p>
            </div>
            {formError && (
              <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-400">{formError}</p>
            )}
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setIsSheetOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-neon-cyan hover:bg-neon-cyan/80 text-black" disabled={saveMutation.isPending}>
                {editingId ? (saveMutation.isPending ? 'Saving...' : 'Save Changes') : (saveMutation.isPending ? 'Adding...' : 'Add Project')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default AdminProjects;
