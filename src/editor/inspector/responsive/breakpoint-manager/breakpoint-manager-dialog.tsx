"use client";

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit2,
  Monitor,
  Plus,
  Smartphone,
  Tablet,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import type { ResponsiveBreakpoint, SiteProject } from '@/lib/editor-types';
import {
  countBreakpointReferences,
  getBreakpointWidthRangeLabel,
  getProjectBreakpoints,
  validateBreakpointInput,
} from '@/editor/responsive/breakpoints/breakpoint-engine';
import { BASE_BREAKPOINT_ID } from '@/editor/responsive/types/responsive-types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export interface BreakpointManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: SiteProject;
  activeBreakpointId: string;
  onSelectBreakpoint: (breakpointId: string) => void;
  onCreateBreakpoint: (input: {
    name: string;
    maxWidth: number;
    previewWidth: number;
    previewHeight?: number;
  }) => { ok: boolean; reason?: string; breakpointId?: string };
  onUpdateBreakpoint: (
    breakpointId: string,
    patch: Partial<Pick<ResponsiveBreakpoint, 'name' | 'maxWidth' | 'previewWidth' | 'previewHeight' | 'enabled'>>
  ) => { ok: boolean; reason?: string };
  onDuplicateBreakpoint: (
    breakpointId: string,
    copyOverrides?: boolean
  ) => { ok: boolean; reason?: string; breakpointId?: string };
  onDeleteBreakpoint: (
    breakpointId: string,
    options: {
      mode: 'remove' | 'transfer';
      targetBreakpointId?: string;
      conflictPolicy?: 'keep-target' | 'overwrite-target';
    }
  ) => { ok: boolean; reason?: string };
}

export function BreakpointManagerDialog({
  open,
  onOpenChange,
  project,
  activeBreakpointId,
  onSelectBreakpoint,
  onCreateBreakpoint,
  onUpdateBreakpoint,
  onDuplicateBreakpoint,
  onDeleteBreakpoint,
}: BreakpointManagerDialogProps) {
  const breakpoints = useMemo(() => getProjectBreakpoints(project), [project]);

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMaxWidth, setNewMaxWidth] = useState('480');
  const [newPreviewWidth, setNewPreviewWidth] = useState('430');
  const [newPreviewHeight, setNewPreviewHeight] = useState('844');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editMaxWidth, setEditMaxWidth] = useState('');
  const [editPreviewWidth, setEditPreviewWidth] = useState('');
  const [editPreviewHeight, setEditPreviewHeight] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteMode, setDeleteMode] = useState<'remove' | 'transfer'>('remove');
  const [transferTarget, setTransferTarget] = useState<string>(BASE_BREAKPOINT_ID);
  const [conflictPolicy, setConflictPolicy] = useState<'keep-target' | 'overwrite-target'>('keep-target');

  const deleteRefs = useMemo(
    () => (deletingId ? countBreakpointReferences(project, deletingId) : null),
    [project, deletingId]
  );

  const startEdit = (bp: ResponsiveBreakpoint) => {
    setEditingId(bp.id);
    setEditName(bp.name);
    setEditMaxWidth(String(bp.maxWidth));
    setEditPreviewWidth(String(bp.previewWidth));
    setEditPreviewHeight(bp.previewHeight ? String(bp.previewHeight) : '');
    setEditError(null);
    setDeletingId(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateBreakpointInput(
      {
        name: newName,
        maxWidth: Number(newMaxWidth),
        previewWidth: Number(newPreviewWidth),
        previewHeight: newPreviewHeight.trim() ? Number(newPreviewHeight) : undefined,
      },
      breakpoints
    );
    if (!check.ok || !check.normalized) {
      setFormError(check.error || 'Invalid breakpoint.');
      return;
    }
    const res = onCreateBreakpoint({
      name: check.normalized.name,
      maxWidth: check.normalized.maxWidth,
      previewWidth: check.normalized.previewWidth,
      previewHeight: check.normalized.previewHeight,
    });
    if (!res.ok) {
      setFormError(res.reason || 'Could not create breakpoint.');
      return;
    }
    setAdding(false);
    setNewName('');
    setFormError(null);
    if (res.breakpointId) {
      onSelectBreakpoint(res.breakpointId);
    }
  };

  const handleSaveEdit = (bpId: string) => {
    const check = validateBreakpointInput(
      {
        id: bpId,
        name: editName,
        maxWidth: Number(editMaxWidth),
        previewWidth: Number(editPreviewWidth),
        previewHeight: editPreviewHeight.trim() ? Number(editPreviewHeight) : undefined,
      },
      breakpoints,
      bpId
    );
    if (!check.ok || !check.normalized) {
      setEditError(check.error || 'Invalid breakpoint values.');
      return;
    }
    const res = onUpdateBreakpoint(bpId, {
      name: check.normalized.name,
      maxWidth: check.normalized.maxWidth,
      previewWidth: check.normalized.previewWidth,
      previewHeight: check.normalized.previewHeight,
    });
    if (!res.ok) {
      setEditError(res.reason || 'Failed to update breakpoint.');
      return;
    }
    setEditingId(null);
    setEditError(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingId) return;
    const res = onDeleteBreakpoint(deletingId, {
      mode: deleteMode,
      targetBreakpointId: deleteMode === 'transfer' ? transferTarget : undefined,
      conflictPolicy,
    });
    if (!res.ok) {
      setEditError(res.reason || 'Failed to delete breakpoint.');
      return;
    }
    setDeletingId(null);
  };

  const transferTargets = [
    { id: BASE_BREAKPOINT_ID, label: 'Desktop (Base)' },
    ...breakpoints
      .filter((b) => b.id !== deletingId)
      .map((b) => ({ id: b.id, label: `${b.name} (<= ${b.maxWidth}px)` })),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Breakpoint Manager</DialogTitle>
          <DialogDescription className="text-[12px]">
            Desktop-first cascade: Desktop Base applies at all widths. Custom max-width breakpoints
            cascade from largest threshold to smallest.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-2 overflow-auto pr-1">
          {/* Canonical Base Breakpoint */}
          <div
            className={`flex items-center justify-between rounded-lg border p-2.5 ${
              activeBreakpointId === BASE_BREAKPOINT_ID
                ? 'border-brand/50 bg-soft/60'
                : 'border-line bg-raised/50'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Monitor className="h-4 w-4 text-brand" />
              <div>
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
                  <span>Desktop Base</span>
                  <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-subtle border border-line">
                    Base Layer
                  </span>
                </div>
                <div className="text-[11px] text-subtle">
                  {getBreakpointWidthRangeLabel(breakpoints, BASE_BREAKPOINT_ID)}
                </div>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant={activeBreakpointId === BASE_BREAKPOINT_ID ? 'default' : 'outline'}
              className="h-7 px-2.5 text-[11px]"
              onClick={() => onSelectBreakpoint(BASE_BREAKPOINT_ID)}
            >
              {activeBreakpointId === BASE_BREAKPOINT_ID ? 'Active' : 'Inspect'}
            </Button>
          </div>

          {/* Custom / Project Breakpoints */}
          {breakpoints.map((bp) => {
            const isEditing = editingId === bp.id;
            const isDeleting = deletingId === bp.id;
            const isActive = activeBreakpointId === bp.id;
            const refs = countBreakpointReferences(project, bp.id);
            const Icon = bp.maxWidth <= 720 ? Smartphone : bp.maxWidth <= 1100 ? Tablet : Monitor;

            return (
              <div
                key={bp.id}
                className={`rounded-lg border p-2.5 ${
                  isActive ? 'border-brand/50 bg-soft/60' : 'border-line bg-surface'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-[11px]">
                        <span className="text-subtle">Name (ID: {bp.id})</span>
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                        />
                      </label>
                      <label className="space-y-1 text-[11px]">
                        <span className="text-subtle">Max Width (px)</span>
                        <input
                          type="number"
                          min={240}
                          max={3840}
                          value={editMaxWidth}
                          onChange={(e) => setEditMaxWidth(e.target.value)}
                          className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                        />
                      </label>
                      <label className="space-y-1 text-[11px]">
                        <span className="text-subtle">Preview Width (px)</span>
                        <input
                          type="number"
                          min={240}
                          max={3840}
                          value={editPreviewWidth}
                          onChange={(e) => setEditPreviewWidth(e.target.value)}
                          className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                        />
                      </label>
                      <label className="space-y-1 text-[11px]">
                        <span className="text-subtle">Preview Height (optional px)</span>
                        <input
                          type="number"
                          min={240}
                          max={2400}
                          value={editPreviewHeight}
                          placeholder="Auto"
                          onChange={(e) => setEditPreviewHeight(e.target.value)}
                          className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                        />
                      </label>
                    </div>
                    {editError && <p className="text-[11px] text-negative">{editError}</p>}
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          setEditingId(null);
                          setEditError(null);
                        }}
                      >
                        <X className="mr-1 h-3 w-3" /> Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => handleSaveEdit(bp.id)}
                      >
                        <Check className="mr-1 h-3 w-3" /> Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-subtle" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-ink">
                          <span className="truncate">{bp.name}</span>
                          <span className="ui-mono num rounded border border-line bg-raised px-1.5 py-0.5 text-[10px] text-ink">
                            max-width: {bp.maxWidth}px
                          </span>
                          {bp.enabled === false && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900">
                              Disabled
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-subtle">
                          Range: {getBreakpointWidthRangeLabel(breakpoints, bp.id)} | Preview: {bp.previewWidth}px
                          {refs.totalReferences > 0 ? ` | ${refs.totalReferences} override(s)` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        title={bp.enabled === false ? 'Enable breakpoint' : 'Disable breakpoint'}
                        onClick={() => onUpdateBreakpoint(bp.id, { enabled: bp.enabled === false })}
                        className="rounded border border-line px-1.5 py-1 text-[10px] text-subtle hover:text-ink"
                      >
                        {bp.enabled === false ? 'Enable' : 'Enabled'}
                      </button>
                      <button
                        type="button"
                        title="Edit breakpoint"
                        aria-label={`Edit ${bp.name}`}
                        onClick={() => startEdit(bp)}
                        className="rounded p-1.5 text-subtle hover:bg-raised hover:text-ink"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Duplicate breakpoint (including overrides)"
                        aria-label={`Duplicate ${bp.name}`}
                        onClick={() => onDuplicateBreakpoint(bp.id, true)}
                        className="rounded p-1.5 text-subtle hover:bg-raised hover:text-ink"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete breakpoint"
                        aria-label={`Delete ${bp.name}`}
                        onClick={() => {
                          setDeletingId(isDeleting ? null : bp.id);
                          setDeleteMode('remove');
                          setTransferTarget(BASE_BREAKPOINT_ID);
                        }}
                        className="rounded p-1.5 text-subtle hover:bg-raised hover:text-negative"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <Button
                        type="button"
                        size="sm"
                        variant={isActive ? 'default' : 'outline'}
                        className="ml-1 h-7 px-2.5 text-[11px]"
                        onClick={() => onSelectBreakpoint(bp.id)}
                      >
                        {isActive ? 'Active' : 'Inspect'}
                      </Button>
                    </div>
                  </div>
                )}

                {isDeleting && deleteRefs && (
                  <div className="mt-2.5 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <div className="font-medium">
                          Delete &ldquo;{bp.name}&rdquo; (max-width: {bp.maxWidth}px)?
                        </div>
                        <div className="mt-0.5 text-[10px]">
                          References: {deleteRefs.blockStyleCount} block override(s), {deleteRefs.classStyleCount} class
                          override(s), {deleteRefs.blockStateCount + deleteRefs.classStateCount} state(s),{' '}
                          {deleteRefs.visibilityCount} visibility rule(s), {deleteRefs.tokenCount} token(s).
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 pl-6">
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`del-mode-${bp.id}`}
                          checked={deleteMode === 'remove'}
                          onChange={() => setDeleteMode('remove')}
                        />
                        <span>Remove breakpoint and all its overrides (undoable)</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`del-mode-${bp.id}`}
                          checked={deleteMode === 'transfer'}
                          onChange={() => setDeleteMode('transfer')}
                        />
                        <span>Transfer overrides to another breakpoint before deleting</span>
                      </label>

                      {deleteMode === 'transfer' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <select
                            aria-label="Transfer target breakpoint"
                            value={transferTarget}
                            onChange={(e) => setTransferTarget(e.target.value)}
                            className="h-7 rounded border border-amber-300 bg-white px-2 text-[11px]"
                          >
                            {transferTargets.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Conflict policy"
                            value={conflictPolicy}
                            onChange={(e) =>
                              setConflictPolicy(e.target.value as 'keep-target' | 'overwrite-target')
                            }
                            className="h-7 rounded border border-amber-300 bg-white px-2 text-[11px]"
                          >
                            <option value="keep-target">Keep target values on conflict</option>
                            <option value="overwrite-target">Overwrite target values</option>
                          </select>
                          <p className="col-span-2 text-[10px] text-amber-900">
                            Note: transferring styles moves declarations to the target breakpoint; effective viewport ranges will reflect the target threshold.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setDeletingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={handleConfirmDelete}
                      >
                        Confirm Delete
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Breakpoint Form */}
        {adding ? (
          <form onSubmit={handleCreate} className="space-y-2 rounded-lg border border-line bg-raised p-3">
            <div className="text-[12px] font-medium text-ink">New Custom Breakpoint</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px]">
                <span className="text-subtle">Name</span>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Small Laptop or Small Mobile"
                  className="h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-subtle">Max Width Threshold (px)</span>
                <input
                  required
                  type="number"
                  min={240}
                  max={3840}
                  value={newMaxWidth}
                  onChange={(e) => setNewMaxWidth(e.target.value)}
                  className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-subtle">Preview Width (px)</span>
                <input
                  required
                  type="number"
                  min={240}
                  max={3840}
                  value={newPreviewWidth}
                  onChange={(e) => setNewPreviewWidth(e.target.value)}
                  className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-subtle">Preview Height (optional px)</span>
                <input
                  type="number"
                  min={240}
                  max={2400}
                  value={newPreviewHeight}
                  placeholder="Auto"
                  onChange={(e) => setNewPreviewHeight(e.target.value)}
                  className="ui-mono num h-7 w-full rounded border border-line bg-surface px-2 text-[12px]"
                />
              </label>
            </div>
            {formError && <p className="text-[11px] text-negative">{formError}</p>}
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() => {
                  setAdding(false);
                  setFormError(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-7 px-3 text-[11px]">
                Create Breakpoint
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between border-t border-rule pt-3">
            <span className="text-[11px] text-subtle">
              {breakpoints.length} custom breakpoint(s) configured
            </span>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1 text-[12px]"
              onClick={() => {
                setAdding(true);
                setFormError(null);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Breakpoint
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
