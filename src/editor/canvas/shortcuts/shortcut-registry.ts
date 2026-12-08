export type ShortcutCategory = 'Tools & View' | 'Selection & Edit' | 'History & File';

export type EditorShortcutId =
  | 'tool.select'
  | 'tool.hand'
  | 'tool.panHold'
  | 'zoom.in'
  | 'zoom.out'
  | 'zoom.reset'
  | 'zoom.fit'
  | 'edit.undo'
  | 'edit.redo'
  | 'file.save'
  | 'edit.duplicate'
  | 'edit.copy'
  | 'edit.paste'
  | 'edit.delete'
  | 'edit.escape'
  | 'edit.moveUp'
  | 'edit.moveDown'
  | 'help.shortcuts';

export interface ShortcutDefinition {
  id: EditorShortcutId;
  category: ShortcutCategory;
  label: string;
  keys: string;
  description: string;
}

export const EDITOR_SHORTCUTS: ShortcutDefinition[] = [
  { id: 'tool.select', category: 'Tools & View', label: 'Select tool', keys: 'V', description: 'Switch to pointer selection tool' },
  { id: 'tool.hand', category: 'Tools & View', label: 'Hand tool', keys: 'H', description: 'Switch to canvas pan hand tool' },
  { id: 'tool.panHold', category: 'Tools & View', label: 'Temporary pan', keys: 'Space + Drag', description: 'Hold Space and drag to pan workspace' },
  { id: 'zoom.in', category: 'Tools & View', label: 'Zoom in', keys: 'Ctrl/Cmd + +', description: 'Increase canvas zoom level' },
  { id: 'zoom.out', category: 'Tools & View', label: 'Zoom out', keys: 'Ctrl/Cmd + -', description: 'Decrease canvas zoom level' },
  { id: 'zoom.reset', category: 'Tools & View', label: 'Reset zoom', keys: 'Ctrl/Cmd + 0', description: 'Reset canvas zoom to 100% and center' },
  { id: 'zoom.fit', category: 'Tools & View', label: 'Fit to screen', keys: 'F', description: 'Fit active device stage to workspace' },
  { id: 'help.shortcuts', category: 'Tools & View', label: 'Keyboard shortcuts', keys: '?', description: 'Toggle keyboard shortcuts dialog' },

  { id: 'edit.duplicate', category: 'Selection & Edit', label: 'Duplicate selection', keys: 'Ctrl/Cmd + D', description: 'Duplicate selected block(s)' },
  { id: 'edit.copy', category: 'Selection & Edit', label: 'Copy selection', keys: 'Ctrl/Cmd + C', description: 'Copy selected block(s) to editor clipboard' },
  { id: 'edit.paste', category: 'Selection & Edit', label: 'Paste block(s)', keys: 'Ctrl/Cmd + V', description: 'Paste copied block(s) after selection or inside container' },
  { id: 'edit.delete', category: 'Selection & Edit', label: 'Delete selection', keys: 'Delete / Backspace', description: 'Remove unlocked selected block(s)' },
  { id: 'edit.moveUp', category: 'Selection & Edit', label: 'Move block earlier', keys: 'Alt + ArrowUp', description: 'Move selected block up within parent' },
  { id: 'edit.moveDown', category: 'Selection & Edit', label: 'Move block later', keys: 'Alt + ArrowDown', description: 'Move selected block down within parent' },
  { id: 'edit.escape', category: 'Selection & Edit', label: 'Cancel / Clear', keys: 'Escape', description: 'Cancel active gesture or clear selection' },

  { id: 'edit.undo', category: 'History & File', label: 'Undo', keys: 'Ctrl/Cmd + Z', description: 'Undo last document edit' },
  { id: 'edit.redo', category: 'History & File', label: 'Redo', keys: 'Ctrl/Cmd + Shift + Z / Ctrl+Y', description: 'Redo undone edit' },
  { id: 'file.save', category: 'History & File', label: 'Save now', keys: 'Ctrl/Cmd + S', description: 'Flush pending changes to IndexedDB' },
];

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  if (el.isContentEditable) return true;
  const tag = el.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}

export function matchShortcutAction(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): EditorShortcutId | null {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (mod && key === 's') return 'file.save';
  if (mod && key === 'z') return event.shiftKey ? 'edit.redo' : 'edit.undo';
  if (mod && key === 'y') return 'edit.redo';
  if (mod && (key === '=' || key === '+')) return 'zoom.in';
  if (mod && (key === '-' || key === '_')) return 'zoom.out';
  if (mod && key === '0') return 'zoom.reset';
  if (mod && key === 'd') return 'edit.duplicate';
  if (mod && key === 'c') return 'edit.copy';
  if (mod && key === 'v') return 'edit.paste';

  if (!mod && !event.altKey) {
    if (key === 'v') return 'tool.select';
    if (key === 'h') return 'tool.hand';
    if (key === 'f') return 'zoom.fit';
    if (key === 'escape') return 'edit.escape';
    if (key === 'delete' || key === 'backspace') return 'edit.delete';
    if (event.key === '?') return 'help.shortcuts';
  }

  if (!mod && event.altKey) {
    if (key === 'arrowup') return 'edit.moveUp';
    if (key === 'arrowdown') return 'edit.moveDown';
  }

  return null;
}
