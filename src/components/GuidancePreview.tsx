// Dev-only preview of Dial-In Guidance in every state, at /?guidance-preview.
// Uses the real card and trend badge with sample brews, so changes can be checked without signing in.
import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Brew } from '../types';
import { DialInGuidanceCard, type ChangeHeading, type Emphasis, type ExplanationStyle, type GuidanceData } from './DialInGuidance';
import { TrendBadge, guidanceTrend } from './TrendBadge';

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 15)).toISOString();

const base: Brew = {
  id: 'b4', coffeeId: 'c1', coffeeName: 'Kiambu', roaster: 'Sey', brewMethod: 'pour over',
  grindSetting: '24', dosage: 15, brewTime: 155, finalWeight: 250, quality: 2, waterTemp: 205,
  coffeeTemperature: 'room-temperature', userId: 'u1', userName: 'You', createdAt: day(18), timezoneOffset: 360,
  tastingNotes: 'sour, thin',
  stages: [{ endTime: 45, endWeight: 45 }, { endTime: 75, endWeight: 150 }, { endTime: 105, endWeight: 250 }],
};
const history: Brew[] = [
  { ...base, id: 'b1', quality: 1, createdAt: day(12) },
  { ...base, id: 'b2', quality: 1, createdAt: day(14) },
  { ...base, id: 'b3', quality: 2, createdAt: day(16) },
];

const SUMMARY = 'This cup rated Decent but tasted sour and thin, and drained in 2:35, faster than the 3:00 your best cups of this coffee took.';

interface Case {
  label: string;
  baseline: Brew | null;
  data: GuidanceData;
  /** The coffee's brews, oldest first (real samples); sample cases use the shared history. */
  history?: Brew[];
}

const cases: Case[] = [
  {
    label: 'Needs improvement · grind change',
    baseline: base,
    data: {
      summary: SUMMARY, primaryIssue: 'under-extracted due to fast flow',
      suggestions: [{
        parameter: 'Grind Setting', action: 'Grind finer to 22', newValue: '22', confidence: 'Medium',
        effect: 'This should slow the drawdown to about 3m 05s and add the sweetness that was missing',
        reasoning: 'Sour, thin and fast all point to under-extraction, and your best cups of this coffee used a finer setting',
        explanation: 'Sweeter and less sour, with the drawdown near 3m 05s. Your best cups of this coffee used a finer grind, so going back toward it should fix the fast, thin cup.',
      }],
    },
  },
  {
    label: 'Needs improvement · final weight (knock-on values)',
    baseline: base,
    data: {
      summary: SUMMARY, primaryIssue: 'weak cup from a long ratio',
      suggestions: [{
        parameter: 'Final Weight', action: 'Use less water, 235g instead of 250g', newValue: '235g', confidence: 'Low',
        effect: 'A stronger ratio should make the cup fuller and less thin',
        reasoning: 'Thin was the main note, and your best cups of this coffee ran a little stronger',
      }],
    },
  },
  {
    label: 'Older guidance · value read from the action text',
    baseline: base,
    data: {
      summary: SUMMARY, primaryIssue: 'under-extracted due to fast flow',
      suggestions: [{
        parameter: 'Water Temperature', action: 'Raise the water from 205°F to 208°F', confidence: 'Medium',
        effect: 'This should pull more sweetness without changing the drawdown much',
        reasoning: 'If you\'d rather keep the grind, temperature is the next lever for a sour cup',
      }],
    },
  },
  {
    label: 'Repeat recipe',
    baseline: { ...base, quality: 1, tastingNotes: 'flat' },
    data: {
      summary: 'This cup rated Bad, but the same recipe made two Decent cups before and your notes don\'t name a new problem. One off cup is more likely a pouring slip than the recipe.',
      primaryIssue: 'one-off execution miss',
      suggestions: [{
        parameter: 'None', action: 'Repeat the baseline settings', newValue: '', confidence: 'Medium',
        effect: 'This should bring back a Decent cup', reasoning: 'The same settings made two Decent cups before',
      }],
    },
  },
  {
    label: 'Last brew not rated',
    baseline: { ...base, quality: undefined },
    data: {
      summary: 'Your last brew wasn\'t rated, so this goes back to your most recent Decent cup.',
      primaryIssue: 'unrated baseline',
      suggestions: [{
        parameter: 'Grind Setting', action: 'Go back to a grind of 22', newValue: '22', confidence: 'Medium',
        effect: 'This should bring back the sweetness of your last Decent cup',
        reasoning: 'Grind is the one setting that differs from that cup',
      }],
    },
  },
  {
    label: 'Dialed in',
    baseline: { ...base, quality: 3, grindSetting: '22', brewTime: 185 },
    data: 'The baseline brew shows excellent balance and extraction. No adjustments are recommended — this recipe is dialed in.',
  },
  {
    label: 'First brew',
    baseline: null,
    data: {
      introduction: 'A washed Kenya with blackcurrant and bright acidity. This recipe aims for a sweet, juicy cup without sharpness.',
      parameters: [
        { name: 'Grind Setting', recommendation: '24', explanation: 'A medium setting for a V60, a touch finer for a light washed coffee' },
        { name: 'Dosage', recommendation: '15g', explanation: 'Your usual V60 dose, so cups are easy to compare' },
        { name: 'Water Temperature', recommendation: '205°F', explanation: 'Near boiling to pull sweetness from a light roast' },
        { name: 'Brew Time', recommendation: '2m 45s–3m 15s', explanation: 'Most of your good V60 cups finished in this window' },
        { name: 'Final Weight/Ratio', recommendation: '250g (1:16.7)', explanation: 'Keeps the blackcurrant clear without tasting thin' },
        { name: 'Pour Structure', recommendation: 'Bloom with 45g for 45 seconds, then pour to 150g by 1:15 and to 250g by 1:45', explanation: 'Even pours keep the bed flat and the drawdown steady' },
      ],
      note: 'Adjust grind first, then the ratio.',
    },
  },
];

const confOf = (d: GuidanceData) =>
  typeof d !== 'string' && 'suggestions' in d ? d.suggestions[0]?.confidence : undefined;

function NewBrewBox({ c, heading, layout, emphasis, labels }: { c: Case; heading?: ChangeHeading; layout?: ExplanationStyle; emphasis?: Emphasis; labels?: { labelStyle: 'sentence' | 'caps'; recipeLabel: boolean } }) {
  const all = c.history ?? (c.baseline ? [...history, c.baseline] : history);
  const trend = guidanceTrend(all, c.baseline, confOf(c.data));
  return (
    <div className="rounded-lg overflow-hidden bg-white" style={{ border: '1px solid #FFD98A' }}>
      <div className="flex items-center gap-2 px-3 py-2.5" style={{ backgroundColor: '#FFF2CC' }}>
        <span className="flex-shrink-0 leading-none">🧭</span>
        <p className="text-sm text-gray-900 font-medium flex-1 text-left">Dial-In Guidance</p>
        {trend && <TrendBadge trend={trend} />}
        <ChevronDown className="w-4 h-4 text-gray-900 rotate-180" />
      </div>
      <div className="px-3 pt-3 pb-2.5" style={{ borderTop: '1px solid #FFD98A' }}>
        <DialInGuidanceCard suggestions={c.data} baseline={c.baseline} onRateBaseline={() => alert('Opens the last brew to rate it')} changeHeading={heading} explanationStyle={layout} emphasis={emphasis} {...labels} />
      </div>
    </div>
  );
}

function DetailSection({ c }: { c: Case }) {
  if (!c.baseline) return <p className="text-sm text-gray-500">First-brew guidance only appears in the new brew form.</p>;
  const all = c.history ?? [...history, c.baseline];
  const trend = guidanceTrend(all, c.baseline, confOf(c.data));
  return (
    <div className="bg-white rounded-lg p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-gray-900 mb-0" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Next Brew: Dial-In Guidance</h3>
        {trend && <TrendBadge trend={trend} />}
      </div>
      <DialInGuidanceCard suggestions={c.data} baseline={c.baseline} onRateBaseline={() => alert('Opens this brew to rate it')} rateLabel="Rate this brew" />
    </div>
  );
}

function CaseRow({ c }: { c: Case }) {
  return (
    <section data-case={c.label}>
      <h2 className="text-sm text-gray-700 mb-3 uppercase tracking-wide" style={{ fontWeight: 'var(--font-weight-medium)' }}>{c.label}</h2>
      <div className="flex flex-wrap gap-6 items-start">
        <div style={{ width: 358 }}>
          <p className="text-xs text-gray-500" style={{ marginBottom: 6 }}>New brew · mobile</p>
          <NewBrewBox c={c} />
        </div>
        <div style={{ width: 560 }}>
          <p className="text-xs text-gray-500" style={{ marginBottom: 6 }}>New brew · desktop</p>
          <NewBrewBox c={c} />
        </div>
        <div style={{ width: 560 }}>
          <p className="text-xs text-gray-500" style={{ marginBottom: 6 }}>Brew detail</p>
          <DetailSection c={c} />
        </div>
      </div>
    </section>
  );
}

const HEADINGS: Array<[string, ChangeHeading, string]> = [
  ['A · No heading', { style: 'none' }, 'The box speaks for itself: setting, old → new.'],
  ['B · "Recommended change" label (current)', { style: 'label', text: 'Recommended change' }, 'Same gray sentence case as "Brew Stages" and other labels in the app.'],
  ['C · "Recommended change" caps', { style: 'caps', text: 'Recommended change' }, 'Small caps, like the roaster line on timeline cards. Reads more like a section.'],
  ['D · Caps inside the box', { style: 'inside', text: 'Recommended change' }, "The label belongs to the box, so it doesn't add a line between sections."],
  ['E · "For your next brew" label', { style: 'label', text: 'For your next brew' }, 'Says when to make the change rather than what it is.'],
  ['F · Change as a headline', { style: 'headline' }, 'The model\'s short phrase ("Raise water temperature") above the box.'],
];

function HeadingOptions({ c }: { c: Case | undefined }) {
  if (!c) return <p className="text-sm text-gray-500">Loading the first real sample (run scripts/sample-guidance-text.mjs if this stays empty)…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Heading for the change</h1>
      <p className="text-sm text-gray-600 mb-6">{c.label.replace(/^Real · /, '')}. New brew form, mobile width.</p>
      <div className="flex flex-wrap gap-6 items-start">
        {HEADINGS.map(([label, h, note]) => (
          <div key={label} style={{ width: 358 }}>
            <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
            <p className="text-xs text-gray-500" style={{ marginBottom: 8, minHeight: 32 }}>{note}</p>
            <NewBrewBox c={c} heading={h} />
          </div>
        ))}
      </div>
    </div>
  );
}

const LAYOUTS: Array<[ExplanationStyle, string, string]> = [
  ['sentences', 'A · Two short sentences (current)', 'What to taste, then one reason.'],
  ['labels', 'B · Expect / Why lines', 'Each point labelled, so it scans without reading it all.'],
  ['expect-bullets', 'C · Expect, then 1-3 reasons', 'What to notice, then the reasons as short bullets, strongest first.'],
];

function ExplanationOptions({ samples }: { samples: Case[] }) {
  const picks = samples.filter((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue).slice(0, 3);
  if (!picks.length) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>What to expect and why</h1>
      <p className="text-sm text-gray-600 mb-6">Real guidance, New brew form, mobile width.</p>
      {picks.map((c) => (
        <div key={c.label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{c.label.replace(/^Real · /, '')}</p>
          <div className="flex flex-wrap gap-6 items-start" style={{ maxWidth: 1180 }}>
            {LAYOUTS.map(([layout, label, note]) => (
              <div key={layout} style={{ width: 358 }}>
                <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
                <p className="text-xs text-gray-500" style={{ marginBottom: 8 }}>{note}</p>
                <NewBrewBox c={c} layout={layout} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const EMPHASES: Array<[Emphasis, string, string]> = [
  ['current', 'A · Previous', 'Summary is the darkest text; "Recommended change" and the setting are light gray.'],
  ['header', 'B · Dark section header', '"Recommended change" in dark medium weight; the summary steps back to gray-600.'],
  ['header-label', 'C · Header + dark setting name (current)', 'Like B, and the setting name in the box is dark too, so the whole change reads first.'],
  ['white-box', 'D · White box, stronger border', 'Like C, with a white box and a darker border so it lifts off the card.'],
  ['tint', 'E · Warm tint', 'Like C, with a pale amber box that ties to the Dial-In Guidance bar.'],
];

const BOX_OPTIONS: Array<[Emphasis, string, string]> = [
  ['header-label', 'C · With the box', 'Header, dark setting name, gray box.'],
  ['no-box', 'C · No box', 'Header and dark setting name only; the "Rest of the recipe" divider ends the section.'],
];

const SWAP_OPTIONS: Array<[Emphasis, string, string]> = [
  ['header-label', 'A · Previous', 'Gray summary, black "Recommended change".'],
  ['swap', 'B · Dark summary, gray label (current)', 'Summary is read, so it\'s dark; "Recommended change" is a label, gray like "Brew Stages". The box carries the attention.'],
  ['soft', 'C · Softer summary, gray label', 'Like B, with the summary a step lighter (gray-700) so the box leads a little more.'],
];

const LABEL_OPTIONS: Array<[string, { labelStyle: 'sentence' | 'caps'; recipeLabel: boolean }, string]> = [
  ['A · Current', { labelStyle: 'sentence', recipeLabel: false }, 'Gray sentence-case "Recommended change"; full recipes have no label.'],
  ['B · Sentence labels + "Recipe"', { labelStyle: 'sentence', recipeLabel: true }, 'Same label style, and full recipes get a "Recipe" label too.'],
  ['C · Caps labels + "Recipe"', { labelStyle: 'caps', recipeLabel: true }, 'Small gray caps, as in the mockups, for "Recommended change" and "Recipe".'],
];

function LabelOptions({ samples }: { samples: Case[] }) {
  const improve = samples.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue);
  const hold = cases.find((c) => c.label === 'Repeat recipe');
  const first = cases.find((c) => c.label === 'First brew');
  const rows = [improve, hold, first].filter(Boolean) as Case[];
  if (!improve) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Section labels</h1>
      <p className="text-sm text-gray-600 mb-6">New brew form, mobile width. Improvement guidance is real; repeat and first brew use sample brews.</p>
      <div className="flex gap-6 items-start" style={{ marginBottom: 12 }}>
        {LABEL_OPTIONS.map(([label, , note]) => (
          <div key={label} style={{ width: 358 }}>
            <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
            <p className="text-xs text-gray-500" style={{ minHeight: 32 }}>{note}</p>
          </div>
        ))}
      </div>
      {rows.map((c) => (
        <div key={c.label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{c.label.replace(/^Real · /, '')}</p>
          <div className="flex gap-6 items-start">
            {LABEL_OPTIONS.map(([label, opts]) => (
              <div key={label} style={{ width: 358 }}><NewBrewBox c={c} labels={opts} /></div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SwapOptions({ samples }: { samples: Case[] }) {
  const picks = samples.filter((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue).slice(0, 2);
  if (!picks.length) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Summary and heading colors</h1>
      <p className="text-sm text-gray-600 mb-6">Real guidance, New brew form, desktop width.</p>
      {picks.map((c) => (
        <div key={c.label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{c.label.replace(/^Real · /, '')}</p>
          <div className="flex flex-wrap gap-6 items-start">
            {SWAP_OPTIONS.map(([e, label, note]) => (
              <div key={e} style={{ width: 470 }}>
                <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
                <p className="text-xs text-gray-500" style={{ marginBottom: 8, minHeight: 32 }}>{note}</p>
                <NewBrewBox c={c} emphasis={e} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BoxOptions({ samples }: { samples: Case[] }) {
  const changes = samples.filter((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue);
  const temp = changes.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && /temp/i.test(r.data.suggestions[0].parameter));
  const knock = changes.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && /weight|yield/i.test(r.data.suggestions[0].parameter) && r.baseline?.brewMethod === 'pour over')
    ?? changes.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && /weight|yield/i.test(r.data.suggestions[0].parameter));
  const picks = [temp, knock].filter(Boolean) as Case[];
  if (!picks.length) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Box or no box</h1>
      <p className="text-sm text-gray-600 mb-6">Real guidance, New brew form. Desktop and mobile widths.</p>
      {picks.map((c) => (
        <div key={c.label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{c.label.replace(/^Real · /, '')}</p>
          <div className="flex flex-wrap gap-6 items-start">
            {BOX_OPTIONS.flatMap(([e, label, note]) => [470, 358].map((w) => (
              <div key={`${e}-${w}`} style={{ width: w }}>
                <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}{w === 358 ? ' · mobile' : ''}</p>
                <p className="text-xs text-gray-500" style={{ marginBottom: 8, minHeight: 32 }}>{note}</p>
                <NewBrewBox c={c} emphasis={e} />
              </div>
            )))}
          </div>
        </div>
      ))}
    </div>
  );
}

function EmphasisOptions({ samples }: { samples: Case[] }) {
  const picks = samples.filter((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue).slice(0, 2);
  if (!picks.length) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Drawing attention to the recommended change</h1>
      <p className="text-sm text-gray-600 mb-6">Real guidance, New brew form, desktop width.</p>
      {picks.map((c) => (
        <div key={c.label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{c.label.replace(/^Real · /, '')}</p>
          <div className="flex flex-wrap gap-6 items-start">
            {EMPHASES.map(([e, label, note]) => (
              <div key={e} style={{ width: 470 }}>
                <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
                <p className="text-xs text-gray-500" style={{ marginBottom: 8, minHeight: 32 }}>{note}</p>
                <NewBrewBox c={c} emphasis={e} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function GuidancePreview() {
  // Real guidance from scripts/sample-guidance-text.mjs, when it has been run
  const [real, setReal] = useState<Case[]>([]);
  useEffect(() => {
    fetch('/tmp/guidance-samples.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Case[]) => setReal(rows.map((r) => ({ ...r, label: `Real · ${r.label}` }))))
      .catch(() => setReal([]));
  }, []);
  const show = new URLSearchParams(location.search).get('guidance-preview');
  if (show === 'labels') {
    return <div className="min-h-screen bg-gray-100 p-6"><LabelOptions samples={real} /></div>;
  }
  if (show === 'colors') {
    return <div className="min-h-screen bg-gray-100 p-6"><SwapOptions samples={real} /></div>;
  }
  if (show === 'box') {
    return <div className="min-h-screen bg-gray-100 p-6"><BoxOptions samples={real} /></div>;
  }
  if (show === 'emphasis') {
    return <div className="min-h-screen bg-gray-100 p-6"><EmphasisOptions samples={real} /></div>;
  }
  if (show === 'why') {
    return <div className="min-h-screen bg-gray-100 p-6"><ExplanationOptions samples={real} /></div>;
  }
  if (show === 'heading') {
    const sample = real.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue);
    return <div className="min-h-screen bg-gray-100 p-6"><HeadingOptions c={sample} /></div>;
  }
  const list = show === 'real' ? real : show === 'samples' ? cases : [...real, ...cases];
  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Dial-In Guidance preview</h1>
      <p className="text-sm text-gray-600 mb-6">Dev only. The real card and trend badge. Add <code>=real</code> or <code>=samples</code> to the URL to show one set.</p>
      <div className="space-y-10">
        {list.map((c) => <CaseRow key={c.label} c={c} />)}
      </div>
    </div>
  );
}
