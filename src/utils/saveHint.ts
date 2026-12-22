/**
 * The line above New Brew's buttons while Save is off: what's still missing.
 * Settings (filled before brewing) come first; values measured while brewing get "after you brew".
 */
export interface SaveHintInput {
  coffeeId: string;
  brewMethod: string;
  userId: string;
  coffeeTemperature: string;
  grindSetting: string;
  dosage: string;
  brewTime: string;
  finalWeight: string;
  stages: Array<{ endTime: string; endWeight: string }>;
}

const join = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

export function saveHint(f: SaveHintInput): string | null {
  const settings: string[] = [];
  if (!f.coffeeId) settings.push('beans');
  if (!f.brewMethod) settings.push('a brew method');
  if (!f.userId) settings.push('who made it');
  if (!f.coffeeTemperature) settings.push('bean temperature');
  if (!f.grindSetting) settings.push('grind setting');
  if (!f.dosage) settings.push('dosage');

  const brewing: string[] = [];
  if (f.brewMethod === 'espresso' || f.brewMethod === 'immersion') {
    if (!f.brewTime) brewing.push(f.brewMethod === 'immersion' ? 'steep time' : 'extraction time');
    if (!f.finalWeight) brewing.push('final weight');
  } else if (f.brewMethod) {
    const done = (s: { endTime: string; endWeight: string }) => !!(s.endTime && s.endWeight);
    const ok = f.stages.length === 1 ? done(f.stages[0]) : f.stages.slice(0, -1).every(done);
    if (!ok) brewing.push('your stage times and weights');
  }

  if (settings.length === 0 && brewing.length === 0) return null;
  if (settings.length === 0) return `Add ${join(brewing)} after you brew`;
  if (settings.length <= 2) return `Add ${join(settings)} to save`;
  return `Add ${settings.length + brewing.length} fields to save`;
}
