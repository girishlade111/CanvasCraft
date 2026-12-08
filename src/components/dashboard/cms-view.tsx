"use client";

import { useEffect, useState } from 'react';
import { Check, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import type { CmsItem, CommentItem, SiteProject } from '@/lib/editor-types';
import { slugify, uid } from '@/lib/editor-data';
import { storage } from '@/lib/storage/idb';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

export default function CmsView({
  site,
  onUpdateSite,
}: {
  site: SiteProject;
  onUpdateSite: (next: SiteProject) => Promise<void>;
}) {
  const { toast } = useToast();
  const [activeCollectionId, setActiveCollectionId] = useState(site.collections[0]?.id || 'col-blog');
  const [editingItem, setEditingItem] = useState<CmsItem | null>(null);
  const [newColName, setNewColName] = useState('');
  const [comments, setComments] = useState<CommentItem[]>([]);

  useEffect(() => {
    storage.listComments(site.id).then((list) => {
      list.sort((a, b) => b.createdAt - a.createdAt);
      setComments(list);
    });
  }, [site.id]);

  const items = site.cmsItems.filter((i) => i.collectionId === activeCollectionId);

  const addCollection = async () => {
    if (!newColName.trim()) return;
    const col = {
      id: uid('col'),
      name: newColName.trim(),
      slug: slugify(newColName),
      fields: [{ id: uid('cf'), key: 'subtitle', label: 'Subtitle', type: 'text' as const }],
    };
    await onUpdateSite({ ...site, collections: [...site.collections, col] });
    setActiveCollectionId(col.id);
    setNewColName('');
  };

  const createNewPost = () => {
    setEditingItem({
      id: uid('post'),
      collectionId: activeCollectionId,
      slug: `post-${Date.now().toString(36)}`,
      title: 'Untitled Entry',
      excerpt: 'Short summary for feeds and SEO...',
      content: '<p>Write your full article content here.</p>',
      coverImage: 'https://picsum.photos/seed/cms/800/500',
      category: 'General',
      tags: ['news'],
      author: 'Site Owner',
      published: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const savePost = async () => {
    if (!editingItem) return;
    const exists = site.cmsItems.some((i) => i.id === editingItem.id);
    const updated = { ...editingItem, slug: slugify(editingItem.slug || editingItem.title), updatedAt: Date.now() };
    const nextItems = exists
      ? site.cmsItems.map((i) => (i.id === updated.id ? updated : i))
      : [updated, ...site.cmsItems];
    await onUpdateSite({ ...site, cmsItems: nextItems });
    setEditingItem(null);
  };

  const deletePost = async (id: string) => {
    await onUpdateSite({ ...site, cmsItems: site.cmsItems.filter((i) => i.id !== id) });
  };

  const moderateComment = async (comment: CommentItem, status: CommentItem['status']) => {
    const next = { ...comment, status };
    const res = await storage.saveComment(next);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Update failed', description: res.error || 'Could not update comment.' });
      return;
    }
    setComments((prev) => prev.map((c) => (c.id === comment.id ? next : c)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium text-subtle">Collections:</span>
          {site.collections.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => setActiveCollectionId(col.id)}
              className={`h-8 rounded-md border px-3 text-[12px] ${
                activeCollectionId === col.id ? 'border-brand bg-soft font-medium text-brand' : 'border-line text-ink'
              }`}
            >
              {col.name}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="New collection (e.g. Projects)"
            className="h-8 rounded-md border border-line bg-raised px-2.5 text-[12px] outline-none focus:border-brand"
          />
          <Button size="sm" variant="outline" onClick={addCollection} className="h-8 text-[12px]">
            + Collection
          </Button>
          <Button size="sm" onClick={createNewPost} className="h-8 gap-1 bg-brand text-[12px] text-white">
            <Plus className="h-3.5 w-3.5" /> New Entry
          </Button>
        </div>
      </div>

      {editingItem ? (
        <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-medium text-ink">Rich Text CMS Editor</h3>
            <button type="button" onClick={() => setEditingItem(null)} className="text-subtle hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-[12px]">
              <span className="text-subtle">Title</span>
              <input value={editingItem.title} onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })} className="h-9 w-full rounded-md border border-line px-3" />
            </label>
            <label className="space-y-1 text-[12px]">
              <span className="text-subtle">Slug</span>
              <input value={editingItem.slug} onChange={(e) => setEditingItem({ ...editingItem, slug: e.target.value })} className="h-9 w-full rounded-md border border-line px-3" />
            </label>
            <label className="space-y-1 text-[12px]">
              <span className="text-subtle">Category</span>
              <input value={editingItem.category} onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })} className="h-9 w-full rounded-md border border-line px-3" />
            </label>
            <label className="space-y-1 text-[12px]">
              <span className="text-subtle">Tags (comma separated)</span>
              <input value={editingItem.tags.join(', ')} onChange={(e) => setEditingItem({ ...editingItem, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} className="h-9 w-full rounded-md border border-line px-3" />
            </label>
          </div>
          <label className="block space-y-1 text-[12px]">
            <span className="text-subtle">Excerpt</span>
            <input value={editingItem.excerpt} onChange={(e) => setEditingItem({ ...editingItem, excerpt: e.target.value })} className="h-9 w-full rounded-md border border-line px-3" />
          </label>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-2 text-[12px] text-subtle">Rich Content:</span>
              <button type="button" onClick={() => setEditingItem({ ...editingItem, content: `${editingItem.content}<h2>Section Heading</h2>` })} className="rounded border border-line px-2 py-0.5 text-[11px]">+ H2</button>
              <button type="button" onClick={() => setEditingItem({ ...editingItem, content: `${editingItem.content}<p><strong>Bold phrase</strong></p>` })} className="rounded border border-line px-2 py-0.5 text-[11px]">+ Bold</button>
              <button type="button" onClick={() => setEditingItem({ ...editingItem, content: `${editingItem.content}<ul><li>Bullet item</li></ul>` })} className="rounded border border-line px-2 py-0.5 text-[11px]">+ List</button>
              <button type="button" onClick={() => setEditingItem({ ...editingItem, content: `${editingItem.content}<blockquote>Pull quote</blockquote>` })} className="rounded border border-line px-2 py-0.5 text-[11px]">+ Quote</button>
            </div>
            <textarea rows={7} value={editingItem.content} onChange={(e) => setEditingItem({ ...editingItem, content: e.target.value })} className="w-full rounded-md border border-line p-3 font-mono text-[12px]" />
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={editingItem.published} onChange={(e) => setEditingItem({ ...editingItem, published: e.target.checked })} className="h-4 w-4 accent-brand" />
              Published
            </label>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditingItem(null)}>Cancel</Button>
              <Button onClick={savePost} className="bg-brand text-white">Save Entry</Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4">
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-brand">{item.category} | {item.published ? 'Published' : 'Draft'}</span>
                <h3 className="mt-1 truncate text-[14px] font-medium text-ink">{item.title}</h3>
                <p className="mt-1 line-clamp-2 text-[12px] text-subtle">{item.excerpt}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="sm" variant="outline" onClick={() => setEditingItem(item)} className="h-7 px-2 text-[11px]">Edit</Button>
                <button type="button" onClick={() => deletePost(item.id)} className="flex h-7 w-7 items-center justify-center rounded border border-line text-subtle hover:text-negative">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <MessageSquare className="h-4 w-4 text-brand" /> Comments Moderation ({comments.length})
        </h3>
        {comments.length === 0 ? (
          <p className="mt-2 text-[12px] text-subtle">No blog comments yet. Visitors can post comments in Preview or Live Site.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {comments.map((cm) => (
              <div key={cm.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised p-3">
                <div>
                  <div className="text-[12px] font-medium text-ink">{cm.authorName} on &quot;{cm.itemTitle}&quot;</div>
                  <p className="text-[12px] text-subtle">{cm.body}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-surface px-2 py-0.5 text-[10px] uppercase text-subtle">{cm.status}</span>
                  <button type="button" onClick={() => moderateComment(cm, 'approved')} className="rounded border border-line bg-surface p-1 text-positive" title="Approve"><Check className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => moderateComment(cm, 'rejected')} className="rounded border border-line bg-surface p-1 text-negative" title="Reject"><X className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
