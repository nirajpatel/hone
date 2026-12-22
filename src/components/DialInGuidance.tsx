import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import type { Brew, BrewMethod } from '../types';
import { formatTime } from './TimeInput';
import { supportsStages } from '../utils/brewMethods';

// Type for structured AI suggestions (for coffees with history)
export interface AISuggestionsData {
  summary: string;
  primaryIssue: string;
  suggestions: Array<{
    parameter: string;
    action: string;
    effect: string;
    reasoning: string;
    confidence: 'High' | 'Medium' | 'Low';
    /** New value for the changed parameter as the recipe shows it; '' when holding. Absent on older guidance. */
    newValue?: string;
    /** The change in 2-4 words, e.g. 'Raise water temperature'. Absent on older guidance. */
    label?: string;
    /** What to taste and why, as a short two-sentence narrative. Absent on older guidance (the card then shows the effect). */
    explanation?: string;
    /** What to notice in the next cup. */
    expect?: string;
    /** 1-3 short reasons, strongest first. */
    reasons?: string[];
  }>;
}

// Type for first-time coffee suggestions
export interface FirstTimeSuggestionsData {
  introduction: string;
  parameters: Array<{
    name: string;
    recommendation: string;
    explanation: string;
  }>;
  note: string;
}

export type GuidanceData = string | AISuggestionsData | FirstTimeSuggestionsData;

// ---------------------------------------------------------------------------
// Recipe values
// ---------------------------------------------------------------------------

type ParamKey = 'grind' | 'dose' | 'temp' | 'steep' | 'final' | 'ratio' | 'stages';

interface RecipeRow {
  key: ParamKey;
  label: string;
  value?: string;
  /** Brew stages: [label, time range, end weight] */
  stages?: Array<[string, string, string]>;
}

const sentence = (text: string): string => {
  const t = (text || '').trim();
  if (!t) return t;
  const capped = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
};

const formatRatio = (finalWeight: number, dose: number): string => {
  const rounded = Math.round((finalWeight / dose) * 10) / 10;
  return `1:${rounded % 1 === 0 ? Math.round(rounded) : rounded.toFixed(1)}`;
};

const formatSeconds = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (!m) return `${s}s`;
  return s ? `${m}m ${String(s).padStart(2, '0')}s` : `${m}m`;
};

function stageRows(brew: Brew, lastEndWeight?: number): Array<[string, string, string]> {
  const stages = brew.stages ?? [];
  return stages.map((stage, i) => {
    const start = i === 0 ? 0 : stages[i - 1].endTime;
    const isLast = i === stages.length - 1;
    const end = isLast && lastEndWeight !== undefined ? lastEndWeight : stage.endWeight;
    return [`Stage ${i + 1}`, `${formatTime(start)}-${formatTime(stage.endTime)}`, `${end}g`];
  });
}

/**
 * The recipe a brew used, in the order Brew Parameters shows it. Extraction (shot / drawdown) time
 * is left out for espresso and pour over: it's a result, not a setting. Steep time is a setting.
 */
function recipeRows(brew: Brew): RecipeRow[] {
  const rows: RecipeRow[] = [
    { key: 'grind', label: 'Grind Setting', value: brew.grindSetting },
    { key: 'dose', label: 'Dosage', value: `${brew.dosage}g` },
  ];
  if (brew.waterTemp) rows.push({ key: 'temp', label: 'Water Temperature', value: `${brew.waterTemp}°F` });
  if (brew.brewMethod === 'immersion' && brew.brewTime) {
    rows.push({ key: 'steep', label: 'Steep Time', value: formatSeconds(Number(brew.brewTime)) });
  }
  rows.push({ key: 'final', label: 'Final Weight', value: `${brew.finalWeight}g` });
  // No Brew Ratio row: it follows from dosage and final weight. The change box shows a new one when they change.
  if (supportsStages(brew.brewMethod) && brew.stages?.length) {
    rows.push({ key: 'stages', label: 'Brew Stages', stages: stageRows(brew) });
  }
  return rows;
}

/** Which recipe value a suggestion's parameter name refers to. */
function paramKeyFor(parameter: string, method: BrewMethod): ParamKey | null {
  const p = parameter.toLowerCase();
  if (/grind/.test(p)) return 'grind';
  if (/temp/.test(p)) return 'temp';
  if (/dos(e|age)|\bin\b/.test(p)) return 'dose';
  if (/steep/.test(p) || (method === 'immersion' && /time/.test(p))) return 'steep';
  if (/stage|pour|bloom/.test(p)) return 'stages';
  if (/ratio|final|yield|weight|water|out\b|output/.test(p)) return 'final';
  return null;
}

/** New value from the model's newValue field, or from "... to X" in the action for older guidance. */
function newValueFor(s: AISuggestionsData['suggestions'][number]): string | null {
  if (typeof s.newValue === 'string') return s.newValue.trim() || null;
  const m = s.action.match(/\bto\s+(?:about\s+|around\s+|~\s*)?([0-9]+(?:\.[0-9]+)?(?:\s*[–-]\s*[0-9]+(?:\.[0-9]+)?)?)\s*(g|grams|°F|F\b|s\b|seconds|clicks)?/i);
  return m ? m[1].replace(/\s+/g, '') : null;
}

const num = (v: string): number | null => {
  const n = parseFloat(v.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && /^[~\s]*[0-9.]+\s*[a-z°]*$/i.test(v.trim()) ? n : null;
};

function formatNew(key: ParamKey, raw: string): string {
  const n = num(raw);
  if (n === null) return raw;
  if (key === 'dose' || key === 'final') return `${n}g`;
  if (key === 'temp') return `${n}°F`;
  if (key === 'steep') return raw.match(/[ms]/) ? raw : formatSeconds(n);
  return raw;
}

interface Change {
  key: ParamKey | null;
  label: string;
  from?: string;
  to?: string;
  /** Values the change moves too, shown with their new values only. */
  knock: RecipeRow[];
}

function buildChange(s: AISuggestionsData['suggestions'][number], baseline: Brew | null | undefined): Change {
  const key = baseline ? paramKeyFor(s.parameter, baseline.brewMethod) : null;
  const rows = baseline ? recipeRows(baseline) : [];
  const row = rows.find((r) => r.key === key);
  const label = row?.label ?? sentence(s.parameter).replace(/\.$/, '');
  const raw = newValueFor(s);
  const change: Change = { key, label, knock: [] };
  if (!baseline || !key || !row || key === 'stages' || key === 'ratio') return change;

  change.from = row.value;
  if (raw) change.to = formatNew(key, raw);

  // Values that follow by arithmetic from a new final weight or dose
  const n = raw ? num(raw) : null;
  if (n !== null && key === 'final') {
    if (baseline.dosage) change.knock.push({ key: 'ratio', label: 'Brew Ratio', value: formatRatio(n, baseline.dosage) });
    const stages = baseline.stages ?? [];
    if (supportsStages(baseline.brewMethod) && stages.length && stages[stages.length - 1].endWeight === baseline.finalWeight) {
      change.knock.push({ key: 'stages', label: 'Brew Stages', stages: stageRows(baseline, n) });
    }
  }
  if (n !== null && key === 'dose' && baseline.finalWeight) {
    change.knock.push({ key: 'ratio', label: 'Brew Ratio', value: formatRatio(baseline.finalWeight, n) });
  }
  return change;
}

const HOLD_ACTION = /^(repeat|keep|hold|stick with|brew (it|this|the same)|use the same|no change)/i;

/**
 * Form values the recommended change sets, for New Brew's Apply button. Only settings New Brew prefills from the
 * baseline (grind, dose, water temperature); final weight, times and stages are measured while brewing, so a change
 * to those gets no button. Null when there's nothing to fill in.
 */
export type RecommendedValues = Partial<Record<'grind' | 'dose' | 'temp', string>>;

export function recommendedValues(suggestions: GuidanceData | null | undefined, baseline: Brew | null | undefined): RecommendedValues | null {
  if (!suggestions || typeof suggestions === 'string' || !('suggestions' in suggestions) || !baseline) return null;
  const s = suggestions.suggestions?.[0];
  if (!s || s.newValue === '' || HOLD_ACTION.test(s.action.trim()) || baseline.quality === 3) return null;
  const change = buildChange(s, baseline);
  const raw = newValueFor(s);
  if (!change.to || !raw || !change.key) return null;
  const n = num(raw);
  switch (change.key) {
    case 'grind': return { grind: raw.replace(/\s*clicks?$/i, '').trim() };
    case 'dose': return n === null ? null : { dose: String(n) };
    case 'temp': return n === null ? null : { temp: String(n) };
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function ValueRow({ row, bordered = true, compact = false }: { row: RecipeRow; bordered?: boolean; compact?: boolean }) {
  const pad = compact ? { paddingTop: 8, paddingBottom: 8 } : undefined;
  if (row.stages) {
    return (
      <div className={`${compact ? '' : 'py-2.5'} ${bordered ? 'border-b border-gray-100 last:border-0' : ''}`} style={pad}>
        <p className="text-sm text-gray-500" style={{ marginBottom: 6 }}>{row.label}</p>
        {row.stages.map(([label, time, weight]) => (
          <div key={label} className="grid gap-3 py-1 text-sm text-gray-900" style={{ gridTemplateColumns: '4.5rem 1fr auto', fontVariantNumeric: 'tabular-nums' }}>
            <span className="text-gray-500">{label}</span>
            <span>{time}</span>
            <span className="text-right">{weight}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={`flex items-center justify-between gap-3 ${compact ? '' : 'py-2.5'} ${bordered ? 'border-b border-gray-100 last:border-0' : ''}`} style={pad}>
      <span className="text-sm text-gray-500">{row.label}</span>
      <span className="text-sm text-gray-900 text-right" style={{ fontVariantNumeric: 'tabular-nums' }}>{row.value}</span>
    </div>
  );
}

function Headline({ children }: { children: ReactNode }) {
  return <p className="text-gray-900" style={{ fontSize: 15, lineHeight: '22px', fontWeight: 'var(--font-weight-medium)' }}>{children}</p>;
}

function Summary({ text, onRate, rateLabel = 'Rate your last brew', color = 'text-gray-900' }: { text: string; onRate?: () => void; rateLabel?: string; color?: string }) {
  const [hover, setHover] = useState(false);
  return (
    <p className={`text-sm ${color}`}>
      {text}
      {onRate && (
        <>
          {' '}
          <button
            type="button"
            onClick={onRate}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            className="underline transition-colors"
            style={{ font: 'inherit', color: 'inherit', cursor: 'pointer', textUnderlineOffset: '2px', textDecorationColor: hover ? '#111827' : '#d1d5db' }}
          >
            {rateLabel}
          </button>{' '}
          to get guidance based on it.
        </>
      )}
    </p>
  );
}

/** What to notice in the next cup, then why. */
function Explanation({ s, layout }: { s: AISuggestionsData['suggestions'][number]; layout: ExplanationStyle }) {
  const reasons = (s.reasons ?? []).map((r) => r.trim()).filter(Boolean);
  const expect = s.expect?.trim();
  const text = s.explanation?.trim() || sentence(s.effect);
  const fullStop = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);

  // Expect line, then 1-3 reason bullets (needs the expect/reasons fields)
  if (layout === 'expect-bullets' && expect && reasons.length) {
    return (
      <div className="text-sm" style={{ marginTop: 6 }}>
        <p className="text-gray-900">{fullStop(expect)}</p>
        <ul className="text-gray-600" style={{ marginTop: 4, paddingLeft: 18, listStyle: 'disc' }}>
          {reasons.map((r) => <li key={r} style={{ marginTop: 2 }}>{sentence(r).replace(/\.$/, '')}</li>)}
        </ul>
      </div>
    );
  }

  // Default: what to notice, then the reasons, as short sentences
  if (layout === 'sentences') {
    // The model's two-sentence narrative; guidance from the last few hours may have expect/reasons instead
    const body = s.explanation?.trim()
      || (expect && reasons.length ? [expect, ...reasons].map((t) => fullStop(sentence(t).replace(/\.$/, ''))).join(' ') : sentence(s.effect));
    return <p className="text-sm text-gray-900" style={{ marginTop: 9 }}>{body}</p>;
  }
  const parts = text.match(/[^.!?]+[.!?]+(?=\s|$)/g)?.map((p) => p.trim()) ?? [text];
  if (parts.length < 2) {
    return <p className="text-sm text-gray-900" style={{ marginTop: 6 }}>{text}</p>;
  }
  const [first, ...why] = parts;
  if (layout === 'labels') {
    return (
      <div className="text-sm" style={{ marginTop: 6 }}>
        <p className="text-gray-600"><span className="text-gray-500">Expect: </span>{first.replace(/^Expect\s+/i, '').replace(/^./, (c) => c.toUpperCase())}</p>
        <p className="text-gray-600" style={{ marginTop: 2 }}><span className="text-gray-500">Why: </span>{why.join(' ')}</p>
      </div>
    );
  }
  return (
    <ul className="text-sm text-gray-600" style={{ marginTop: 6, paddingLeft: 18, listStyle: 'disc' }}>
      <li>{first}</li>
      <li style={{ marginTop: 2 }}>{why.join(' ')}</li>
    </ul>
  );
}

function SectionLabel({ text, variant }: { text: string; variant: 'sentence' | 'caps' }) {
  if (variant === 'caps') {
    return <p className="text-xs text-gray-500 uppercase" style={{ marginBottom: 6, letterSpacing: '0.05em', fontWeight: 'var(--font-weight-medium)' }}>{text}</p>;
  }
  return <p className="text-sm text-gray-500" style={{ marginBottom: 6 }}>{text}</p>;
}

function ApplyControl({ applied, onApply, onUndo, full = false }: { applied: boolean; onApply: () => void; onUndo?: () => void; full?: boolean }) {
  if (applied) {
    return (
      <span className={`flex items-center gap-1.5 text-sm text-gray-500 ${full ? 'justify-center' : ''}`} style={{ height: 32 }}>
        <Check className="w-4 h-4" />
        Applied to the recipe below
        {onUndo && (
          <>
            <span aria-hidden>·</span>
            <button type="button" className="text-gray-900 text-link" onClick={onUndo}>Undo</button>
          </>
        )}
      </span>
    );
  }
  return (
    <Button type="button" variant="outline" size="sm" className={`cursor-pointer bg-white ${full ? 'w-full' : ''}`} onClick={onApply}>
      Apply to recipe
    </Button>
  );
}

function RestOfRecipe({ rows }: { rows: RecipeRow[] }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  if (!rows.length) return null;
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        className="w-full flex items-center justify-between gap-3 pt-1 text-sm text-left"
        style={{ cursor: 'pointer' }}
        aria-expanded={open}
      >
        <span className="text-gray-500">Rest of the recipe stays the same</span>
        {/* Same as the app's other text links: text and arrow change color together (gray-500 → gray-900) */}
        <span className={`flex items-center gap-0.5 flex-none transition-colors ${hover ? 'text-gray-900' : 'text-gray-500'}`}>
          {open ? 'Hide' : 'Show'}
          <Chevron className="w-4 h-4" />
        </span>
      </button>
      {open && (
        <div style={{ marginTop: 4 }}>
          {rows.map((r) => <ValueRow key={r.key} row={r} compact />)}
        </div>
      )}
    </div>
  );
}

function FullRecipe({ rows }: { rows: RecipeRow[] }) {
  if (!rows.length) return null;
  return <div>{rows.map((r) => <ValueRow key={r.key} row={r} />)}</div>;
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

const DIALED_SUMMARY = 'Your last cup had excellent balance and extraction. No changes needed.';

const FIRST_BREW_LABELS: Record<string, string> = {
  'Brew Time': 'Extraction Time',
  'Final Weight/Ratio': 'Final Weight',
  'Pour Structure': 'Brew Stages',
};

interface DialInGuidanceCardProps {
  suggestions: GuidanceData;
  /** The brew this guidance improves on (the baseline in New Brew; the brew itself in brew detail). */
  baseline?: Brew | null;
  /** Shown as a "Rate your last brew" link when the baseline isn't rated. */
  onRateBaseline?: () => void;
  /** Link text; brew detail uses "Rate this brew". */
  rateLabel?: string;
  /** Heading above the change box; "Recommended change" by default. */
  changeHeading?: ChangeHeading;
  /** How what-to-expect and why are laid out (design options). */
  explanationStyle?: ExplanationStyle;
  /** Section labels ("Recommended change", "Recipe"): gray sentence case, or small gray caps. */
  labelStyle?: 'sentence' | 'caps';
  /** Label the full recipe on repeat, dialed-in and first-brew cards. */
  recipeLabel?: boolean;
  /** How strongly the change stands out. Default: dark summary, gray "Recommended change" label, dark setting name in the gray box. */
  emphasis?: Emphasis;
  /** New Brew: fill the form with the recommended values. Shows an Apply button when set. */
  onApply?: () => void;
  /** The recommended values are in the form; shows "Applied" with Undo. */
  applied?: boolean;
  onUndoApply?: () => void;
  /** Where the Apply button sits (design options). */
  applyPlacement?: 'inside' | 'inside-left' | 'below';
}

/** How strongly the recommended change stands out from the summary (design options). */
export type Emphasis = 'current' | 'header' | 'header-label' | 'white-box' | 'tint' | 'no-box' | 'swap' | 'soft';

const EMPHASIS: Record<Emphasis, { summary: string; heading: string; headingWeight?: string; label: string; box: string; boxStyle?: Record<string, string> }> = {
  current: { summary: 'text-gray-700', heading: 'text-gray-500', label: 'text-gray-500', box: 'border-gray-200 bg-gray-50' },
  header: { summary: 'text-gray-600', heading: 'text-gray-900', headingWeight: 'var(--font-weight-medium)', label: 'text-gray-500', box: 'border-gray-200 bg-gray-50' },
  'header-label': { summary: 'text-gray-500', heading: 'text-gray-900', label: 'text-gray-900', box: 'border-gray-200 bg-gray-50' },
  'white-box': { summary: 'text-gray-600', heading: 'text-gray-900', headingWeight: 'var(--font-weight-medium)', label: 'text-gray-900', box: 'border-gray-300 bg-white' },
  swap: { summary: 'text-gray-900', heading: 'text-gray-500', label: 'text-gray-900', box: 'border-gray-200 bg-gray-50' },
  soft: { summary: 'text-gray-700', heading: 'text-gray-500', label: 'text-gray-900', box: 'border-gray-200 bg-gray-50' },
  'no-box': { summary: 'text-gray-600', heading: 'text-gray-900', headingWeight: 'var(--font-weight-medium)', label: 'text-gray-900', box: '', boxStyle: { padding: '0' } },
  tint: { summary: 'text-gray-600', heading: 'text-gray-900', headingWeight: 'var(--font-weight-medium)', label: 'text-gray-900', box: '', boxStyle: { background: '#FFFBEB', borderColor: '#FBE3A6', borderWidth: '1px', borderStyle: 'solid' } },
};

export type ExplanationStyle = 'sentences' | 'labels' | 'bullets' | 'expect-bullets';

export type ChangeHeading =
  | { style: 'none' }
  | { style: 'label' | 'caps' | 'inside'; text: string }
  | { style: 'headline' };

export function DialInGuidanceCard({ suggestions, baseline, onRateBaseline, rateLabel, changeHeading = { style: 'label', text: 'Recommended change' }, explanationStyle = 'sentences', emphasis = 'swap', labelStyle = 'sentence', recipeLabel = false, onApply, applied = false, onUndoApply, applyPlacement = 'inside-left' }: DialInGuidanceCardProps) {
  const em = EMPHASIS[emphasis];
  // Excellent baseline: the server answers "dialed in" without a model call
  if (typeof suggestions === 'string') {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <Headline>Repeat this recipe</Headline>
          <Summary text={/dialed in/i.test(suggestions) ? DIALED_SUMMARY : suggestions} />
        </div>
        {baseline && <div>{recipeLabel && <SectionLabel text="Recipe" variant={labelStyle} />}<FullRecipe rows={recipeRows(baseline)} /></div>}
      </div>
    );
  }

  // First brew of this coffee on this method
  if ('introduction' in suggestions) {
    const data = suggestions as FirstTimeSuggestionsData;
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <Headline>Start with this recipe</Headline>
          {data.introduction && <Summary text={data.introduction} />}
        </div>
        <div>
          {recipeLabel && <SectionLabel text="Recipe" variant={labelStyle} />}
          {data.parameters?.map((p) => {
            const label = FIRST_BREW_LABELS[p.name] ?? p.name;
            const long = p.recommendation.length > 28;
            return (
              <div key={p.name} className="py-2.5 border-b border-gray-100 last:border-0">
                {long ? (
                  <>
                    <p className="text-sm text-gray-500">{label}</p>
                    <p className="text-sm text-gray-900 mt-0.5">{sentence(p.recommendation)}</p>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-gray-500">{label}</span>
                    <span className="text-sm text-gray-900 text-right" style={{ fontVariantNumeric: 'tabular-nums' }}>{p.recommendation}</span>
                  </div>
                )}
                {p.explanation && (
                  <p className="text-sm text-gray-500 mt-0.5">
                    {label === 'Extraction Time' ? 'Aim for this window. ' : ''}{sentence(p.explanation)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const data = suggestions as AISuggestionsData;
  const s = data.suggestions?.[0];
  const heading = changeHeading;
  const unrated = !!baseline && !baseline.quality;
  const onRate = unrated ? onRateBaseline : undefined;

  if (!s) {
    return <Summary text={data.summary} onRate={onRate} rateLabel={rateLabel} />;
  }

  const isHold = s.newValue === '' || HOLD_ACTION.test(s.action.trim()) || baseline?.quality === 3;

  // Hold: repeat the recipe, so show it whole and highlight nothing
  if (isHold) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <Headline>Repeat this recipe</Headline>
          <Summary text={data.summary} onRate={onRate} rateLabel={rateLabel} />
        </div>
        {baseline && <div>{recipeLabel && <SectionLabel text="Recipe" variant={labelStyle} />}<FullRecipe rows={recipeRows(baseline)} /></div>}
      </div>
    );
  }

  const change = buildChange(s, baseline);
  const moved = new Set<ParamKey>([...(change.key ? [change.key] : []), ...change.knock.map((k) => k.key)]);
  const rest = baseline ? recipeRows(baseline).filter((r) => !moved.has(r.key)) : [];

  return (
    <div className="space-y-4">
      {/* What happened, then the change (with the values that move because of it), then what stays */}
      <Summary text={data.summary} onRate={onRate} rateLabel={rateLabel} color={em.summary} />

      <div>
      {heading.style === 'label' && (labelStyle === 'caps'
        ? <SectionLabel text={heading.text} variant="caps" />
        : <p className={`text-sm ${em.heading}`} style={{ marginBottom: 6, fontWeight: em.headingWeight }}>{heading.text}</p>)}
      {changeHeading.style === 'caps' && <p className="text-xs text-gray-500 uppercase" style={{ marginBottom: 6, letterSpacing: '0.04em', fontWeight: 'var(--font-weight-medium)' }}>{changeHeading.text}</p>}
      {changeHeading.style === 'headline' && <div style={{ marginBottom: 8 }}><Headline>{sentence(s.label || s.action).replace(/\.$/, '')}</Headline></div>}
      <div className={`rounded-lg ${em.box ? `border ${em.box}` : ''} ${emphasis === 'no-box' ? '' : 'px-3 py-2.5'}`} style={em.boxStyle}>
        {changeHeading.style === 'inside' && <p className="text-xs text-gray-500 uppercase" style={{ marginBottom: 6, letterSpacing: '0.04em', fontWeight: 'var(--font-weight-medium)' }}>{changeHeading.text}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className={`text-sm ${em.label}`}>{change.label}</span>
          {change.to && (
            <span className="flex items-center gap-1.5 text-sm flex-none" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {change.from && (
                <>
                  <span className="text-gray-500">{change.from}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-gray-500" />
                </>
              )}
              <span className="text-gray-900" style={{ fontWeight: 'var(--font-weight-medium)' }}>{change.to}</span>
            </span>
          )}
        </div>
        {!change.to && (
          <p className="text-sm text-gray-900" style={{ marginTop: 4, fontWeight: 'var(--font-weight-medium)' }}>{sentence(s.action)}</p>
        )}
        {change.knock.length > 0 && (
          <div className="mt-2 border-t border-gray-200">
            {change.knock.map((r) => <ValueRow key={r.key} row={r} bordered={false} />)}
          </div>
        )}
        <Explanation s={s} layout={explanationStyle} />
        {onApply && change.to && applyPlacement !== 'below' && (
          <div className={`flex ${applyPlacement === 'inside-left' ? 'justify-start' : 'justify-end'}`} style={{ marginTop: 10 }}>
            <ApplyControl applied={applied} onApply={onApply} onUndo={onUndoApply} />
          </div>
        )}
      </div>
      {onApply && change.to && applyPlacement === 'below' && (
        <div style={{ marginTop: 8 }}>
          <ApplyControl applied={applied} onApply={onApply} onUndo={onUndoApply} full />
        </div>
      )}
      </div>

      <RestOfRecipe rows={rest} />
    </div>
  );
}
