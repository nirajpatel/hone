// Dev-only preview of Dial-In Guidance in every state, at /?guidance-preview.
// Uses the real card and trend badge with sample brews, so changes can be checked without signing in.
import { useEffect, useState } from 'react';
import { ChevronDown, Pin, Compass, ThumbsDown, ThumbsUp, Flame, MoreVertical } from 'lucide-react';
import { Button } from './ui/button';
import { BrewsTimelineView } from './BrewsTimelineView';
import { saveHint, type SaveHintInput } from '../utils/saveHint';
import { AutocompleteDropdown } from './ui/autocomplete-dropdown';
import honeLogo from '../assets/hone-logo.svg';
import coffeeBeansImage from '../assets/coffee-beans.webp';
import type { Brew } from '../types';
import { DialInGuidanceCard, recommendedValues, type ChangeHeading, type Emphasis, type ExplanationStyle, type GuidanceData } from './DialInGuidance';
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
        <Compass className="w-4 h-4 text-gray-600 flex-shrink-0" />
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


function PhoneNav({ words, active }: { words: boolean; active: 'brews' | 'coffees' }) {
  return (
    <nav className="bg-white border-b border-gray-200">
      <div className="px-3 py-4">
        <div className="flex items-center justify-between">
          <img src={honeLogo} alt="" style={{ height: 22, width: 'auto', display: 'block' }} />
          <div className="flex items-center gap-4">
            {words ? (
              <div className="flex items-center gap-2">
                <Button variant={active === 'brews' ? 'default' : 'ghost'} className="cursor-pointer"><span>Brews</span></Button>
                <Button variant={active === 'coffees' ? 'default' : 'ghost'} className="cursor-pointer"><span>Beans</span></Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button variant={active === 'brews' ? 'default' : 'ghost'} className="cursor-pointer h-9 w-9 p-0 text-xl">☕</Button>
                <Button variant={active === 'coffees' ? 'default' : 'ghost'} className="cursor-pointer h-9 w-9 p-0 flex items-center justify-center">
                  <img src={coffeeBeansImage} alt="" className="object-contain" style={{ width: 18, height: 18 }} />
                </Button>
              </div>
            )}
            <div className="flex items-center gap-3 border-l pl-4">
              <span className="rounded-full flex items-center justify-center text-white text-sm" style={{ width: 32, height: 32, background: '#1f5f4a' }}>N</span>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

function SectionBar({ kind, icons }: { kind: 'baseline' | 'guidance'; icons: boolean }) {
  const blue = kind === 'baseline';
  const Icon = blue ? Pin : Compass;
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${blue ? '#B6D3F2' : '#FFD98A'}` }}>
      <div className="flex items-center gap-2 px-3 py-2.5" style={{ backgroundColor: blue ? '#E8F1FB' : '#FFF2CC' }}>
        {icons ? <Icon className="w-4 h-4 text-gray-600 flex-shrink-0" /> : <span className="flex-shrink-0 leading-none">{blue ? '📌' : '🧭'}</span>}
        <p className="text-sm text-gray-900 font-medium flex-1 text-left">
          {blue ? <>Baseline Brew <span className="text-gray-600 font-normal">(Most Recent)</span></> : 'Dial-In Guidance'}
        </p>
        {!blue && <TrendBadge trend="improving" />}
        <ChevronDown className="w-4 h-4 text-gray-900" />
      </div>
    </div>
  );
}

const RATING_COLORS: Record<number, string> = { 1: 'oklch(58% 0.23 28)', 2: 'oklch(0.76 0.18 88.84)', 3: 'oklch(58% 0.22 149)' };
const RATING_WORDS: Record<number, string> = { 1: 'Bad', 2: 'Decent', 3: 'Exceptional' };
const RATING_EMOJI: Record<number, string> = { 1: '👎', 2: '👍', 3: '🔥' };
const RATING_ICONS = { 1: ThumbsDown, 2: ThumbsUp, 3: Flame } as const;

function RatingMark({ r, icons, size }: { r: 1 | 2 | 3; icons: boolean; size: 'sm' | 'lg' | 'xl' }) {
  if (!icons) return <span className={size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-3xl'} style={{ lineHeight: 1 }}>{RATING_EMOJI[r]}</span>;
  const Icon = RATING_ICONS[r];
  const px = size === 'sm' ? 16 : 28;
  return <Icon style={{ width: px, height: px, color: RATING_COLORS[r], strokeWidth: size === 'sm' ? 2.25 : 2 }} />;
}

function BeanCard({ r, icons, roaster, name, notes }: { r: 1 | 2 | 3; icons: boolean; roaster: string; name: string; notes: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-3 flex gap-3" style={{ width: 340 }}>
      <div className="rounded-md" style={{ width: 92, height: 112, background: '#f3f4f6', flexShrink: 0 }} />
      <div className="flex flex-col justify-center" style={{ gap: 2 }}>
        <p className="text-xs text-gray-500 uppercase" style={{ letterSpacing: '0.04em' }}>{roaster}</p>
        <p className="text-gray-900" style={{ fontWeight: 'var(--font-weight-semibold)' }}>{name}</p>
        <p className="text-sm text-gray-500">{notes}</p>
        <div className="flex items-center gap-1" style={{ height: '1.25rem' }}>
          <span className="w-4 flex items-center justify-center"><span className="rounded-full" style={{ width: 10, height: 10, background: '#e5e7eb' }} /></span>
          <span className="text-sm text-gray-500">Past Peak • 1 month ago</span>
        </div>
        <div className="flex items-center gap-1" style={{ height: '1.25rem' }}>
          <span className="w-4 flex-shrink-0 flex items-center justify-center"><RatingMark r={r} icons={icons} size="sm" /></span>
          <span className="text-sm text-gray-500">{RATING_WORDS[r]} • 4 brews</span>
        </div>
      </div>
    </div>
  );
}

function RatingPicker({ icons, selected }: { icons: boolean; selected: 1 | 2 | 3 }) {
  return (
    <div className="bg-white rounded-lg p-4" style={{ width: 340 }}>
      <p className="text-sm text-gray-900" style={{ fontWeight: 'var(--font-weight-medium)' }}>Extraction Quality</p>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex items-center gap-2">
          {([1, 2, 3] as const).map((r) => (
            <span key={r} className="flex items-center justify-center" style={{ width: 40, height: 40, opacity: r === selected ? 1 : 0.3 }}>
              <RatingMark r={r} icons={icons} size="lg" />
            </span>
          ))}
        </div>
        <span className="text-sm text-gray-900">{RATING_WORDS[selected]}</span>
      </div>
    </div>
  );
}

function DetailRating({ icons, r }: { icons: boolean; r: 1 | 2 | 3 }) {
  return (
    <div className="bg-white rounded-lg p-4" style={{ width: 340 }}>
      <p className="text-gray-900 mb-3" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Extraction Quality</p>
      <div className="flex items-center gap-2">
        <RatingMark r={r} icons={icons} size="xl" />
        <span className="text-sm text-gray-900">{RATING_WORDS[r]}</span>
      </div>
      <p className="text-sm text-gray-500 mt-2">Nutty, dry, muted</p>
    </div>
  );
}

function RatingOptions() {
  const cols: Array<[string, string, boolean]> = [
    ['Current · Emoji', '👎 Bad, 👍 Decent, 🔥 Exceptional.', false],
    ['Colored line icons', 'Same symbols as line icons, in the timeline dot colors.', true],
  ];
  const row = (label: string, render: (icons: boolean) => React.ReactNode) => (
    <div className="mb-8">
      <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{label}</p>
      <div className="flex gap-8 items-start">
        {cols.map(([t, , icons]) => <div key={t} className="flex flex-col gap-3">{render(icons)}</div>)}
      </div>
    </div>
  );
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-4" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Ratings</h1>
      <div className="flex gap-8 items-start mb-6">
        {cols.map(([t, note]) => (
          <div key={t} style={{ width: 340 }}>
            <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{t}</p>
            <p className="text-xs text-gray-500">{note}</p>
          </div>
        ))}
      </div>
      {row('Beans cards', (icons) => (<>
        <BeanCard r={3} icons={icons} roaster="Flat Track" name="Dogspeed Blend" notes="Ripe Mango, Sweet Toffee +1" />
        <BeanCard r={2} icons={icons} roaster="Modcup" name="The OG (aka jeff)" notes="Dark Chocolate +2" />
        <BeanCard r={1} icons={icons} roaster="Aviary" name="San Jerónimo Miramar" notes="Pineapple, Lavender +3" />
      </>))}
      {row('New Brew rating picker (Decent selected)', (icons) => <RatingPicker icons={icons} selected={2} />)}
      {row('Brew Detail', (icons) => <DetailRating icons={icons} r={2} />)}
    </div>
  );
}

type BeanStyle = 'current' | 'gray' | 'plain';
const BEANS = [
  { roaster: 'modcup', name: 'The OG (aka jeff)', line2: 'Last brewed: December 21, 2026' },
  { roaster: 'Flat Track', name: 'Finca Fatima Garnica', line2: 'Last brewed: November 12, 2026' },
  { roaster: 'Kumquat Coffee Co', name: 'Kindred', line2: 'Last brewed: November 4, 2026' },
];
function BeanLabel({ b, style }: { b: (typeof BEANS)[number]; style: BeanStyle }) {
  if (style === 'current') return <>{b.roaster} - {b.name}</>;
  if (style === 'plain') return <>{b.name} · {b.roaster}</>;
  return <>{b.name} <span className="text-gray-500">· {b.roaster}</span></>;
}
function BeansField({ style }: { style: BeanStyle }) {
  return (
    <div style={{ width: 308 }}>
      <p className="text-sm text-gray-900 mb-2" style={{ fontWeight: 'var(--font-weight-medium)' }}>Beans</p>
      <div className="flex gap-2">
        <div className="flex-1 flex items-center rounded-md px-3 text-sm text-gray-900 truncate" style={{ height: 36, background: 'var(--input-background, #f3f3f5)' }}>
          <span className="truncate"><BeanLabel b={BEANS[0]} style={style} /></span>
        </div>
        <span className="flex items-center justify-center border border-gray-200 rounded-md bg-white" style={{ width: 36, height: 36 }}><MoreVertical className="w-4 h-4" /></span>
      </div>
      <div className="mt-6 bg-white border border-gray-300 rounded-md shadow-lg overflow-hidden" style={{ width: 290 }}>
        <div className="px-3 py-2 text-xs font-medium text-gray-500 bg-gray-50 border-b border-gray-200">Recently used beans</div>
        {BEANS.map((b) => (
          <div key={b.name} className="px-3 py-2 border-b last:border-b-0">
            <div className="text-sm text-gray-900"><BeanLabel b={b} style={style} /></div>
            <div className="text-sm text-gray-500">{b.line2}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
function LiveBeans() {
  const [value, setValue] = useState('c0');
  const opts = BEANS.map((b, i) => ({ value: `c${i}`, line1: b.name, line1Muted: b.roaster, line2: b.line2 }));
  return (
    <div className="bg-white rounded-lg p-4" style={{ width: 340, minHeight: 320 }} id="live-beans">
      <p className="text-sm text-gray-900 mb-2" style={{ fontWeight: 'var(--font-weight-medium)' }}>Beans (real component)</p>
      <AutocompleteDropdown value={value} onChange={setValue} options={opts} defaultOptions={[{ value: '_h', line1: 'Recently used beans', isSectionHeader: true }, ...opts]} placeholder="Search beans" />
    </div>
  );
}

function BeanNameOptions() {
  const cols: Array<[string, string, BeanStyle]> = [
    ['Current', 'Roaster first, as typed.', 'current'],
    ['D · Name first, gray roaster', 'Matches the cards: name leads, roaster is secondary.', 'gray'],
    ['D · Name first, one color', 'Simpler to build: the field is a text input, so two colors need an overlay when it isn\u2019t focused.', 'plain'],
  ];
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-6" style={{ fontWeight: 'var(--font-weight-semibold)' }}>New Brew · Beans field</h1>
      <div className="flex gap-8 items-start">
        {cols.map(([t, note, style]) => (
          <div key={t} style={{ width: 340 }}>
            <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{t}</p>
            <p className="text-xs text-gray-500" style={{ minHeight: 48 }}>{note}</p>
            <div className="bg-white rounded-lg p-4"><BeansField style={style} /></div>
          </div>
        ))}
      </div>
      <div className="mt-8"><LiveBeans /></div>
    </div>
  );
}

type EmptyStyle = 'current' | 'prompt' | 'hide';
function DetailMock({ c, style }: { c: Case; style: EmptyStyle }) {
  const H = ({ children }: { children: React.ReactNode }) => <h3 className="text-gray-900 mb-4" style={{ fontWeight: 'var(--font-weight-semibold)' }}>{children}</h3>;
  const all = c.history ?? (c.baseline ? [...history, c.baseline] : history);
  const trend = guidanceTrend(all, c.baseline, confOf(c.data));
  const link = (t: string) => <button type="button" className="text-sm text-gray-900 underline cursor-pointer" style={{ textUnderlineOffset: 2, textDecorationColor: '#d1d5db' }}>{t}</button>;
  return (
    <div className="bg-white rounded-lg px-6 pb-2" style={{ width: 380 }}>
      <div className="grid grid-cols-2 gap-6 py-6">
        <div><p className="text-sm text-gray-500 mb-1">Final Weight</p><p className="text-sm text-gray-900">30.8 grams</p></div>
        <div><p className="text-sm text-gray-500 mb-1">Brew Ratio</p><p className="text-sm text-gray-900">1:1.7</p></div>
      </div>
      <div className="border-t border-gray-200 pt-6 mb-6">
        <H>Extraction Quality</H>
        {style === 'current' && (<>
          <div className="mb-4"><span className="text-sm text-gray-500">Not rated</span></div>
          <p className="text-sm text-gray-500">No notes added</p>
        </>)}
        {style === 'prompt' && <p className="text-sm text-gray-500">Not rated yet. {link('Rate this brew')}</p>}
        {style === 'hide' && <p className="text-sm text-gray-500">Not rated</p>}
      </div>
      <div className="border-t border-gray-200 pt-6 mb-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-gray-900 mb-0" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Next Brew: Dial-In Guidance</h3>
          {trend && <TrendBadge trend={trend} />}
        </div>
        <DialInGuidanceCard suggestions={c.data} baseline={c.baseline} onRateBaseline={() => {}} rateLabel="Rate this brew" />
      </div>
      {style !== 'hide' && style !== 'prompt' && (
        <div className="border-t border-gray-200 pt-6 mb-6">
          <H>Personal Notes</H>
          <p className="text-sm text-gray-500">No notes added</p>
        </div>
      )}
    </div>
  );
}

function DetailEmptyOptions({ samples }: { samples: Case[] }) {
  const improve = samples.find((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue);
  if (!improve) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  const c = { ...improve, baseline: improve.baseline ? { ...improve.baseline, quality: undefined, tastingNotes: '', personalNotes: '' } as Brew : null };
  const cols: Array<[string, string, EmptyStyle]> = [
    ['Current', 'Three empty lines across two sections.', 'current'],
    ['A · One prompt', 'Unrated brews say so once, with a link to rate it. Empty Personal Notes is hidden.', 'prompt'],
    ['B · Hide empties', 'Keeps "Not rated"; drops both "No notes added" lines and the empty Personal Notes section.', 'hide'],
  ];
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Brew Detail · unrated brew, no notes</h1>
      <p className="text-sm text-gray-600 mb-6">Lower half of the dialog. Rated brews with notes look the same in every option.</p>
      <div className="flex gap-6 items-start">
        {cols.map(([t, note, style]) => (
          <div key={t} style={{ width: 380 }}>
            <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{t}</p>
            <p className="text-xs text-gray-500 mb-3" style={{ minHeight: 32 }}>{note}</p>
            <DetailMock c={c} style={style} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ApplyDemo({ c, placement, start }: { c: Case; placement: 'inside' | 'inside-left' | 'below'; start: boolean }) {
  const [applied, setApplied] = useState(start);
  return (
    <div className="rounded-lg overflow-hidden bg-white" style={{ border: '1px solid #FFD98A', width: 380 }}>
      <div className="flex items-center gap-2 px-3 py-2.5" style={{ backgroundColor: '#FFF2CC' }}>
        <Compass className="w-4 h-4 text-gray-500 flex-shrink-0" />
        <p className="text-sm text-gray-900 font-medium flex-1 text-left">Dial-In Guidance</p>
        <ChevronDown className="w-4 h-4 text-gray-900 rotate-180" />
      </div>
      <div className="px-3 pt-3 pb-2.5" style={{ borderTop: '1px solid #FFD98A' }}>
        <DialInGuidanceCard suggestions={c.data} baseline={c.baseline} onRateBaseline={() => {}} onApply={recommendedValues(c.data, c.baseline) ? () => setApplied(true) : undefined} applied={applied} onUndoApply={() => setApplied(false)} applyPlacement={placement} />
      </div>
    </div>
  );
}

function ApplyOptions({ samples }: { samples: Case[] }) {
  const withValue = samples.filter((r) => typeof r.data !== 'string' && 'suggestions' in r.data && !!r.data.suggestions[0]?.newValue);
  const simple = withValue.find((r) => /temp|grind/i.test((r.data as any).suggestions[0].parameter)) || withValue[0];
  const knock = withValue.find((r) => /weight|yield|dos/i.test((r.data as any).suggestions[0].parameter));
  if (!simple) return <p className="text-sm text-gray-500">Loading real samples…</p>;
  const rows: Array<[string, Case]> = [['One setting', simple], ...(knock ? [['With knock-on values', knock] as [string, Case]] : [])];
  const cols: Array<[string, 'inside' | 'inside-left' | 'below', boolean]> = [
    ['A1 · Inside, bottom right', 'inside', false], ['A1 · After tapping', 'inside', true],
    ['A3 · Inside, bottom left', 'inside-left', false], ['A3 · After tapping', 'inside-left', true],
    ['A2 · Below the box, full width', 'below', false], ['A2 · After tapping', 'below', true],
  ];
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Apply to recipe</h1>
      <p className="text-sm text-gray-600 mb-6">Real guidance. Apply fills grind, dose or water temperature in the form below; Undo puts the baseline values back. Final weight, times and stages are measured while brewing, so those changes get no button. Buttons work here.</p>
      {rows.map(([label, c]) => (
        <div key={label} className="mb-8">
          <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>{label}</p>
          <div className="flex gap-5 items-start">
            {cols.map(([t, placement, start]) => (
              <div key={t}>
                <p className="text-sm text-gray-900 mb-2" style={{ fontWeight: 'var(--font-weight-medium)' }}>{t}</p>
                <ApplyDemo c={c} placement={placement} start={start} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TimelinePreview() {
  const notes = ['sour, thin', 'sour, bright', 'sweet, juicy, bright, floral', '', 'balanced, sweet, syrupy', 'bitter, dry'];
  const quality = [1, 1, 2, 0, 3, 2];
  const tl: Brew[] = quality.map((q, i) => ({ ...base, id: `t${i}`, quality: q || undefined, tastingNotes: notes[i], createdAt: day(10 + i) } as Brew));
  const coffees = [{ id: 'c1', name: 'Kiambu', roaster: 'Sey', roastDate: '2026-11-20', createdAt: day(1) }] as any;
  return (
    <div style={{ maxWidth: 900 }}>
      <BrewsTimelineView brews={tl} coffees={coffees} users={[{ id: 'u1', name: 'You' } as any]} filterMethod="all" onFilterMethodChange={() => {}} onNewBrew={() => {}} onSelectBrew={() => {}} equipment={[]} />
    </div>
  );
}

function SaveFooter({ f }: { f: SaveHintInput }) {
  const hint = saveHint(f);
  return (
    <div className="bg-white rounded-b-lg" style={{ width: 380 }}>
      <div className="border-t border-gray-200 px-6 pt-4 pb-5">
        {hint && <p className="text-xs text-gray-500 text-center" style={{ marginTop: -4, marginBottom: 10 }}>{hint}</p>}
        <div className="flex gap-3">
          <Button variant="outline" className="cursor-pointer">Cancel</Button>
          <Button disabled={!!hint} className="flex-1 cursor-pointer">Save Brew</Button>
        </div>
      </div>
    </div>
  );
}

function SaveHintOptions() {
  const full: SaveHintInput = { coffeeId: 'c1', brewMethod: 'espresso', userId: 'u1', coffeeTemperature: 'frozen', grindSetting: '20', dosage: '18.2', brewTime: '28', finalWeight: '36', stages: [{ endTime: '', endWeight: '' }] };
  const cases: Array<[string, SaveHintInput]> = [
    ['Espresso, before brewing (the usual case)', { ...full, brewTime: '', finalWeight: '' }],
    ['Espresso, time filled, weight not yet', { ...full, finalWeight: '' }],
    ['Pour over, before brewing', { ...full, brewMethod: 'pour over', brewTime: '', finalWeight: '' }],
    ['Immersion, before brewing', { ...full, brewMethod: 'immersion', brewTime: '', finalWeight: '' }],
    ['New coffee with no history: grind and dose empty', { ...full, grindSetting: '', dosage: '', brewTime: '', finalWeight: '' }],
    ['Three or more settings missing', { ...full, coffeeTemperature: '', grindSetting: '', dosage: '', brewTime: '', finalWeight: '' }],
    ['Everything filled: Save is on, no line', full],
  ];
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-1" style={{ fontWeight: 'var(--font-weight-semibold)' }}>New Brew · why Save is off</h1>
      <p className="text-sm text-gray-600 mb-6">The bottom of the New Brew dialog. The line uses the same rules as the real form.</p>
      <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(3, 380px)' }}>
        {cases.map(([label, f]) => (
          <div key={label}>
            <p className="text-sm text-gray-900 mb-2" style={{ fontWeight: 'var(--font-weight-medium)' }}>{label}</p>
            <SaveFooter f={f} />
          </div>
        ))}
      </div>
    </div>
  );
}

function IconOptions() {
  const col = (title: string, note: string, children: React.ReactNode) => (
    <div style={{ width: 390 }}>
      <p className="text-sm text-gray-900" style={{ marginBottom: 2, fontWeight: 'var(--font-weight-medium)' }}>{title}</p>
      <p className="text-xs text-gray-500" style={{ marginBottom: 10 }}>{note}</p>
      {children}
    </div>
  );
  return (
    <div>
      <h1 className="text-xl text-gray-900 mb-6" style={{ fontWeight: 'var(--font-weight-semibold)' }}>Icons</h1>
      <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>Phone navigation · 390px</p>
      <div className="flex gap-6 items-start mb-3">
        {col('Current', 'Emoji cup and a bean picture.', <div className="flex flex-col gap-3"><PhoneNav words={false} active="brews" /><PhoneNav words={false} active="coffees" /></div>)}
        {col('B · Words', 'Same buttons as desktop. On phones the logo shows without the word "Hone".', <div className="flex flex-col gap-3"><PhoneNav words active="brews" /><PhoneNav words active="coffees" /></div>)}
      </div>
      <div className="flex gap-6 items-start mb-10">
        {col('B at 360px', 'Smallest common phone width.', <div style={{ width: 360 }}><PhoneNav words active="brews" /></div>)}
      </div>
      <p className="text-xs text-gray-500 uppercase mb-3" style={{ letterSpacing: '0.04em' }}>New Brew sections</p>
      <div className="flex gap-6 items-start">
        {col('Current', 'Pin and compass emoji.', <div className="bg-white p-4 flex flex-col gap-3 rounded-lg"><SectionBar kind="baseline" icons={false} /><SectionBar kind="guidance" icons={false} /></div>)}
        {col('D · Line icons', 'Gray pin and compass, same style as the rest of the app.', <div className="bg-white p-4 flex flex-col gap-3 rounded-lg"><SectionBar kind="baseline" icons /><SectionBar kind="guidance" icons /></div>)}
      </div>
    </div>
  );
}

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
  if (show === 'save') {
    return <div className="min-h-screen bg-gray-100 p-6"><SaveHintOptions /></div>;
  }
  if (show === 'timeline') {
    return <div className="min-h-screen bg-gray-50 p-6"><TimelinePreview /></div>;
  }
  if (show === 'apply') {
    return <div className="min-h-screen bg-gray-100 p-6"><ApplyOptions samples={real} /></div>;
  }
  if (show === 'detail') {
    return <div className="min-h-screen bg-gray-100 p-6"><DetailEmptyOptions samples={real} /></div>;
  }
  if (show === 'beans') {
    return <div className="min-h-screen bg-gray-100 p-6"><BeanNameOptions /></div>;
  }
  if (show === 'ratings') {
    return <div className="min-h-screen bg-gray-100 p-6"><RatingOptions /></div>;
  }
  if (show === 'icons') {
    return <div className="min-h-screen bg-gray-100 p-6"><IconOptions /></div>;
  }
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
