"use client";

import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Globe,
  Grid,
  Layers,
  LayoutTemplate,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import type { AnyBlockDefinition, BlockCategory } from '@/editor/registry/types';
import { SECTION_CATEGORIES, SECTION_TEMPLATES } from '@/editor/sections/section-library';
import type { SectionCategory, SectionTemplate } from '@/editor/sections/section-types';
import {
  clearRecentBlocks,
  loadLibraryPreferences,
  recordRecentBlock,
  toggleFavoriteBlock,
  type LibraryPreferences,
} from '@/editor/library/library-preferences';
import { getComponentUsageSummary, wouldCreateComponentCycle } from '@/editor/components/dependency-graph';
import {
  useActivePage,
  useEditingComponentId,
  useEditorActions,
  useProjectState,
  useSelectedId,
  useSelectedIds,
} from '@/editor/selectors/use-editor-selectors';
import type { BlockType, ComponentDefinition, ReusableSectionTemplate } from '@/lib/editor-types';

type LibraryTab = 'elements' | 'sections' | 'components' | 'favorites' | 'recent';

function SectionWireframeThumb({ layout }: { layout: SectionTemplate['previewHint']['layout'] }) {
  if (layout === 'bar') {
    return (
      <div className="flex h-10 items-center justify-between rounded border border-line/70 bg-surface px-2.5">
        <div className="h-2 w-10 rounded bg-ink/25" />
        <div className="flex gap-1.5">
          <div className="h-1.5 w-6 rounded bg-line" />
          <div className="h-1.5 w-6 rounded bg-line" />
          <div className="h-2.5 w-8 rounded bg-brand/35" />
        </div>
      </div>
    );
  }
  if (layout === 'centered') {
    return (
      <div className="flex h-12 flex-col items-center justify-center gap-1 rounded border border-line/70 bg-surface px-3">
        <div className="h-1.5 w-10 rounded-full bg-brand/30" />
        <div className="h-2 w-24 rounded bg-ink/25" />
        <div className="h-1.5 w-16 rounded bg-line" />
        <div className="mt-0.5 h-2.5 w-12 rounded bg-brand/45" />
      </div>
    );
  }
  if (layout === 'split') {
    return (
      <div className="grid h-12 grid-cols-2 items-center gap-2 rounded border border-line/70 bg-surface p-2">
        <div className="space-y-1">
          <div className="h-2 w-14 rounded bg-ink/25" />
          <div className="h-1.5 w-16 rounded bg-line" />
          <div className="h-2 w-9 rounded bg-brand/40" />
        </div>
        <div className="h-full rounded bg-soft" />
      </div>
    );
  }
  if (layout === 'grid-2' || layout === 'grid-3' || layout === 'grid-4') {
    const cols = layout === 'grid-2' ? 2 : layout === 'grid-3' ? 3 : 4;
    return (
      <div
        className="grid h-12 gap-1.5 rounded border border-line/70 bg-surface p-2"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((_, idx) => (
          <div key={idx} className="flex flex-col justify-between rounded bg-raised p-1">
            <div className="h-1.5 w-3/4 rounded bg-ink/20" />
            <div className="h-1 w-full rounded bg-line" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex h-12 flex-col justify-center gap-1 rounded border border-line/70 bg-surface p-2">
      <div className="h-2 w-20 rounded bg-ink/25" />
      <div className="h-1.5 w-full rounded bg-line" />
      <div className="h-1.5 w-4/5 rounded bg-line" />
    </div>
  );
}

export function ComponentLibrary() {
  const project = useProjectState();
  const activePage = useActivePage();
  const selectedId = useSelectedId();
  const selectedIds = useSelectedIds();
  const editingComponentId = useEditingComponentId();
  const actions = useEditorActions();

  const [tab, setTab] = useState<LibraryTab>('elements');
  const [elementQuery, setElementQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BlockCategory | 'all'>('all');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [prefs, setPrefs] = useState<LibraryPreferences>({ favorites: [], recent: [] });

  const [sectionQuery, setSectionQuery] = useState('');
  const [selectedSectionCat, setSelectedSectionCat] = useState<SectionCategory | 'all' | 'custom'>('all');
  const [savingSectionName, setSavingSectionName] = useState('');
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renamingSectionText, setRenamingSectionText] = useState('');

  const [componentQuery, setComponentQuery] = useState('');
  const [newCompName, setNewCompName] = useState('');
  const [renamingCompId, setRenamingCompId] = useState<string | null>(null);
  const [renamingCompText, setRenamingCompText] = useState('');
  const [deletingCompId, setDeletingCompId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setPrefs(loadLibraryPreferences());
  }, []);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2200);
  };

  const categories = useMemo(() => blockRegistry.listCategories(), []);
  const allVisibleDefs = useMemo(() => blockRegistry.listVisibleInLibrary(), []);

  const filteredElements = useMemo(() => {
    return blockRegistry.search(
      elementQuery,
      selectedCategory === 'all' ? undefined : selectedCategory
    );
  }, [elementQuery, selectedCategory]);

  const groupedElements = useMemo(() => {
    const groups = new Map<BlockCategory, AnyBlockDefinition[]>();
    for (const def of filteredElements) {
      const list = groups.get(def.category) || [];
      list.push(def);
      groups.set(def.category, list);
    }
    return groups;
  }, [filteredElements]);

  const handleInsertBlock = (type: BlockType) => {
    const targetParent = selectedId || undefined;
    const result = actions.addBlock(type, undefined, targetParent);
    if (result.ok) {
      setPrefs((prev) => recordRecentBlock(prev, type));
      showToast(`Added ${blockRegistry.has(type) ? blockRegistry.require(type).displayName : type}`);
    } else if (result.reason) {
      showToast(result.reason);
    }
  };

  const handleDragBlockStart = (e: React.DragEvent, type: BlockType) => {
    e.dataTransfer.setData('text/cc-block-type', type);
    e.dataTransfer.setData('text/plain', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const filteredBuiltInSections = useMemo(() => {
    if (selectedSectionCat === 'custom') return [];
    const q = sectionQuery.trim().toLowerCase();
    return SECTION_TEMPLATES.filter((sec) => {
      if (selectedSectionCat !== 'all' && sec.category !== selectedSectionCat) return false;
      if (!q) return true;
      return (
        sec.name.toLowerCase().includes(q) ||
        sec.description.toLowerCase().includes(q) ||
        sec.category.toLowerCase().includes(q) ||
        sec.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [sectionQuery, selectedSectionCat]);

  const filteredCustomSections = useMemo(() => {
    const list = project.reusableSections || [];
    if (selectedSectionCat !== 'all' && selectedSectionCat !== 'custom') return [];
    const q = sectionQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [project.reusableSections, sectionQuery, selectedSectionCat]);

  const componentDefs = useMemo(() => {
    const list = project.componentDefinitions || [];
    const q = componentQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q)
    );
  }, [project.componentDefinitions, componentQuery]);

  const favoriteDefs = useMemo(() => {
    return prefs.favorites
      .map((t) => blockRegistry.get(t))
      .filter((d): d is AnyBlockDefinition => Boolean(d && !d.hideFromLibrary));
  }, [prefs.favorites]);

  const recentDefs = useMemo(() => {
    return prefs.recent
      .map((t) => blockRegistry.get(t))
      .filter((d): d is AnyBlockDefinition => Boolean(d && !d.hideFromLibrary));
  }, [prefs.recent]);

  const renderElementCard = (def: AnyBlockDefinition) => {
    const isFav = prefs.favorites.includes(def.type);
    return (
      <div
        key={def.type}
        draggable
        onDragStart={(e) => handleDragBlockStart(e, def.type)}
        data-cc-library-element={def.type}
        className="group relative flex items-stretch rounded-md border border-line bg-surface hover:border-brand hover:bg-raised"
      >
        <button
          type="button"
          onClick={() => handleInsertBlock(def.type)}
          title={def.description}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 px-2.5 py-2 text-left"
        >
          <div className="flex w-full items-center gap-1.5">
            {def.capabilities.isContainer ? (
              <Layers className="h-3 w-3 shrink-0 text-brand" />
            ) : (
              <Type className="h-3 w-3 shrink-0 text-subtle" />
            )}
            <span className="truncate text-[12px] font-medium text-ink">{def.displayName}</span>
          </div>
          <span className="truncate text-[10px] text-subtle">
            {def.subcategory || def.category}
          </span>
        </button>
        <button
          type="button"
          aria-label={isFav ? `Remove ${def.displayName} from favorites` : `Add ${def.displayName} to favorites`}
          onClick={(e) => {
            e.stopPropagation();
            setPrefs((prev) => toggleFavoriteBlock(prev, def.type));
          }}
          className={`flex items-center px-1.5 transition-opacity ${
            isFav ? 'text-amber-500 opacity-100' : 'text-subtle opacity-0 hover:text-amber-500 group-hover:opacity-100'
          }`}
        >
          <Star className={`h-3 w-3 ${isFav ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden" data-cc-component-library="true">
      {/* Top Header & Stats */}
      <div className="border-b border-rule px-3 py-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-ink">Library</span>
          <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] text-subtle">
            {allVisibleDefs.length} elements | {SECTION_TEMPLATES.length} sections
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-2 grid grid-cols-5 gap-1 rounded-md border border-line bg-raised p-0.5" role="tablist">
          {(
            [
              ['elements', 'Elements'],
              ['sections', 'Sections'],
              ['components', 'Comps'],
              ['favorites', 'Favs'],
              ['recent', 'Recent'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-cc-library-tab={id}
              onClick={() => setTab(id)}
              className={`rounded px-1 py-1 text-[10px] font-medium transition-colors ${
                tab === id
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-subtle hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="border-b border-brand/30 bg-soft px-3 py-1 text-[11px] font-medium text-brand">
          {feedback}
        </div>
      )}

      {/* TAB 1: ELEMENTS */}
      {tab === 'elements' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-rule px-3 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-subtle" />
              <input
                type="search"
                aria-label="Search elements"
                value={elementQuery}
                onChange={(e) => setElementQuery(e.target.value)}
                placeholder="Search 115+ elements (tabs, pricing, map...)"
                className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-6 text-[11px] outline-none focus:border-brand"
              />
              {elementQuery && (
                <button
                  type="button"
                  aria-label="Clear element search"
                  onClick={() => setElementQuery('')}
                  className="absolute right-2 top-2 text-subtle hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`rounded border px-1.5 py-0.5 text-[10px] ${
                  selectedCategory === 'all'
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-surface text-subtle hover:text-ink'
                }`}
              >
                All ({allVisibleDefs.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded border px-1.5 py-0.5 text-[10px] ${
                    selectedCategory === cat.id
                      ? 'border-brand bg-soft font-medium text-brand'
                      : 'border-line bg-surface text-subtle hover:text-ink'
                  }`}
                >
                  {cat.label} ({cat.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-auto px-3 py-2.5">
            {filteredElements.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line p-4 text-center text-[11px] text-subtle">
                No elements matched &ldquo;{elementQuery}&rdquo;.
              </div>
            ) : elementQuery.trim() || selectedCategory !== 'all' ? (
              <div className="grid grid-cols-2 gap-1.5">
                {filteredElements.map(renderElementCard)}
              </div>
            ) : (
              Array.from(groupedElements.entries()).map(([catId, defs]) => {
                const isCollapsed = Boolean(collapsedCategories[catId]);
                return (
                  <div key={catId} className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }))
                      }
                      className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-subtle hover:text-ink"
                    >
                      <span className="flex items-center gap-1">
                        {isCollapsed ? (
                          <ChevronRight className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                        {catId}
                      </span>
                      <span className="text-[10px] font-normal">{defs.length}</span>
                    </button>
                    {!isCollapsed && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {defs.map(renderElementCard)}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SECTIONS */}
      {tab === 'sections' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-rule px-3 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-subtle" />
              <input
                type="search"
                aria-label="Search sections"
                value={sectionQuery}
                onChange={(e) => setSectionQuery(e.target.value)}
                placeholder="Search 52+ section templates..."
                className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-6 text-[11px] outline-none focus:border-brand"
              />
              {sectionQuery && (
                <button
                  type="button"
                  aria-label="Clear section search"
                  onClick={() => setSectionQuery('')}
                  className="absolute right-2 top-2 text-subtle hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {!editingComponentId && selectedIds.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-md border border-line bg-raised p-1.5">
                <input
                  value={savingSectionName}
                  onChange={(e) => setSavingSectionName(e.target.value)}
                  placeholder="Section name..."
                  className="h-6 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = actions.saveReusableSection(
                      savingSectionName.trim() || `Saved Section (${selectedIds.length})`,
                      'Custom',
                      selectedIds
                    );
                    if (res.ok) {
                      setSavingSectionName('');
                      showToast('Saved reusable section');
                    } else {
                      showToast(res.reason || 'Save failed');
                    }
                  }}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-brand px-2 text-[10px] font-medium text-white hover:opacity-90"
                >
                  <Bookmark className="h-2.5 w-2.5" />
                  Save
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedSectionCat('all')}
                className={`rounded border px-1.5 py-0.5 text-[10px] ${
                  selectedSectionCat === 'all'
                    ? 'border-brand bg-soft font-medium text-brand'
                    : 'border-line bg-surface text-subtle hover:text-ink'
                }`}
              >
                All ({SECTION_TEMPLATES.length + (project.reusableSections?.length || 0)})
              </button>
              {(project.reusableSections?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSectionCat('custom')}
                  className={`rounded border px-1.5 py-0.5 text-[10px] ${
                    selectedSectionCat === 'custom'
                      ? 'border-brand bg-soft font-medium text-brand'
                      : 'border-line bg-surface text-subtle hover:text-ink'
                  }`}
                >
                  Saved ({project.reusableSections?.length || 0})
                </button>
              )}
              {SECTION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedSectionCat(cat)}
                  className={`rounded border px-1.5 py-0.5 text-[10px] ${
                    selectedSectionCat === cat
                      ? 'border-brand bg-soft font-medium text-brand'
                      : 'border-line bg-surface text-subtle hover:text-ink'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-auto px-3 py-2.5">
            {filteredCustomSections.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-brand">
                  Your Saved Sections ({filteredCustomSections.length})
                </div>
                {filteredCustomSections.map((sec: ReusableSectionTemplate) => (
                  <div
                    key={sec.id}
                    data-cc-saved-section={sec.id}
                    className="rounded-lg border border-brand/30 bg-surface p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {renamingSectionId === sec.id ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            value={renamingSectionText}
                            onChange={(e) => setRenamingSectionText(e.target.value)}
                            className="h-6 min-w-0 flex-1 rounded border border-brand bg-surface px-1.5 text-[11px]"
                          />
                          <button
                            type="button"
                            aria-label="Confirm section rename"
                            onClick={() => {
                              if (renamingSectionText.trim()) {
                                actions.renameReusableSection(sec.id, renamingSectionText.trim());
                              }
                              setRenamingSectionId(null);
                            }}
                            className="rounded bg-brand p-1 text-white"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-ink">{sec.name}</div>
                          <div className="text-[10px] text-subtle">
                            {sec.blocks.length} root block(s) | {sec.category}
                          </div>
                        </div>
                      )}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const res = actions.insertSectionBlocks(sec.blocks);
                            showToast(res.ok ? `Inserted "${sec.name}"` : res.reason || 'Insert failed');
                          }}
                          className="rounded bg-brand px-2 py-0.5 text-[10px] font-medium text-white hover:opacity-90"
                        >
                          Insert
                        </button>
                        <button
                          type="button"
                          title="Rename section"
                          onClick={() => {
                            setRenamingSectionId(sec.id);
                            setRenamingSectionText(sec.name);
                          }}
                          className="rounded border border-line p-1 text-subtle hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate section"
                          onClick={() => actions.duplicateReusableSection(sec.id)}
                          className="rounded border border-line p-1 text-subtle hover:text-ink"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete section"
                          onClick={() => actions.deleteReusableSection(sec.id)}
                          className="rounded border border-line p-1 text-subtle hover:text-negative"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {filteredBuiltInSections.length === 0 && filteredCustomSections.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line p-4 text-center text-[11px] text-subtle">
                No sections match your filter.
              </div>
            ) : (
              filteredBuiltInSections.map((tpl) => (
                <div
                  key={tpl.id}
                  data-cc-section-template={tpl.id}
                  className="space-y-1.5 rounded-lg border border-line bg-surface p-2 hover:border-brand"
                >
                  <SectionWireframeThumb layout={tpl.previewHint.layout} />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-medium text-ink">{tpl.name}</span>
                        <span className="rounded bg-raised px-1.5 py-0.5 text-[9px] text-subtle">
                          {tpl.category}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-subtle">
                        {tpl.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = actions.insertSectionBlocks(tpl.buildBlocks());
                        showToast(res.ok ? `Inserted ${tpl.name}` : res.reason || 'Failed to insert');
                      }}
                      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-brand bg-soft px-2 text-[10px] font-medium text-brand hover:bg-brand hover:text-white"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      Insert
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMPONENTS */}
      {tab === 'components' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-rule px-3 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-subtle" />
              <input
                type="search"
                aria-label="Search components"
                value={componentQuery}
                onChange={(e) => setComponentQuery(e.target.value)}
                placeholder="Search project components..."
                className="h-7 w-full rounded-md border border-line bg-surface pl-8 pr-6 text-[11px] outline-none focus:border-brand"
              />
            </div>

            {!editingComponentId && (
              <div className="flex items-center gap-1.5">
                <input
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder={selectedIds.length ? 'New component name...' : 'Select block(s) to create component'}
                  disabled={selectedIds.length === 0}
                  className="h-7 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => {
                    const res = actions.createComponentFromSelection(
                      newCompName.trim() || 'Reusable Component',
                      'Custom',
                      selectedIds
                    );
                    if (res.ok) {
                      setNewCompName('');
                      showToast('Created linked component');
                    } else {
                      showToast(res.reason || 'Failed to create component');
                    }
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-brand px-2.5 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                >
                  <Box className="h-3 w-3" />
                  Create
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-auto px-3 py-2.5">
            {componentDefs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line p-4 text-center text-[11px] text-subtle">
                No reusable components yet. Select an element or container on page &ldquo;{activePage.name}&rdquo; and click Create.
              </div>
            ) : (
              componentDefs.map((def: ComponentDefinition) => {
                const usage = getComponentUsageSummary(project, def.id);
                const wouldCycle =
                  editingComponentId !== null &&
                  wouldCreateComponentCycle(project.componentDefinitions || [], editingComponentId, def.id);
                const isDeleting = deletingCompId === def.id;

                return (
                  <div
                    key={def.id}
                    data-cc-component-def={def.id}
                    className={`space-y-2 rounded-lg border p-2.5 ${
                      editingComponentId === def.id
                        ? 'border-brand bg-soft/60'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      {renamingCompId === def.id ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            value={renamingCompText}
                            onChange={(e) => setRenamingCompText(e.target.value)}
                            className="h-6 min-w-0 flex-1 rounded border border-brand bg-surface px-1.5 text-[11px]"
                          />
                          <button
                            type="button"
                            aria-label="Confirm component rename"
                            onClick={() => {
                              if (renamingCompText.trim()) {
                                actions.renameComponentDefinition(def.id, renamingCompText.trim());
                              }
                              setRenamingCompId(null);
                            }}
                            className="rounded bg-brand p-1 text-white"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Box className="h-3.5 w-3.5 shrink-0 text-brand" />
                            <span className="truncate text-[12px] font-semibold text-ink">{def.name}</span>
                            {usage.globalRoles.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-brand/10 px-1 py-0.5 text-[9px] font-medium text-brand">
                                <Globe className="h-2.5 w-2.5" />
                                {usage.globalRoles[0]}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-subtle">
                            <span>{usage.totalReferences} uses</span>
                            <span>{def.variants.length} variants</span>
                            <span>{def.properties.length} props</span>
                            <span>{def.slots.length} slots</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {isDeleting ? (
                      <div className="space-y-1.5 rounded border border-red-200 bg-red-50 p-2 text-[11px] text-red-900">
                        <div className="font-medium">
                          {usage.totalReferences > 0
                            ? `Referenced ${usage.totalReferences} time(s) (${usage.directPageInstances} on pages, ${usage.globalRoles.length} global).`
                            : 'Delete unused component?'}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => setDeletingCompId(null)}
                            className="rounded border border-line bg-surface px-2 py-0.5 text-[10px] text-ink"
                          >
                            Cancel
                          </button>
                          {usage.totalReferences > 0 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  actions.deleteComponentDefinition(def.id, 'detach');
                                  setDeletingCompId(null);
                                  showToast(`Detached instances & deleted ${def.name}`);
                                }}
                                className="rounded border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-950"
                              >
                                Detach & Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  actions.deleteComponentDefinition(def.id, 'remove');
                                  setDeletingCompId(null);
                                  showToast(`Removed all instances & deleted ${def.name}`);
                                }}
                                className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-medium text-white"
                              >
                                Remove All
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                actions.deleteComponentDefinition(def.id, 'remove');
                                setDeletingCompId(null);
                                showToast(`Deleted ${def.name}`);
                              }}
                              className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-medium text-white"
                            >
                              Confirm Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={wouldCycle}
                          title={wouldCycle ? 'Inserting here would create a circular component reference' : 'Insert linked instance'}
                          onClick={() => {
                            const res = actions.insertComponentInstance(def.id, undefined, selectedId || undefined);
                            showToast(res.ok ? `Inserted ${def.name} instance` : res.reason || 'Insert blocked');
                          }}
                          className="inline-flex h-6 items-center gap-1 rounded bg-brand px-2 text-[10px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          Insert
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.enterComponentEditMode(def.id)}
                          className="inline-flex h-6 items-center gap-1 rounded border border-line bg-raised px-2 text-[10px] font-medium text-ink hover:border-brand"
                        >
                          <Edit3 className="h-2.5 w-2.5" />
                          Edit Main
                        </button>
                        <button
                          type="button"
                          title="Rename component"
                          onClick={() => {
                            setRenamingCompId(def.id);
                            setRenamingCompText(def.name);
                          }}
                          className="rounded border border-line p-1 text-subtle hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate component"
                          onClick={() => actions.duplicateComponentDefinition(def.id)}
                          className="rounded border border-line p-1 text-subtle hover:text-ink"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete component"
                          onClick={() => setDeletingCompId(def.id)}
                          className="rounded border border-line p-1 text-subtle hover:text-negative"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: FAVORITES */}
      {tab === 'favorites' && (
        <div className="flex-1 space-y-2 overflow-auto px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-subtle">
            <span className="flex items-center gap-1 font-medium text-ink">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Pinned Elements ({favoriteDefs.length})
            </span>
          </div>
          {favoriteDefs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line p-4 text-center text-[11px] text-subtle">
              Star any element in the Elements tab to pin it here.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {favoriteDefs.map(renderElementCard)}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: RECENT */}
      {tab === 'recent' && (
        <div className="flex-1 space-y-2 overflow-auto px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-medium text-ink">
              <Clock className="h-3.5 w-3.5 text-subtle" />
              Recently Used ({recentDefs.length})
            </span>
            {recentDefs.length > 0 && (
              <button
                type="button"
                onClick={() => setPrefs((prev) => clearRecentBlocks(prev))}
                className="text-[10px] text-subtle hover:text-ink hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          {recentDefs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line p-4 text-center text-[11px] text-subtle">
              Elements you insert will appear here for quick access.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {recentDefs.map(renderElementCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ComponentLibrary;
