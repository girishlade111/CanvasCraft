"use client";

import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Layers,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { DesignToken, EditorComponent, SiteProject, StyleClassDefinition } from '@/lib/editor-types';
import type { DesignTokenCategory, StyleRecord } from '@/editor/styles/types/style-types';
import { countClassAssignments } from '@/editor/styles/classes/style-class-engine';
import { countTokenReferences } from '@/editor/styles/tokens/token-resolver';
import { STYLE_PRESETS } from '@/editor/styles/presets/style-presets';
import { CssKeywordSelect } from '@/editor/inspector/style/controls/style-controls';

export function StyleClassesSection({
  project,
  block,
  selectedIds,
  activeStyleClassId,
  onSelectEditClass,
  onCreateClass,
  onAssignClass,
  onRenameClass,
  onDuplicateClass,
  onDeleteClass,
}: {
  project: SiteProject;
  block: EditorComponent;
  selectedIds: string[];
  activeStyleClassId: string | null;
  onSelectEditClass: (classId: string | null) => void;
  onCreateClass: (name: string, fromLocal: boolean) => void;
  onAssignClass: (classId: string, assign: boolean) => void;
  onRenameClass: (classId: string, name: string) => void;
  onDuplicateClass: (classId: string) => void;
  onDeleteClass: (classId: string, mode: 'remove' | 'detach') => void;
}) {
  const [newClassName, setNewClassName] = useState('');
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const classes = useMemo(() => project.styleClasses || [], [project.styleClasses]);
  const assignedSet = new Set(block.classNames || []);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? classes.filter((c) => c.name.toLowerCase().includes(q)) : classes;
  }, [classes, search]);

  const targetIds = selectedIds.length > 0 ? selectedIds : [block.id];

  return (
    <div className="space-y-2.5">
      {/* Assigned Class Chips */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink">Assigned Classes</span>
          {activeStyleClassId && (
            <button
              type="button"
              onClick={() => onSelectEditClass(null)}
              className="text-[10px] font-medium text-brand hover:underline"
            >
              Switch to Local
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {(block.classNames || []).length === 0 && (
            <span className="text-[11px] text-subtle">No classes assigned (editing local styles)</span>
          )}
          {(block.classNames || []).map((cid) => {
            const cls = classes.find((c) => c.id === cid);
            if (!cls) return null;
            const isEditing = activeStyleClassId === cid;
            return (
              <span
                key={cid}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] ${
                  isEditing
                    ? 'border-emerald-500 bg-emerald-50 font-medium text-emerald-900'
                    : 'border-line bg-raised text-ink'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectEditClass(isEditing ? null : cid)}
                  title={isEditing ? 'Return to local block styles' : `Edit shared class .${cls.name}`}
                  className="inline-flex items-center gap-1"
                >
                  <span>.{cls.name}</span>
                  <Edit3 className="h-2.5 w-2.5 opacity-60" />
                </button>
                <button
                  type="button"
                  aria-label={`Unassign class ${cls.name}`}
                  onClick={() => {
                    if (isEditing) onSelectEditClass(null);
                    onAssignClass(cid, false);
                  }}
                  className="ml-0.5 text-subtle hover:text-negative"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            );
          })}
        </div>
      </div>

      {/* Create New Class */}
      <div className="flex gap-1">
        <input
          aria-label="New style class name"
          value={newClassName}
          placeholder="New class name (e.g. card-box)"
          onChange={(e) => setNewClassName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newClassName.trim()) {
              onCreateClass(newClassName.trim(), false);
              setNewClassName('');
            }
          }}
          className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
        />
        <button
          type="button"
          disabled={!newClassName.trim()}
          onClick={() => {
            onCreateClass(newClassName.trim(), false);
            setNewClassName('');
          }}
          title="Create blank class and assign"
          className="inline-flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[10px] font-medium text-ink hover:bg-soft disabled:opacity-40"
        >
          <Plus className="h-3 w-3" /> Create
        </button>
        <button
          type="button"
          disabled={!newClassName.trim()}
          onClick={() => {
            onCreateClass(newClassName.trim(), true);
            setNewClassName('');
          }}
          title="Extract current block local styles into a reusable class"
          className="inline-flex h-7 items-center rounded border border-line bg-raised px-2 text-[10px] text-ink hover:bg-soft disabled:opacity-40"
        >
          From Local
        </button>
      </div>

      {/* Project Class Directory */}
      {classes.length > 0 && (
        <div className="space-y-1.5 border-t border-rule pt-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-subtle" />
            <input
              aria-label="Search style classes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search classes..."
              className="h-7 w-full rounded border border-line bg-surface pl-6 pr-2 text-[11px] outline-none focus:border-brand"
            />
          </div>

          <div className="max-h-44 space-y-1 overflow-auto">
            {filtered.map((cls: StyleClassDefinition) => {
              const isAssigned = assignedSet.has(cls.id);
              const isEditing = activeStyleClassId === cls.id;
              const usageCount = countClassAssignments(project, cls.id);

              return (
                <div
                  key={cls.id}
                  className={`rounded border p-1.5 text-[11px] ${
                    isEditing ? 'border-emerald-400 bg-emerald-50/50' : 'border-rule bg-raised/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    {renamingId === cls.id ? (
                      <div className="flex flex-1 items-center gap-1">
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && renameDraft.trim()) {
                              onRenameClass(cls.id, renameDraft.trim());
                              setRenamingId(null);
                            }
                          }}
                          className="h-6 min-w-0 flex-1 rounded border border-brand bg-surface px-1.5 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) onRenameClass(cls.id, renameDraft.trim());
                            setRenamingId(null);
                          }}
                          className="rounded p-0.5 text-brand"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAssignClass(cls.id, !isAssigned)}
                        title={
                          isAssigned
                            ? `Remove .${cls.name} from ${targetIds.length} block(s)`
                            : `Assign .${cls.name} to ${targetIds.length} block(s)`
                        }
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        <span
                          className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                            isAssigned ? 'border-brand bg-brand text-white' : 'border-control bg-surface'
                          }`}
                        >
                          {isAssigned && <Check className="h-2.5 w-2.5" />}
                        </span>
                        <span className="truncate font-medium text-ink">.{cls.name}</span>
                        <span className="shrink-0 text-[10px] text-subtle">({usageCount})</span>
                      </button>
                    )}

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        title={isEditing ? 'Stop editing class' : 'Edit class styles'}
                        onClick={() => onSelectEditClass(isEditing ? null : cls.id)}
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          isEditing ? 'bg-emerald-600 text-white' : 'text-subtle hover:bg-surface hover:text-ink'
                        }`}
                      >
                        {isEditing ? 'Editing' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        title="Rename class"
                        onClick={() => {
                          setRenamingId(cls.id);
                          setRenameDraft(cls.name);
                        }}
                        className="p-0.5 text-subtle hover:text-ink"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Duplicate class"
                        onClick={() => onDuplicateClass(cls.id)}
                        className="p-0.5 text-subtle hover:text-ink"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete class"
                        onClick={() =>
                          usageCount > 0 ? setConfirmDeleteId(cls.id) : onDeleteClass(cls.id, 'remove')
                        }
                        className="p-0.5 text-subtle hover:text-negative"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteId === cls.id && (
                    <div className="mt-1.5 flex items-center justify-between gap-1 rounded border border-amber-200 bg-amber-50 p-1.5 text-[10px] text-amber-950">
                      <span>Used by {usageCount} block(s):</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteClass(cls.id, 'detach');
                            setConfirmDeleteId(null);
                          }}
                          className="rounded border border-amber-300 bg-white px-1.5 py-0.5 font-medium hover:bg-amber-100"
                        >
                          Detach Styles
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteClass(cls.id, 'remove');
                            setConfirmDeleteId(null);
                          }}
                          className="rounded bg-negative px-1.5 py-0.5 text-white"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1 text-subtle"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function StylePresetsSection({
  onApplyPreset,
}: {
  onApplyPreset: (styles: StyleRecord) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {STYLE_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          title={preset.description}
          onClick={() => onApplyPreset(preset.styles)}
          className="flex flex-col items-start gap-1 rounded-md border border-line bg-surface p-2 text-left hover:border-brand hover:bg-soft/40"
        >
          <div className="flex w-full items-center justify-between gap-1">
            <span className="truncate text-[11px] font-medium text-ink">{preset.name}</span>
            <Sparkles className="h-3 w-3 shrink-0 text-brand" />
          </div>
          <span className="text-[9px] text-subtle">{preset.category}</span>
        </button>
      ))}
    </div>
  );
}

import {
  getBreakpointCascadeChain,
  getProjectBreakpoints,
  isBaseBreakpointId,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import {
  getTokenAuthoredValueForBreakpoint,
  RESPONSIVE_TOKEN_CATEGORIES,
} from '@/editor/styles/tokens/token-resolver';

export function DesignTokensSection({
  project,
  activeBreakpointId = 'desktop',
  activeBreakpointLabel = 'Desktop',
  onCreateToken,
  onUpdateToken,
  onUpdateTokenResponsive,
  onDeleteToken,
}: {
  project: SiteProject;
  activeBreakpointId?: string;
  activeBreakpointLabel?: string;
  onCreateToken: (name: string, category: DesignTokenCategory, value: string) => void;
  onUpdateToken: (tokenId: string, patch: { name?: string; value?: string }) => void;
  onUpdateTokenResponsive?: (
    tokenId: string,
    breakpointId: string,
    value: string | undefined
  ) => void;
  onDeleteToken: (tokenId: string, mode: 'detach' | 'clear') => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DesignTokenCategory>('color');
  const [value, setValue] = useState('#1b6c80');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const cascadeChain = getBreakpointCascadeChain(getProjectBreakpoints(project), activeBreakpointId);

  const tokens = project.designTokens || [];

  return (
    <div className="space-y-2.5">
      <div className="space-y-1.5 rounded border border-rule bg-raised/40 p-2">
        <div className="grid grid-cols-2 gap-1.5">
          <input
            aria-label="Token name"
            value={name}
            placeholder="Token name"
            onChange={(e) => setName(e.target.value)}
            className="h-7 rounded border border-line bg-surface px-2 text-[11px]"
          />
          <CssKeywordSelect
            label=""
            value={category}
            options={[
              { value: 'color', label: 'Color' },
              { value: 'spacing', label: 'Spacing' },
              { value: 'fontSize', label: 'Font Size' },
              { value: 'radius', label: 'Radius' },
              { value: 'font', label: 'Font Family' },
              { value: 'shadow', label: 'Shadow' },
            ]}
            onChange={(cat) => {
              const c = cat as DesignTokenCategory;
              setCategory(c);
              if (c === 'color') setValue('#1b6c80');
              else if (c === 'spacing') setValue('24px');
              else if (c === 'fontSize') setValue('18px');
              else if (c === 'radius') setValue('12px');
              else if (c === 'font') setValue('Inter');
              else setValue('0px 8px 24px rgba(0,0,0,0.12)');
            }}
          />
        </div>
        <div className="flex gap-1">
          {category === 'color' && (
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#1b6c80'}
              onChange={(e) => setValue(e.target.value)}
              className="h-7 w-7 cursor-pointer rounded border border-line bg-surface p-0.5"
            />
          )}
          <input
            aria-label="Token value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px]"
          />
          <button
            type="button"
            disabled={!name.trim() || !value.trim()}
            onClick={() => {
              onCreateToken(name.trim(), category, value.trim());
              setName('');
            }}
            className="inline-flex h-7 items-center gap-1 rounded border border-line bg-surface px-2 text-[10px] font-medium text-ink hover:bg-soft disabled:opacity-40"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
      </div>

      {tokens.length === 0 ? (
        <p className="text-[11px] text-subtle">
          No design tokens yet. Create tokens to reuse colors, spacing, and radii across classes and blocks.
        </p>
      ) : (
        <div className="max-h-48 space-y-1.5 overflow-auto">
          {tokens.map((tok: DesignToken) => {
            const refs = countTokenReferences(project, tok.id);
            return (
              <div key={tok.id} className="space-y-1 rounded border border-rule bg-surface p-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <Tag className="h-3 w-3 shrink-0 text-brand" />
                  <input
                    aria-label={`Token ${tok.name} name`}
                    value={tok.name}
                    onChange={(e) => onUpdateToken(tok.id, { name: e.target.value })}
                    className="h-6 min-w-0 flex-1 rounded border border-transparent px-1 font-medium text-ink hover:border-line focus:border-brand focus:outline-none"
                  />
                  <span className="rounded bg-raised px-1 py-0.5 text-[9px] text-subtle">
                    {tok.category} ({refs})
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete token ${tok.name}`}
                    onClick={() => (refs > 0 ? setConfirmDeleteId(tok.id) : onDeleteToken(tok.id, 'detach'))}
                    className="p-0.5 text-subtle hover:text-negative"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {tok.category === 'color' && (
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(tok.value) ? tok.value : '#1b6c80'}
                      onChange={(e) => onUpdateToken(tok.id, { value: e.target.value })}
                      className="h-6 w-6 cursor-pointer rounded border border-line p-0.5"
                    />
                  )}
                  <input
                    aria-label={`Token ${tok.name} value`}
                    value={tok.value}
                    onChange={(e) => onUpdateToken(tok.id, { value: e.target.value })}
                    className="h-6 min-w-0 flex-1 rounded border border-line bg-raised/50 px-1.5 text-[10px]"
                  />
                </div>
                {!isBaseBreakpointId(activeBreakpointId) &&
                  RESPONSIVE_TOKEN_CATEGORIES.has(tok.category) &&
                  onUpdateTokenResponsive && (
                    <div className="flex items-center gap-1.5 pt-1 text-[10px]">
                      <span className="shrink-0 text-brand">
                        {activeBreakpointLabel}
                      </span>
                      <input
                        aria-label={`Token ${tok.name} ${activeBreakpointLabel} override`}
                        value={
                          getTokenAuthoredValueForBreakpoint(
                            tok,
                            activeBreakpointId,
                            cascadeChain
                          ) ?? ''
                        }
                        placeholder={`Inherit (${tok.value})`}
                        onChange={(e) =>
                          onUpdateTokenResponsive(
                            tok.id,
                            activeBreakpointId,
                            e.target.value.trim() ? e.target.value : undefined
                          )
                        }
                        className="h-5 min-w-0 flex-1 rounded border border-brand/40 bg-soft/30 px-1.5 text-[10px]"
                      />
                      {tok.responsiveValues?.[activeBreakpointId] && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTokenResponsive(tok.id, activeBreakpointId, undefined)
                          }
                          className="text-[9px] text-subtle hover:text-ink"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  )}
                {confirmDeleteId === tok.id && (
                  <div className="flex items-center justify-between gap-1 rounded border border-amber-200 bg-amber-50 p-1 text-[10px] text-amber-950">
                    <span>Referenced {refs}x:</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteToken(tok.id, 'detach');
                          setConfirmDeleteId(null);
                        }}
                        className="rounded border border-amber-300 bg-white px-1.5 py-0.5 font-medium"
                      >
                        Detach Values
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteToken(tok.id, 'clear');
                          setConfirmDeleteId(null);
                        }}
                        className="rounded bg-negative px-1.5 py-0.5 text-white"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LayersClassSummaryHint({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-800">
      <Layers className="h-2.5 w-2.5" /> {count}
    </span>
  );
}
