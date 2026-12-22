import { TrendingUp, TrendingDown, Minus, Sparkles } from 'lucide-react';
import type { Brew } from '../types';

export type Trend = 'no trend' | 'needs work' | 'improving' | 'stable' | 'dialed in';

// Tints follow the timeline's quality dots: green for good, amber for decent, gray when there's no direction.
const TREND_BADGES: Record<Trend, { label: string; Icon: typeof Minus; color: string; background: string }> = {
  'dialed in': { label: 'Dialed in', Icon: Sparkles, color: 'oklch(45% 0.14 149)', background: 'oklch(96% 0.035 149)' },
  improving: { label: 'Improving', Icon: TrendingUp, color: 'oklch(45% 0.14 149)', background: 'oklch(96% 0.035 149)' },
  'needs work': { label: 'Needs work', Icon: TrendingDown, color: 'oklch(50% 0.12 70)', background: 'oklch(96% 0.05 88)' },
  stable: { label: 'Stable', Icon: Minus, color: '#4b5563', background: '#f3f4f6' },
  'no trend': { label: 'No trend', Icon: Minus, color: '#4b5563', background: '#f3f4f6' },
};

/** Tooltip for the trend badge on dial-in guidance. */
export const GUIDANCE_TREND_TITLE = 'Trend across your rated brews of this coffee';

export function TrendBadge({ trend, className = '', height = 20, title }: { trend: Trend; className?: string; height?: number; title?: string }) {
  const { label, Icon, color, background } = TREND_BADGES[trend];
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full text-xs whitespace-nowrap flex-none ${className}`}
      style={{ color, background, height, padding: '0 8px', fontWeight: 'var(--font-weight-medium)' }}
    >
      <Icon className="w-3 h-3" />
      {label}
    </span>
  );
}

/** Trend across a coffee's brews (oldest first), from their ratings. */
export function calculateTrend(brews: Brew[]): Trend {
  const ratedBrews = brews.filter((b) => b.quality);
  const count = ratedBrews.length;

  // Fewer than 2 rated brews: no trend
  if (count < 2) return 'no trend';

  // Last 2 both Bad
  const last2 = ratedBrews.slice(-2);
  if (last2[0].quality === 1 && last2[1].quality === 1) return 'needs work';

  // 4 or more rated brews: compare the averages of the last two pairs
  if (count >= 4) {
    const ratings = ratedBrews.slice(-4).map((b) => b.quality!);
    const avgEarlier = (ratings[0] + ratings[1]) / 2;
    const avgRecent = (ratings[2] + ratings[3]) / 2;
    const diff = avgRecent - avgEarlier;
    if (Math.floor(avgEarlier) === 1 && Math.floor(avgRecent) === 1) return 'needs work';
    if (diff >= 0.5) return 'improving';
    if (diff <= -0.5) return 'needs work';
    return 'stable';
  }

  // 2 or 3 rated brews: first vs last
  const firstQuality = ratedBrews[0].quality!;
  const lastQuality = ratedBrews[ratedBrews.length - 1].quality!;
  const diff = lastQuality - firstQuality;
  if (firstQuality === 1 && lastQuality === 1) return 'needs work';
  if (diff >= 0.5) return 'improving';
  if (diff <= -0.5) return 'needs work';
  return 'stable';
}

/**
 * The trend to show beside Dial-In Guidance: "Dialed in" when the brew being improved is
 * Excellent; otherwise the coffee's trend. "No trend" is never shown here. (Unlike the timeline,
 * it doesn't depend on the suggestion's confidence, which the card no longer shows.)
 */
export function guidanceTrend(
  allBrews: Brew[],
  baseline: Brew | null | undefined,
  _confidence?: string,
): Trend | null {
  if (!baseline) return null;
  if (baseline.quality === 3) return 'dialed in';
  const upTo = new Date(baseline.createdAt).getTime();
  const sameCoffee = allBrews
    .filter((b) =>
      b.coffeeName === baseline.coffeeName &&
      b.roaster === baseline.roaster &&
      b.brewMethod === baseline.brewMethod &&
      new Date(b.createdAt).getTime() <= upTo)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const trend = calculateTrend(sameCoffee);
  return trend === 'no trend' ? null : trend;
}
