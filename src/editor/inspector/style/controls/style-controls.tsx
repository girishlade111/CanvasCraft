"use client";

import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Link2, RotateCcw, Unlink2 } from 'lucide-react';
import type { DesignToken } from '@/lib/editor-types';
import type {
  CssUnit,
  DesignTokenCategory,
  StyleSourceInfo,
} from '@/editor/styles/types/style-types';
import {
  extractTokenIdFromReference,
  makeTokenReference,
  parseCssNumberAndUnit,
  validateStylePropertyValue,
} from '@/editor/styles/validation/style-validator';
import { isFluidMathFunctionCandidate } from '@/editor/styles/validation/fluid-css';
import { resolveTokenValue } from '@/editor/styles/tokens/token-resolver';

const RECENT_COLORS_KEY = 'canvascraft:recent-colors:v1';

function loadRecentColors(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => typeof c === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}

function pushRecentColor(color: string): void {
  if (typeof window === 'undefined' || !color || color === 'transparent') return;
  try {
    const prev = loadRecentColors().filter((c) => c.toLowerCase() !== color.toLowerCase());
    window.localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify([color, ...prev].slice(0, 10)));
  } catch {
    /* Ignore storage errors */
  }
}

export function StyleSourceBadge({
  source,
  onReset,
}: {
  source?: StyleSourceInfo;
  onReset?: () => void;
}) {
  if (!source) return null;
  const isOverridden = source.source !== 'default' && source.source !== 'theme';
  const dotColor =
    source.source === 'state'
      ? 'bg-purple-600'
      : source.source === 'mobile' || source.source === 'tablet' || source.source === 'breakpoint'
      ? 'bg-amber-600'
      : source.source === 'local'
      ? 'bg-brand'
      : source.source === 'class'
      ? 'bg-emerald-600'
      : source.source === 'mixed'
      ? 'bg-neutral-500'
      : 'bg-line';

  const badgeText =
    source.inheritedFrom && !source.isDeviceOverride
      ? `<- ${source.inheritedFrom}`
      : source.sourceLabel;

  return (
    <span className="inline-flex items-center gap-1">
      <span
        title={`Source: ${source.sourceLabel}${source.inheritedFrom ? ` (inherited from ${source.inheritedFrom})` : ''}`}
        className="inline-flex items-center gap-1 text-[10px] text-subtle"
      >
        <span className={`inline-block h-1.5 w-1.5 rounded-full ${dotColor}`} />
        {isOverridden && <span className="max-w-[82px] truncate">{badgeText}</span>}
      </span>
      {isOverridden && (source.isLocalOverride || source.isDeviceOverride) && onReset && (
        <button
          type="button"
          onClick={onReset}
          title={`Reset ${source.sourceLabel} override`}
          aria-label="Reset override"
          className="rounded p-0.5 text-subtle hover:bg-raised hover:text-ink"
        >
          <RotateCcw className="h-2.5 w-2.5" />
        </button>
      )}
    </span>
  );
}

export function CssUnitField({
  label,
  propKey,
  value,
  allowedUnits = ['px', '%', 'rem', 'em'],
  allowedKeywords = ['auto'],
  min,
  max,
  step = 1,
  allowNegative = false,
  placeholder = 'auto',
  source,
  tokens,
  tokenCategory,
  onChange,
  onPreview,
  onCommitPreview,
  onCancelPreview,
  onReset,
  customValidator,
}: {
  label: string;
  propKey: string;
  value: string;
  allowedUnits?: readonly CssUnit[];
  allowedKeywords?: readonly string[];
  min?: number;
  max?: number;
  step?: number;
  allowNegative?: boolean;
  placeholder?: string;
  source?: StyleSourceInfo;
  tokens?: DesignToken[];
  tokenCategory?: DesignTokenCategory;
  onChange: (next: string) => void;
  onPreview?: (next: string) => void;
  onCommitPreview?: (next: string) => void;
  onCancelPreview?: () => void;
  onReset?: () => void;
  customValidator?: (raw: string) => { ok: boolean; value?: string; reason?: string };
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unitOpen, setUnitOpen] = useState(false);
  const scrubRef = useRef<{ startX: number; startNum: number; unit: CssUnit } | null>(null);

  useEffect(() => {
    if (!focused) {
      setDraft(value);
      setError(null);
    }
  }, [value, focused]);

  const parsed = useMemo(() => parseCssNumberAndUnit(draft), [draft]);
  const activeUnit: CssUnit = parsed?.unit || (allowedUnits[0] ?? 'px');
  const matchingTokens = useMemo(
    () => (tokens || []).filter((t) => !tokenCategory || t.category === tokenCategory),
    [tokens, tokenCategory]
  );

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(null);
      onChange('');
      return;
    }
    const check = customValidator
      ? customValidator(trimmed)
      : validateStylePropertyValue(propKey, trimmed);
    if (!check.ok) {
      setError(check.reason || 'Invalid value');
      return;
    }
    setError(null);
    const finalVal = check.value ?? trimmed;
    setDraft(finalVal);
    onChange(finalVal);
  };

  const handleUnitSelect = (nextUnit: string) => {
    setUnitOpen(false);
    if (allowedKeywords.includes(nextUnit)) {
      setDraft(nextUnit);
      setError(null);
      onChange(nextUnit);
      return;
    }
    const num = parsed ? parsed.num : 0;
    const nextVal = `${num}${nextUnit}`;
    setDraft(nextVal);
    commitValue(nextVal);
  };

  const handleLabelPointerDown = (e: React.PointerEvent) => {
    if (!onPreview || !onCommitPreview) return;
    if (e.button !== 0) return;
    const baseNum = parsed?.num ?? 0;
    const baseUnit = parsed?.unit || (allowedUnits[0] ?? 'px');
    e.preventDefault();
    scrubRef.current = { startX: e.clientX, startNum: baseNum, unit: baseUnit };

    const onMove = (ev: PointerEvent) => {
      const s = scrubRef.current;
      if (!s) return;
      const dx = Math.round((ev.clientX - s.startX) / 2);
      let nextNum = s.startNum + dx * step;
      if (!allowNegative && nextNum < 0) nextNum = 0;
      if (min !== undefined && nextNum < min) nextNum = min;
      if (max !== undefined && nextNum > max) nextNum = max;
      const nextStr = `${nextNum}${s.unit}`;
      setDraft(nextStr);
      onPreview(nextStr);
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      const s = scrubRef.current;
      scrubRef.current = null;
      if (!s) return;
      const dx = Math.round((ev.clientX - s.startX) / 2);
      let nextNum = s.startNum + dx * step;
      if (!allowNegative && nextNum < 0) nextNum = 0;
      if (min !== undefined && nextNum < min) nextNum = min;
      if (max !== undefined && nextNum > max) nextNum = max;
      const nextStr = `${nextNum}${s.unit}`;
      setDraft(nextStr);
      onCommitPreview(nextStr);
    };

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        scrubRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('keydown', onKey);
        setDraft(value);
        onCancelPreview?.();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span
          onPointerDown={handleLabelPointerDown}
          title={onPreview ? 'Drag horizontally to scrub value' : undefined}
          className={`text-[11px] text-subtle ${onPreview ? 'cursor-ew-resize select-none' : ''}`}
        >
          {label}
        </span>
        <StyleSourceBadge source={source} onReset={onReset} />
      </div>
      <div className="relative flex items-center">
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (error) setError(null);
            const trimmed = next.trim();
            if (trimmed === '') {
              onChange('');
              return;
            }
            const parsedNext = parseCssNumberAndUnit(trimmed);
            // Commit valid values with an explicit unit (or unitless when allowedUnits is empty, or valid keyword)
            if (
              (parsedNext && (parsedNext.unit !== '' || allowedUnits.length === 0)) ||
              allowedKeywords.includes(trimmed.toLowerCase()) ||
              isFluidMathFunctionCandidate(trimmed)
            ) {
              const check = customValidator
                ? customValidator(trimmed)
                : validateStylePropertyValue(propKey, trimmed);
              if (check.ok && check.value !== undefined) {
                onChange(check.value);
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitValue(e.currentTarget.value);
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraft(value);
              setError(null);
              e.currentTarget.blur();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              if (parsed) {
                e.preventDefault();
                const delta = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? step * 10 : step);
                let next = parsed.num + delta;
                if (!allowNegative && next < 0) next = 0;
                if (min !== undefined && next < min) next = min;
                if (max !== undefined && next > max) next = max;
                const val = `${Math.round(next * 100) / 100}${parsed.unit || activeUnit}`;
                setDraft(val);
                commitValue(val);
              }
            }
          }}
          onBlur={(e) => {
            setFocused(false);
            const current = e.currentTarget.value;
            if (current !== value) commitValue(current);
          }}
          className={`h-7 min-w-0 flex-1 rounded-l-md border bg-surface px-2 text-[11px] text-ink outline-none focus:border-brand ${
            error ? 'border-negative' : 'border-line'
          }`}
        />
        <button
          type="button"
          aria-label={`${label} unit`}
          aria-haspopup="listbox"
          aria-expanded={unitOpen}
          onClick={() => setUnitOpen((o) => !o)}
          className="flex h-7 items-center gap-0.5 rounded-r-md border border-l-0 border-line bg-raised px-1.5 text-[10px] font-medium text-subtle hover:text-ink"
        >
          <span>{parsed ? (parsed.unit || 'num') : allowedKeywords.includes(draft) ? draft : activeUnit || 'val'}</span>
          <ChevronDown className="h-2.5 w-2.5" />
        </button>

        {unitOpen && (
          <div
            role="listbox"
            className="absolute right-0 top-8 z-30 max-h-48 min-w-[110px] overflow-auto rounded-md border border-line bg-surface p-1 shadow-md"
          >
            {allowedUnits.map((u) => (
              <button
                key={u || 'unitless'}
                type="button"
                role="option"
                aria-selected={u === activeUnit}
                onClick={() => handleUnitSelect(u)}
                className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                  u === activeUnit ? 'bg-soft font-medium text-brand' : 'text-ink hover:bg-raised'
                }`}
              >
                {u || 'unitless'}
              </button>
            ))}
            {allowedKeywords.map((kw) => (
              <button
                key={kw}
                type="button"
                role="option"
                aria-selected={draft === kw}
                onClick={() => handleUnitSelect(kw)}
                className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                  draft === kw ? 'bg-soft font-medium text-brand' : 'text-subtle hover:bg-raised hover:text-ink'
                }`}
              >
                {kw}
              </button>
            ))}
            {matchingTokens.length > 0 && (
              <div className="mt-1 border-t border-rule pt-1">
                <div className="px-2 py-0.5 text-[10px] font-medium text-subtle">Tokens</div>
                {matchingTokens.map((tok) => {
                  const ref = makeTokenReference(tok.id);
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      role="option"
                      aria-selected={draft === ref}
                      onClick={() => {
                        setUnitOpen(false);
                        setDraft(ref);
                        onChange(ref);
                      }}
                      className="block w-full truncate rounded px-2 py-1 text-left text-[11px] text-ink hover:bg-raised"
                    >
                      {tok.name} ({tok.value})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      {error && <p className="text-[10px] text-negative">{error}</p>}
    </div>
  );
}

export function CssKeywordSelect({
  label,
  value,
  options,
  source,
  onChange,
  onReset,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  source?: StyleSourceInfo;
  onChange: (val: string) => void;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  return (
    <div className="relative space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-subtle">{label}</span>
        <StyleSourceBadge source={source} onReset={onReset} />
      </div>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-7 w-full items-center justify-between rounded-md border border-line bg-surface px-2 text-[11px] text-ink outline-none focus:border-brand"
      >
        <span className="truncate">{current?.label ?? (value || 'Default')}</span>
        <ChevronDown className="h-3 w-3 shrink-0 text-subtle" />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-48 overflow-auto rounded-md border border-line bg-surface p-1 shadow-md"
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              onClick={() => {
                setOpen(false);
                onChange(opt.value);
              }}
              className={`block w-full rounded px-2 py-1 text-left text-[11px] ${
                opt.value === value ? 'bg-soft font-medium text-brand' : 'text-ink hover:bg-raised'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CssSegmentedButtons({
  label,
  value,
  options,
  source,
  onChange,
  onReset,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; icon?: React.ReactNode; title?: string }>;
  source?: StyleSourceInfo;
  onChange: (val: string) => void;
  onReset?: () => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-subtle">{label}</span>
        <StyleSourceBadge source={source} onReset={onReset} />
      </div>
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              title={opt.title || opt.label}
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`inline-flex h-7 items-center justify-center gap-1 rounded border px-2 text-[11px] ${
                active
                  ? 'border-brand bg-soft font-medium text-brand'
                  : 'border-line bg-surface text-subtle hover:text-ink'
              }`}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ColorTokenControl({
  label,
  value,
  placeholder = 'inherit',
  tokens,
  source,
  onChange,
  onPreview,
  onCommitPreview,
  onReset,
}: {
  label: string;
  value: string;
  placeholder?: string;
  tokens?: DesignToken[];
  source?: StyleSourceInfo;
  onChange: (val: string) => void;
  onPreview?: (val: string) => void;
  onCommitPreview?: (val: string) => void;
  onReset?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const [showTokens, setShowTokens] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const colorTokens = useMemo(() => (tokens || []).filter((t) => t.category === 'color'), [tokens]);
  const tokenMap = useMemo(() => {
    const m = new Map<string, DesignToken>();
    for (const t of colorTokens) m.set(t.id, t);
    return m;
  }, [colorTokens]);

  useEffect(() => {
    if (!focused) {
      setDraft(value);
      setError(null);
    }
  }, [value, focused]);

  const resolvedColor = useMemo(() => {
    const tokId = extractTokenIdFromReference(value);
    if (tokId) return resolveTokenValue(value, tokenMap) || '#1b6c80';
    return value;
  }, [value, tokenMap]);

  const swatchHex = /^#[0-9a-f]{6}$/i.test(resolvedColor)
    ? resolvedColor
    : /^#[0-9a-f]{3}$/i.test(resolvedColor)
    ? `#${resolvedColor[1]}${resolvedColor[1]}${resolvedColor[2]}${resolvedColor[2]}${resolvedColor[3]}${resolvedColor[3]}`
    : '#ffffff';

  const commitColor = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(null);
      onChange('');
      return;
    }
    const check = validateStylePropertyValue('color', trimmed);
    if (!check.ok) {
      setError(check.reason || 'Invalid color');
      return;
    }
    setError(null);
    const val = check.value ?? trimmed;
    setDraft(val);
    pushRecentColor(val);
    onChange(val);
  };

  const recentColors = showTokens ? loadRecentColors() : [];

  return (
    <div className="relative space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-subtle">{label}</span>
        <StyleSourceBadge source={source} onReset={onReset} />
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={swatchHex}
          onInput={(e) => {
            const next = (e.target as HTMLInputElement).value;
            setDraft(next);
            onPreview?.(next);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            pushRecentColor(next);
            if (onCommitPreview) onCommitPreview(next);
            else onChange(next);
          }}
          className="h-7 w-7 shrink-0 cursor-pointer rounded border border-line bg-surface p-0.5"
        />
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (error) setError(null);
            const trimmed = next.trim();
            if (trimmed === '') {
              onChange('');
            } else if (/^#[0-9a-f]{6}$/i.test(trimmed) || /^(transparent|inherit|currentcolor)$/i.test(trimmed)) {
              const check = validateStylePropertyValue('color', trimmed);
              if (check.ok && check.value) onChange(check.value);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitColor(e.currentTarget.value);
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            setFocused(false);
            const current = e.currentTarget.value;
            if (current !== value) commitColor(current);
          }}
          className={`h-7 min-w-0 flex-1 rounded-md border bg-surface px-2 text-[11px] text-ink outline-none focus:border-brand ${
            error ? 'border-negative' : 'border-line'
          }`}
        />
        <button
          type="button"
          onClick={() => setShowTokens((s) => !s)}
          title="Color tokens & recent colors"
          className="h-7 rounded-md border border-line bg-raised px-1.5 text-[10px] text-subtle hover:text-ink"
        >
          Tokens
        </button>
      </div>
      {error && <p className="text-[10px] text-negative">{error}</p>}
      {showTokens && (
        <div className="rounded-md border border-line bg-surface p-2 shadow-sm">
          {colorTokens.length > 0 && (
            <div className="mb-2 space-y-1">
              <div className="text-[10px] font-medium text-subtle">Project Color Tokens</div>
              <div className="flex flex-wrap gap-1">
                {colorTokens.map((tok) => {
                  const ref = makeTokenReference(tok.id);
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() => {
                        setShowTokens(false);
                        setDraft(ref);
                        onChange(ref);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] text-ink hover:bg-raised"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-line"
                        style={{ backgroundColor: tok.value }}
                      />
                      <span>{tok.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {recentColors.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-medium text-subtle">Recent</div>
              <div className="flex flex-wrap gap-1">
                {recentColors.map((rc) => (
                  <button
                    key={rc}
                    type="button"
                    title={rc}
                    onClick={() => {
                      setShowTokens(false);
                      commitColor(rc);
                    }}
                    className="h-5 w-5 rounded border border-line"
                    style={{ backgroundColor: rc }}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="mt-1.5 flex items-center justify-between border-t border-rule pt-1.5">
            <button
              type="button"
              onClick={() => {
                setShowTokens(false);
                commitColor('transparent');
              }}
              className="text-[10px] text-subtle hover:text-ink"
            >
              Transparent
            </button>
            <button
              type="button"
              onClick={() => setShowTokens(false)}
              className="text-[10px] text-subtle hover:text-ink"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function LinkedToggleButton({
  linked,
  onToggle,
  label = 'Link all sides',
}: {
  linked: boolean;
  onToggle: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={label}
      aria-label={label}
      aria-pressed={linked}
      className={`inline-flex h-6 w-6 items-center justify-center rounded border text-[11px] ${
        linked ? 'border-brand bg-soft text-brand' : 'border-line bg-surface text-subtle hover:text-ink'
      }`}
    >
      {linked ? <Link2 className="h-3 w-3" /> : <Unlink2 className="h-3 w-3" />}
    </button>
  );
}
