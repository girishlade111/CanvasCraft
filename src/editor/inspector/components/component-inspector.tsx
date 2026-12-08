"use client";

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Box,
  Check,
  Edit3,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Unlink,
} from 'lucide-react';
import type {
  BlockType,
  ComponentDefinition,
  ComponentPropertyType,
  EditorComponent,
  SiteProject,
} from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import { reconcileInstanceOverrides } from '@/editor/components/component-resolver';
import type { EditorActions } from '@/editor/selectors/use-editor-selectors';

function flattenDefinitionNodes(
  blocks: EditorComponent[],
  depth = 0
): Array<{ node: EditorComponent; depth: number; label: string }> {
  const out: Array<{ node: EditorComponent; depth: number; label: string }> = [];
  for (const b of blocks) {
    const typeName = blockRegistry.has(b.type)
      ? blockRegistry.require(b.type).displayName
      : b.type;
    const textHint =
      typeof b.props?.text === 'string' && b.props.text.trim()
        ? b.props.text.trim().slice(0, 22)
        : typeof b.props?.label === 'string' && b.props.label.trim()
          ? b.props.label.trim().slice(0, 22)
          : '';
    out.push({
      node: b,
      depth,
      label: textHint ? `${typeName}: "${textHint}"` : typeName,
    });
    if (b.children?.length && depth < 12) {
      out.push(...flattenDefinitionNodes(b.children, depth + 1));
    }
  }
  return out;
}

const DEFAULT_SLOT_BLOCKS: BlockType[] = [
  'Text',
  'Heading',
  'Button',
  'Badge',
  'Image',
  'Card',
  'Container',
];

const QUICK_BIND_FIELDS: Array<{
  label: string;
  targetField: string;
  propType: ComponentPropertyType;
}> = [
  { label: 'Text (props.text)', targetField: 'props.text', propType: 'text' },
  { label: 'Label (props.label)', targetField: 'props.label', propType: 'text' },
  { label: 'Title (props.title)', targetField: 'props.title', propType: 'text' },
  { label: 'Subtitle (props.subtitle)', targetField: 'props.subtitle', propType: 'textarea' },
  { label: 'Link URL (props.href)', targetField: 'props.href', propType: 'url' },
  { label: 'Image Source (props.src)', targetField: 'props.src', propType: 'image' },
  { label: 'Visibility (visible)', targetField: 'visible', propType: 'visibility' },
  { label: 'Text Color (styles.color)', targetField: 'styles.color', propType: 'color' },
  { label: 'Background (styles.backgroundColor)', targetField: 'styles.backgroundColor', propType: 'color' },
];

export function SelectionComponentActionsBar({
  selectedIds,
  defaultName,
  editingComponentId,
  locked,
  actions,
}: {
  selectedIds: string[];
  defaultName: string;
  editingComponentId: string | null;
  locked: boolean;
  actions: EditorActions;
}) {
  const [mode, setMode] = useState<'idle' | 'component' | 'section'>('idle');
  const [nameInput, setNameInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (editingComponentId || selectedIds.length === 0) return null;

  const submit = () => {
    const label = nameInput.trim() || defaultName;
    if (mode === 'component') {
      const res = actions.createComponentFromSelection(label, 'Custom', selectedIds);
      setFeedback(res.ok ? 'Component created' : res.reason || 'Could not create component');
    } else if (mode === 'section') {
      const res = actions.saveReusableSection(label, 'Custom', selectedIds);
      setFeedback(res.ok ? 'Saved to reusable sections' : res.reason || 'Could not save section');
    }
    setMode('idle');
    setNameInput('');
    window.setTimeout(() => setFeedback(null), 2200);
  };

  return (
    <div className="border-b border-rule bg-raised/30 px-3.5 py-2">
      {mode === 'idle' ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={locked}
            data-cc-make-component-btn="true"
            onClick={() => {
              setNameInput(`${defaultName} Component`);
              setMode('component');
            }}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-brand/40 bg-soft px-2 text-[11px] font-medium text-brand hover:bg-brand hover:text-white disabled:opacity-40"
          >
            <Box className="h-3 w-3" />
            Create Component
          </button>
          <button
            type="button"
            data-cc-save-section-btn="true"
            onClick={() => {
              setNameInput(`${defaultName} Section`);
              setMode('section');
            }}
            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-line bg-surface px-2 text-[11px] font-medium text-ink hover:border-brand"
          >
            <BookmarkPlus className="h-3 w-3" />
            Save Section
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
              if (e.key === 'Escape') setMode('idle');
            }}
            placeholder={mode === 'component' ? 'Component name...' : 'Section name...'}
            className="h-7 min-w-0 flex-1 rounded border border-brand bg-surface px-2 text-[11px] outline-none"
          />
          <button
            type="button"
            onClick={submit}
            className="inline-flex h-7 items-center gap-1 rounded bg-brand px-2 text-[10px] font-medium text-white"
          >
            <Check className="h-3 w-3" />
            Save
          </button>
          <button
            type="button"
            onClick={() => setMode('idle')}
            className="h-7 rounded border border-line bg-surface px-2 text-[10px] text-subtle hover:text-ink"
          >
            Cancel
          </button>
        </div>
      )}
      {feedback && (
        <p className="mt-1 text-[10px] font-medium text-brand">{feedback}</p>
      )}
    </div>
  );
}

export function MainComponentModeTools({
  definition,
  selectedNode,
  actions,
}: {
  definition: ComponentDefinition;
  selectedNode: EditorComponent;
  actions: EditorActions;
}) {
  const [newVariantName, setNewVariantName] = useState('');
  const [activeEditVariantId, setActiveEditVariantId] = useState<string | null>(null);
  const [renamingVarId, setRenamingVarId] = useState<string | null>(null);
  const [renamingVarText, setRenamingVarText] = useState('');

  const [propName, setPropName] = useState('');
  const [selectedBindIdx, setSelectedBindIdx] = useState(0);
  const [propFeedback, setPropFeedback] = useState<string | null>(null);

  const editVariant = activeEditVariantId
    ? definition.variants.find((v) => v.id === activeEditVariantId) ?? null
    : null;

  const selectedBinding = QUICK_BIND_FIELDS[selectedBindIdx] || QUICK_BIND_FIELDS[0];

  const getCurrentNodeFieldDefault = (targetField: string): string | number | boolean => {
    if (targetField === 'visible') return !selectedNode.hiddenOnDesktop;
    const [root, key] = targetField.split('.');
    if (root === 'props') {
      const val = (selectedNode.props as Record<string, unknown>)?.[key];
      if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return val;
      return '';
    }
    if (root === 'styles') {
      const val = (selectedNode.styles as Record<string, unknown>)?.[key];
      if (typeof val === 'string' || typeof val === 'number') return val;
      return '';
    }
    return '';
  };

  return (
    <div className="space-y-3 border-b border-rule bg-soft/35 px-3.5 py-3" data-cc-main-component-tools="true">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand">
          <Box className="h-3.5 w-3.5" />
          Main Component: {definition.name}
        </div>
        <button
          type="button"
          onClick={() => actions.exitComponentEditMode()}
          className="rounded border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-ink hover:border-brand"
        >
          Done Editing
        </button>
      </div>

      {/* Variants Manager */}
      <div className="space-y-1.5 rounded-md border border-line bg-surface p-2">
        <div className="flex items-center justify-between text-[11px] font-medium text-ink">
          <span>Variants ({definition.variants.length})</span>
          <span className="text-[10px] text-subtle">Click variant to configure overrides</span>
        </div>

        <div className="flex flex-wrap gap-1">
          {definition.variants.map((v) => {
            const isDefault = definition.defaultVariantId === v.id;
            const isFocused = activeEditVariantId === v.id;
            return (
              <div key={v.id} className="inline-flex items-center rounded border border-line bg-raised text-[10px]">
                {renamingVarId === v.id ? (
                  <div className="flex items-center gap-0.5 px-1 py-0.5">
                    <input
                      value={renamingVarText}
                      onChange={(e) => setRenamingVarText(e.target.value)}
                      className="h-5 w-20 rounded border border-brand bg-surface px-1 text-[10px]"
                    />
                    <button
                      type="button"
                      aria-label="Save variant name"
                      onClick={() => {
                        if (renamingVarText.trim()) {
                          actions.renameComponentVariant(definition.id, v.id, renamingVarText.trim());
                        }
                        setRenamingVarId(null);
                      }}
                      className="text-brand"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveEditVariantId(isFocused ? null : v.id)}
                      className={`px-2 py-0.5 font-medium ${
                        isFocused ? 'bg-brand text-white' : 'text-ink hover:text-brand'
                      }`}
                    >
                      {v.name}
                      {isDefault ? ' (Default)' : ''}
                    </button>
                    {!isDefault && (
                      <button
                        type="button"
                        title="Set as default variant"
                        onClick={() => actions.setDefaultComponentVariant(definition.id, v.id)}
                        className="border-l border-line px-1 py-0.5 text-[9px] text-subtle hover:text-ink"
                      >
                        Def
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Rename variant ${v.name}`}
                      onClick={() => {
                        setRenamingVarId(v.id);
                        setRenamingVarText(v.name);
                      }}
                      className="border-l border-line px-1 py-0.5 text-subtle hover:text-ink"
                    >
                      <Pencil className="h-2.5 w-2.5" />
                    </button>
                    {definition.variants.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete variant ${v.name}`}
                        onClick={() => actions.deleteComponentVariant(definition.id, v.id)}
                        className="border-l border-line px-1 py-0.5 text-subtle hover:text-negative"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 pt-1">
          <input
            value={newVariantName}
            onChange={(e) => setNewVariantName(e.target.value)}
            placeholder="New variant (e.g. Compact, Dark)..."
            className="h-6 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[10px] outline-none focus:border-brand"
          />
          <button
            type="button"
            disabled={!newVariantName.trim()}
            onClick={() => {
              const res = actions.createComponentVariant(
                definition.id,
                newVariantName.trim(),
                definition.defaultVariantId
              );
              if (res.ok && res.variantId) {
                setNewVariantName('');
                setActiveEditVariantId(res.variantId);
              }
            }}
            className="inline-flex h-6 items-center gap-1 rounded bg-brand px-2 text-[10px] font-medium text-white disabled:opacity-40"
          >
            <Plus className="h-2.5 w-2.5" />
            Add
          </button>
        </div>

        {editVariant && (
          <div className="mt-1.5 space-y-1.5 rounded border border-brand/30 bg-soft/40 p-2 text-[10px]">
            <div className="font-medium text-brand">
              Variant &ldquo;{editVariant.name}&rdquo; Override on Selected Node ({selectedNode.type})
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-subtle">Bg Color</span>
                <input
                  value={String(editVariant.nodeOverrides?.[selectedNode.id]?.styles?.backgroundColor || '')}
                  onChange={(e) =>
                    actions.updateComponentVariantNodeOverride(definition.id, editVariant.id, selectedNode.id, {
                      styles: { backgroundColor: e.target.value },
                    })
                  }
                  placeholder="inherit"
                  className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px]"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-subtle">Text Color</span>
                <input
                  value={String(editVariant.nodeOverrides?.[selectedNode.id]?.styles?.color || '')}
                  onChange={(e) =>
                    actions.updateComponentVariantNodeOverride(definition.id, editVariant.id, selectedNode.id, {
                      styles: { color: e.target.value },
                    })
                  }
                  placeholder="inherit"
                  className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px]"
                />
              </label>
            </div>
            <label className="flex items-center justify-between">
              <span className="text-subtle">Hide node in this variant</span>
              <input
                type="checkbox"
                checked={Boolean(editVariant.nodeOverrides?.[selectedNode.id]?.hidden)}
                onChange={(e) =>
                  actions.updateComponentVariantNodeOverride(definition.id, editVariant.id, selectedNode.id, {
                    hidden: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-brand"
              />
            </label>
          </div>
        )}
      </div>

      {/* Expose Property Builder */}
      <div className="space-y-1.5 rounded-md border border-line bg-surface p-2">
        <div className="flex items-center gap-1 text-[11px] font-medium text-ink">
          <Sliders className="h-3 w-3 text-brand" />
          Expose Property on Selected ({selectedNode.type})
        </div>
        <div className="flex flex-wrap gap-1">
          {QUICK_BIND_FIELDS.map((field, idx) => (
            <button
              key={field.targetField}
              type="button"
              onClick={() => setSelectedBindIdx(idx)}
              className={`rounded border px-1.5 py-0.5 text-[9px] ${
                selectedBindIdx === idx
                  ? 'border-brand bg-soft font-medium text-brand'
                  : 'border-line bg-raised text-subtle hover:text-ink'
              }`}
            >
              {field.targetField}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <input
            value={propName}
            onChange={(e) => setPropName(e.target.value)}
            placeholder={`Property label (e.g. Card Title)`}
            className="h-6 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[10px] outline-none focus:border-brand"
          />
          <button
            type="button"
            onClick={() => {
              const cleanLabel = propName.trim() || selectedBinding.label.split(' ')[0];
              const res = actions.exposeComponentProperty(definition.id, {
                name: cleanLabel,
                type: selectedBinding.propType,
                targetNodeId: selectedNode.id,
                targetField: selectedBinding.targetField,
                defaultValue: getCurrentNodeFieldDefault(selectedBinding.targetField),
              });
              if (res.ok) {
                setPropName('');
                setPropFeedback(`Exposed "${cleanLabel}"`);
              } else {
                setPropFeedback(res.reason || 'Failed to expose property');
              }
              window.setTimeout(() => setPropFeedback(null), 2000);
            }}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-brand px-2 text-[10px] font-medium text-white"
          >
            <Plus className="h-2.5 w-2.5" />
            Expose
          </button>
        </div>
        {propFeedback && <div className="text-[10px] text-brand">{propFeedback}</div>}

        {definition.properties.length > 0 && (
          <div className="space-y-1 border-t border-rule pt-1.5">
            {definition.properties.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded bg-raised px-2 py-1 text-[10px]">
                <div className="min-w-0 truncate">
                  <span className="font-medium text-ink">{p.name}</span>{' '}
                  <span className="text-subtle">({p.targetField})</span>
                </div>
                <button
                  type="button"
                  aria-label={`Remove property ${p.name}`}
                  onClick={() => actions.removeComponentProperty(definition.id, p.id)}
                  className="text-subtle hover:text-negative"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ComponentInstanceInspector({
  project,
  block,
  breakpointId,
  locked,
  actions,
}: {
  project: SiteProject;
  block: EditorComponent;
  breakpointId: string;
  locked: boolean;
  actions: EditorActions;
}) {
  const ref = block.componentInstance;
  const def = ref
    ? (project.componentDefinitions || []).find((d) => d.id === ref.definitionId)
    : undefined;

  const flatNodes = useMemo(
    () => (def ? flattenDefinitionNodes(def.rootTree) : []),
    [def]
  );
  const [selectedDefNodeId, setSelectedDefNodeId] = useState<string>('');
  const [slotInsertType, setSlotInsertType] = useState<Record<string, BlockType>>({});

  if (!ref) return null;

  if (!def) {
    return (
      <div className="border-b border-red-200 bg-red-50 px-3.5 py-3 text-[11px] text-red-900">
        <div className="font-semibold">Missing Component Definition</div>
        <p className="mt-0.5 text-[10px]">
          Referenced component ({ref.definitionId}) is unavailable in this project.
        </p>
      </div>
    );
  }

  const reconciliation = reconcileInstanceOverrides(project, block);
  const activeDefNode =
    flatNodes.find((n) => n.node.id === selectedDefNodeId)?.node || flatNodes[0]?.node || null;
  const activeOverride = activeDefNode ? ref.nodeOverrides?.[activeDefNode.id] : undefined;

  return (
    <div className="space-y-3 border-b border-rule bg-soft/25 px-3.5 py-3" data-cc-instance-inspector="true">
      {/* Instance Header & Actions */}
      <div className="space-y-2 rounded-lg border border-brand/30 bg-surface p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Box className="h-3.5 w-3.5 shrink-0 text-brand" />
            <span className="truncate text-[12px] font-semibold text-ink">{def.name}</span>
          </div>
          <button
            type="button"
            onClick={() => actions.enterComponentEditMode(def.id)}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-brand bg-soft px-2 text-[10px] font-medium text-brand hover:bg-brand hover:text-white"
          >
            <Edit3 className="h-2.5 w-2.5" />
            Edit Main
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={locked}
            onClick={() => actions.resetInstanceOverrides(block.id, { kind: 'all' })}
            className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded border border-line bg-raised px-2 text-[10px] text-ink hover:border-brand disabled:opacity-40"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset Overrides
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => actions.detachComponentInstance(block.id)}
            className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded border border-line bg-raised px-2 text-[10px] text-ink hover:border-red-400 hover:text-red-700 disabled:opacity-40"
          >
            <Unlink className="h-2.5 w-2.5" />
            Detach Instance
          </button>
        </div>

        {!reconciliation.valid && (
          <div className="flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50 p-1.5 text-[10px] text-amber-900">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>
              Main component structure changed ({reconciliation.orphanedNodeIds.length} stale node overrides,{' '}
              {reconciliation.orphanedPropertyIds.length} stale properties). Use Reset Overrides to clean up.
            </span>
          </div>
        )}
      </div>

      {/* Variant Switcher */}
      {def.variants.length > 0 && (
        <div className="space-y-1.5 rounded-md border border-line bg-surface p-2">
          <div className="text-[11px] font-medium text-ink">Variant</div>
          <div className="flex flex-wrap gap-1">
            {def.variants.map((v) => {
              const activeId = ref.selectedVariantId || def.defaultVariantId || def.variants[0]?.id;
              const isSelected = activeId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={locked}
                  onClick={() => actions.updateInstanceVariant(block.id, v.id)}
                  className={`rounded border px-2 py-0.5 text-[10px] ${
                    isSelected
                      ? 'border-brand bg-soft font-medium text-brand'
                      : 'border-line bg-raised text-subtle hover:text-ink'
                  }`}
                >
                  {v.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Exposed Component Properties */}
      {def.properties.length > 0 && (
        <div className="space-y-2 rounded-md border border-line bg-surface p-2">
          <div className="text-[11px] font-medium text-ink">Component Properties</div>
          {def.properties.map((propDef) => {
            const hasInstanceOverride = ref.propertyValues && propDef.id in ref.propertyValues;
            const currentVal = hasInstanceOverride
              ? ref.propertyValues![propDef.id]
              : propDef.defaultValue;

            return (
              <div key={propDef.id} className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-medium text-ink">{propDef.name}</span>
                  {hasInstanceOverride && (
                    <button
                      type="button"
                      onClick={() =>
                        actions.resetInstanceOverrides(block.id, { kind: 'property', key: propDef.id })
                      }
                      className="text-[9px] text-amber-700 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                {propDef.type === 'boolean' || propDef.type === 'visibility' ? (
                  <label className="flex items-center justify-between rounded border border-line bg-raised px-2 py-1 text-[10px]">
                    <span className="text-subtle">{Boolean(currentVal) ? 'Visible / On' : 'Hidden / Off'}</span>
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={Boolean(currentVal)}
                      onChange={(e) =>
                        actions.updateInstancePropertyValue(block.id, propDef.id, e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-brand"
                    />
                  </label>
                ) : propDef.type === 'enum' && propDef.options?.length ? (
                  <div className="flex flex-wrap gap-1">
                    {propDef.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => actions.updateInstancePropertyValue(block.id, propDef.id, opt.value)}
                        className={`rounded border px-2 py-0.5 text-[10px] ${
                          String(currentVal) === opt.value
                            ? 'border-brand bg-soft font-medium text-brand'
                            : 'border-line bg-raised text-subtle'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type={propDef.type === 'number' ? 'number' : 'text'}
                    disabled={locked}
                    value={String(currentVal ?? '')}
                    onChange={(e) =>
                      actions.updateInstancePropertyValue(
                        block.id,
                        propDef.id,
                        propDef.type === 'number' ? Number(e.target.value) || 0 : e.target.value
                      )
                    }
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Node Content & Style Overrides */}
      {flatNodes.length > 0 && (
        <div className="space-y-2 rounded-md border border-line bg-surface p-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-ink">
            <span>Node Overrides</span>
            {activeDefNode && activeOverride && (
              <button
                type="button"
                onClick={() =>
                  actions.resetInstanceOverrides(block.id, { kind: 'node', key: activeDefNode.id })
                }
                className="text-[10px] text-amber-700 hover:underline"
              >
                Reset Node
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {flatNodes.map(({ node, label }) => {
              const hasOv = Boolean(ref.nodeOverrides?.[node.id]);
              const isSelected = activeDefNode?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedDefNodeId(node.id)}
                  className={`max-w-full truncate rounded border px-1.5 py-0.5 text-[10px] ${
                    isSelected
                      ? 'border-brand bg-soft font-medium text-brand'
                      : hasOv
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-line bg-raised text-subtle hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeDefNode && (
            <div className="space-y-1.5 border-t border-rule pt-2 text-[10px]">
              {'text' in (activeDefNode.props || {}) && (
                <label className="block space-y-0.5">
                  <span className="text-subtle">Text Content Override</span>
                  <input
                    disabled={locked}
                    value={String(activeOverride?.props?.text ?? activeDefNode.props?.text ?? '')}
                    onChange={(e) =>
                      actions.updateInstanceNodeOverride(block.id, activeDefNode.id, {
                        props: { text: e.target.value },
                      })
                    }
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
                  />
                </label>
              )}
              {'label' in (activeDefNode.props || {}) && (
                <label className="block space-y-0.5">
                  <span className="text-subtle">Label Override</span>
                  <input
                    disabled={locked}
                    value={String(activeOverride?.props?.label ?? activeDefNode.props?.label ?? '')}
                    onChange={(e) =>
                      actions.updateInstanceNodeOverride(block.id, activeDefNode.id, {
                        props: { label: e.target.value },
                      })
                    }
                    className="h-7 w-full rounded border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand"
                  />
                </label>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-0.5">
                  <span className="text-subtle">Color ({breakpointId})</span>
                  <input
                    disabled={locked}
                    value={String(
                      (breakpointId === 'desktop'
                        ? activeOverride?.styles?.color
                        : activeOverride?.responsive?.[breakpointId]?.color) ?? ''
                    )}
                    placeholder="inherit"
                    onChange={(e) =>
                      actions.updateInstanceNodeOverride(
                        block.id,
                        activeDefNode.id,
                        { styles: { color: e.target.value } },
                        breakpointId
                      )
                    }
                    className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-subtle">Bg Color ({breakpointId})</span>
                  <input
                    disabled={locked}
                    value={String(
                      (breakpointId === 'desktop'
                        ? activeOverride?.styles?.backgroundColor
                        : activeOverride?.responsive?.[breakpointId]?.backgroundColor) ?? ''
                    )}
                    placeholder="inherit"
                    onChange={(e) =>
                      actions.updateInstanceNodeOverride(
                        block.id,
                        activeDefNode.id,
                        { styles: { backgroundColor: e.target.value } },
                        breakpointId
                      )
                    }
                    className="h-6 w-full rounded border border-line bg-surface px-1.5 text-[10px]"
                  />
                </label>
              </div>
              <label className="flex items-center justify-between pt-0.5">
                <span className="text-subtle">Hide node on instance</span>
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={Boolean(activeOverride?.hidden)}
                  onChange={(e) =>
                    actions.updateInstanceNodeOverride(block.id, activeDefNode.id, {
                      hidden: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 accent-brand"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Slots Section */}
      {def.slots.length > 0 && (
        <div className="space-y-2 rounded-md border border-line bg-surface p-2">
          <div className="flex items-center gap-1 text-[11px] font-medium text-ink">
            <Layers className="h-3.5 w-3.5 text-purple-600" />
            Component Slots ({def.slots.length})
          </div>
          {def.slots.map((slotDef) => {
            const slotBlocks = ref.slotContent?.[slotDef.id] || [];
            const allowedTypes = slotDef.allowedChildTypes?.length
              ? slotDef.allowedChildTypes
              : DEFAULT_SLOT_BLOCKS;
            const chosenType = slotInsertType[slotDef.id] || allowedTypes[0] || 'Text';

            return (
              <div key={slotDef.id} className="space-y-1.5 rounded border border-purple-200 bg-purple-50/40 p-2">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-semibold text-purple-900">{slotDef.name}</span>
                  {ref.slotContent?.[slotDef.id] && (
                    <button
                      type="button"
                      onClick={() => actions.resetSlotContent(block.id, slotDef.id)}
                      className="text-[9px] text-amber-700 hover:underline"
                    >
                      Reset Slot
                    </button>
                  )}
                </div>

                {slotBlocks.length === 0 ? (
                  <p className="text-[10px] text-subtle">Using default slot fallback content.</p>
                ) : (
                  <div className="space-y-1">
                    {slotBlocks.map((sb) => (
                      <div
                        key={sb.id}
                        className="flex items-center justify-between rounded border border-line bg-surface px-2 py-1 text-[10px]"
                      >
                        <button
                          type="button"
                          onClick={() => actions.selectBlock(sb.id)}
                          className="truncate font-medium text-ink hover:text-brand"
                        >
                          {blockRegistry.has(sb.type) ? blockRegistry.require(sb.type).displayName : sb.type}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.removeSlotBlock(block.id, slotDef.id, sb.id)}
                          className="text-subtle hover:text-negative"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {allowedTypes.slice(0, 4).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSlotInsertType((prev) => ({ ...prev, [slotDef.id]: t }))}
                      className={`rounded border px-1.5 py-0.5 text-[9px] ${
                        chosenType === t
                          ? 'border-brand bg-soft font-medium text-brand'
                          : 'border-line bg-surface text-subtle'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => actions.insertBlockIntoSlot(block.id, slotDef.id, chosenType)}
                    className="ml-auto inline-flex h-5 items-center gap-0.5 rounded bg-brand px-1.5 text-[9px] font-medium text-white disabled:opacity-40"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    Add {chosenType}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
