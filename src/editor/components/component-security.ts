import type { ComponentDefinition, ComponentPropertyDef } from '@/lib/editor-types';

export const MAX_COMPONENT_DEPTH = 8;
export const MAX_RESOLVED_NODES = 500;
export const MAX_OVERRIDES_PER_INSTANCE = 200;

const SAFE_ID_RE = /^[A-Za-z0-9_.:-]{1,200}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);

export function isValidComponentId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id);
}

/**
 * Validates structured property binding paths such as `props.title`, `styles.backgroundColor`,
 * or `visible`. Rejects prototype-pollution segments, bracket syntax, or deep arbitrary paths.
 */
export function isSafePropertyBinding(targetField: unknown): targetField is string {
  if (typeof targetField !== 'string' || !targetField) return false;
  if (targetField === 'visible') return true;
  const parts = targetField.split('.');
  if (parts.length !== 2) return false;
  const [root, key] = parts;
  if (root !== 'props' && root !== 'styles') return false;
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)) return false;
  if (FORBIDDEN_KEYS.has(key)) return false;
  return true;
}

export function validatePropertyDef(prop: ComponentPropertyDef): { ok: boolean; error?: string } {
  if (!isValidComponentId(prop.id)) {
    return { ok: false, error: 'Invalid property id.' };
  }
  if (!prop.name || prop.name.trim().length === 0 || prop.name.length > 120) {
    return { ok: false, error: 'Property name must be 1 to 120 characters.' };
  }
  if (!isValidComponentId(prop.targetNodeId)) {
    return { ok: false, error: 'Invalid target node id.' };
  }
  if (!isSafePropertyBinding(prop.targetField)) {
    return { ok: false, error: `Unsafe or unsupported target field "${String(prop.targetField)}".` };
  }
  return { ok: true };
}

export function validateComponentDefinition(def: ComponentDefinition): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isValidComponentId(def.id)) errors.push('Invalid component definition ID.');
  if (!def.name || def.name.trim().length === 0) errors.push('Component name is required.');
  if (!Array.isArray(def.rootTree) || def.rootTree.length === 0) {
    errors.push('Component definition must contain at least one root block.');
  }
  for (const prop of def.properties || []) {
    const check = validatePropertyDef(prop);
    if (!check.ok && check.error) errors.push(check.error);
  }
  return { ok: errors.length === 0, errors };
}
