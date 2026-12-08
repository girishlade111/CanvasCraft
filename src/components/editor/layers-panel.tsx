"use client";

import { useMemo, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Layers,
  Lock,
  Trash2,
  Unlock,
  Unlink,
} from 'lucide-react';
import { blockRegistry } from '@/editor/registry';
import {
  useActiveBlocks,
  useActivePage,
  useEditingComponentId,
  useEditorActions,
  useEditorDevice,
  useProjectState,
  useSelectedId,
  useSelectedIds,
} from '@/editor/selectors/use-editor-selectors';
import type { ComponentDefinition, EditorComponent } from '@/lib/editor-types';
import { isBlockLocked, isBlockOrAncestorLocked } from '@/editor/canvas/selection/selection-engine';
import { setActiveDragSession } from '@/editor/canvas/drag-drop/drag-session';
import { getActiveGlobalAssignmentsForPage } from '@/editor/components/component-resolver';

const labelFor = (type: string) =>
  blockRegistry.has(type) ? blockRegistry.require(type).displayName : type;

export default function LayersPanel() {
  const project = useProjectState();
  const activePage = useActivePage();
  const activeBlocks = useActiveBlocks();
  const selectedId = useSelectedId();
  const selectedIds = useSelectedIds();
  const device = useEditorDevice();
  const editingComponentId = useEditingComponentId();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const actions = useEditorActions();
  const {
    selectBlock,
    toggleSelectBlock,
    moveBlock,
    duplicateBlock,
    duplicateBlocks,
    removeBlock,
    removeBlocks,
    setBlocksLocked,
    updateBlock,
  } = actions;

  const defById = useMemo(() => {
    const map = new Map<string, ComponentDefinition>();
    for (const def of project.componentDefinitions || []) {
      map.set(def.id, def);
    }
    return map;
  }, [project.componentDefinitions]);

  const editingDef = editingComponentId ? defById.get(editingComponentId) ?? null : null;

  const activeGlobals = useMemo(() => {
    if (editingComponentId) return null;
    return getActiveGlobalAssignmentsForPage(project, activePage.id);
  }, [editingComponentId, project, activePage.id]);

  const handleContainerDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    const container = scrollContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const edge = 36;
    if (event.clientY - rect.top < edge) {
      container.scrollTop = Math.max(0, container.scrollTop - 10);
    } else if (rect.bottom - event.clientY < edge) {
      container.scrollTop += 10;
    }
  };

  const renderGlobalRow = (roleLabel: string, componentId: string, keyId: string) => {
    const def = defById.get(componentId);
    if (!def) return null;
    return (
      <div
        key={keyId}
        className="flex h-8 items-center justify-between gap-1.5 rounded-md border border-dashed border-brand/30 bg-soft/40 px-2 text-[11px]"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Globe className="h-3 w-3 shrink-0 text-brand" />
          <span className="rounded bg-brand/10 px-1 py-0.5 text-[9px] font-semibold uppercase text-brand">
            Global {roleLabel}
          </span>
          <span className="truncate font-medium text-ink">{def.name}</span>
        </div>
        <button
          type="button"
          onClick={() => actions.enterComponentEditMode(def.id)}
          className="shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink hover:border-brand"
        >
          Edit
        </button>
      </div>
    );
  };

  const renderList = (blocks: EditorComponent[], depth = 0, parentId?: string) =>
    blocks.map((block, index) => {
      const selected = selectedIds.includes(block.id) || selectedId === block.id;
      const selfLocked = isBlockLocked(block);
      const effectiveLocked = isBlockOrAncestorLocked(activeBlocks, block.id);
      const isHidden =
        (device === 'mobile' && block.hiddenOnMobile) ||
        (device === 'tablet' && block.hiddenOnTablet) ||
        (device === 'desktop' && block.hiddenOnDesktop);

      const instanceDef =
        block.type === 'ComponentInstance' && block.componentInstance?.definitionId
          ? defById.get(block.componentInstance.definitionId)
          : undefined;
      const activeVariant =
        instanceDef && block.componentInstance?.selectedVariantId
          ? instanceDef.variants.find((v) => v.id === block.componentInstance?.selectedVariantId)
          : instanceDef?.variants.find((v) => v.id === instanceDef.defaultVariantId);

      const displayLabel = instanceDef
        ? instanceDef.name
        : block.type === 'Slot'
          ? `Slot: ${String(block.props?.label || block.props?.slotId || 'Slot')}`
          : labelFor(block.type);

      const toggleVisibility = () => {
        if (effectiveLocked) return;
        if (device === 'mobile') updateBlock(block.id, { hiddenOnMobile: !block.hiddenOnMobile });
        else if (device === 'tablet') updateBlock(block.id, { hiddenOnTablet: !block.hiddenOnTablet });
        else updateBlock(block.id, { hiddenOnDesktop: !block.hiddenOnDesktop });
      };

      return (
        <div key={block.id}>
          <div
            draggable={!effectiveLocked}
            onDragStart={(event) => {
              if (effectiveLocked) {
                event.preventDefault();
                return;
              }
              event.stopPropagation();
              event.dataTransfer.setData('application/x-canvascraft-id', block.id);
              event.dataTransfer.effectAllowed = 'move';
              setActiveDragSession({
                source: { kind: 'existing', blockId: block.id },
                label: displayLabel,
                startedAt: Date.now(),
              });
            }}
            onDragEnd={() => setActiveDragSession(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setActiveDragSession(null);
              const id = event.dataTransfer.getData('application/x-canvascraft-id');
              if (id && id !== block.id) moveBlock(id, index, parentId);
            }}
            onClick={(event) => {
              if (event.shiftKey) {
                toggleSelectBlock(block.id, 'range');
              } else if (event.ctrlKey || event.metaKey) {
                toggleSelectBlock(block.id, 'toggle');
              } else {
                selectBlock(block.id);
              }
            }}
            style={{ paddingLeft: 8 + depth * 12 }}
            className={`flex h-9 items-center gap-1 rounded-md pr-1.5 ${
              selected ? 'bg-soft' : 'hover:bg-raised'
            } ${effectiveLocked ? 'opacity-80' : ''}`}
          >
            {instanceDef && <Box className="h-3 w-3 shrink-0 text-brand" />}
            {block.type === 'Slot' && <Layers className="h-3 w-3 shrink-0 text-purple-600" />}
            <span className="min-w-0 flex-1 truncate text-[12px] text-ink">
              {displayLabel}
            </span>
            {activeVariant && (
              <span className="max-w-[58px] truncate rounded bg-raised px-1 py-0.5 text-[9px] text-subtle">
                {activeVariant.name}
              </span>
            )}
            {instanceDef && (
              <>
                <button
                  type="button"
                  title="Edit main component"
                  aria-label={`Edit main ${instanceDef.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    actions.enterComponentEditMode(instanceDef.id);
                  }}
                  className="p-1 text-brand hover:opacity-80"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Detach instance"
                  aria-label={`Detach ${instanceDef.name}`}
                  disabled={effectiveLocked}
                  onClick={(event) => {
                    event.stopPropagation();
                    actions.detachComponentInstance(block.id);
                  }}
                  className="p-1 text-subtle hover:text-ink disabled:opacity-30"
                >
                  <Unlink className="h-3 w-3" />
                </button>
              </>
            )}
            <button
              type="button"
              aria-label={selfLocked ? `Unlock ${displayLabel}` : `Lock ${displayLabel}`}
              title={selfLocked ? 'Unlock element' : effectiveLocked ? 'Locked by parent container' : 'Lock element'}
              onClick={(event) => {
                event.stopPropagation();
                setBlocksLocked([block.id], !selfLocked);
              }}
              className={`p-1 ${selfLocked ? 'text-amber-600 hover:text-amber-700' : 'text-subtle hover:text-ink'}`}
            >
              {selfLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 opacity-60" />}
            </button>
            <button
              type="button"
              aria-label={`Toggle visibility on ${device}`}
              title={`Toggle on ${device}`}
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                toggleVisibility();
              }}
              className={`p-1 disabled:opacity-30 ${isHidden ? 'text-brand' : 'text-subtle hover:text-ink'}`}
            >
              {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              aria-label={`Move ${displayLabel} up`}
              disabled={index === 0 || effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                moveBlock(block.id, index - 1, parentId);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Move ${displayLabel} down`}
              disabled={index === blocks.length - 1 || effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                moveBlock(block.id, index + 1, parentId);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Duplicate ${displayLabel}`}
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                duplicateBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-ink disabled:opacity-30"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${displayLabel}`}
              disabled={effectiveLocked}
              onClick={(event) => {
                event.stopPropagation();
                removeBlock(block.id);
              }}
              className="p-1 text-subtle hover:text-negative disabled:opacity-30"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>

          {/* Slot Content Regions inside a ComponentInstance */}
          {instanceDef && instanceDef.slots.length > 0 && (
            <div className="space-y-0.5 border-l border-brand/25 ml-3 pl-1.5">
              {instanceDef.slots.map((slotDef) => {
                const slotBlocks = block.componentInstance?.slotContent?.[slotDef.id] || [];
                return (
                  <div key={slotDef.id} className="space-y-0.5 py-0.5">
                    <div
                      style={{ paddingLeft: 8 + depth * 12 }}
                      className="flex items-center justify-between text-[10px] font-medium text-purple-700"
                    >
                      <span>Slot: {slotDef.name}</span>
                      <span className="text-subtle">{slotBlocks.length} items</span>
                    </div>
                    {slotBlocks.map((slotChild) => {
                      const slotSel = selectedIds.includes(slotChild.id) || selectedId === slotChild.id;
                      return (
                        <div
                          key={slotChild.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            selectBlock(slotChild.id);
                          }}
                          style={{ paddingLeft: 16 + depth * 12 }}
                          className={`flex h-7 items-center justify-between rounded px-2 text-[11px] ${
                            slotSel ? 'bg-soft font-medium text-brand' : 'text-ink hover:bg-raised'
                          }`}
                        >
                          <span className="truncate">{labelFor(slotChild.type)}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${labelFor(slotChild.type)} from slot`}
                            onClick={(e) => {
                              e.stopPropagation();
                              actions.removeSlotBlock(block.id, slotDef.id, slotChild.id);
                            }}
                            className="p-0.5 text-subtle hover:text-negative"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {block.children && block.children.length > 0 && renderList(block.children, depth + 1, block.id)}
        </div>
      );
    });

  return (
    <div ref={scrollContainerRef} onDragOver={handleContainerDragOver} className="flex-1 overflow-auto p-2">
      {editingDef && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-brand/30 bg-soft px-2.5 py-1.5 text-[11px]">
          <div className="min-w-0">
            <div className="font-semibold text-brand">Editing Component</div>
            <div className="truncate text-ink">{editingDef.name}</div>
          </div>
          <button
            type="button"
            onClick={() => actions.exitComponentEditMode()}
            className="shrink-0 rounded border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-ink hover:border-brand"
          >
            Back to Page
          </button>
        </div>
      )}

      {selectedIds.length > 1 && (
        <div className="mb-2 flex items-center justify-between gap-1 rounded-md border border-line bg-soft px-2 py-1.5 text-[11px]">
          <span className="font-medium text-brand">{selectedIds.length} selected</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBlocksLocked(selectedIds, true)}
              title="Lock selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Lock
            </button>
            <button
              type="button"
              onClick={() => setBlocksLocked(selectedIds, false)}
              title="Unlock selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Unlock
            </button>
            <button
              type="button"
              onClick={() => duplicateBlocks(selectedIds)}
              title="Duplicate selected"
              className="rounded px-1.5 py-0.5 text-ink hover:bg-surface"
            >
              Dup
            </button>
            <button
              type="button"
              onClick={() => removeBlocks(selectedIds)}
              title="Delete selected"
              className="rounded px-1.5 py-0.5 text-negative hover:bg-surface"
            >
              Del
            </button>
          </div>
        </div>
      )}

      {!editingComponentId && activeGlobals && (activeGlobals.announcements.length > 0 || activeGlobals.headers.length > 0) && (
        <div className="mb-1.5 space-y-1">
          {activeGlobals.announcements.map((a) => renderGlobalRow('Announcement', a.componentId, a.id))}
          {activeGlobals.headers.map((a) => renderGlobalRow('Header', a.componentId, a.id))}
        </div>
      )}

      {activeBlocks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center">
          <p className="text-[12px] text-subtle">
            {editingDef ? 'This component has no blocks yet.' : 'This page has no blocks yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-0.5">{renderList(activeBlocks)}</div>
      )}

      {!editingComponentId && activeGlobals && (activeGlobals.sections.length > 0 || activeGlobals.footers.length > 0) && (
        <div className="mt-1.5 space-y-1">
          {activeGlobals.sections.map((a) => renderGlobalRow('Section', a.componentId, a.id))}
          {activeGlobals.footers.map((a) => renderGlobalRow('Footer', a.componentId, a.id))}
        </div>
      )}

      <p className="px-2 pt-3 text-[11px] text-subtle">
        Click to select, Shift/Ctrl+click for multi-select. Drag rows to reorder. Eye toggles {device} visibility.
      </p>
    </div>
  );
}
