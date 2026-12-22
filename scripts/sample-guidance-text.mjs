#!/usr/bin/env node
/**
 * Generates Dial-In Guidance with the current brewPrompts.ts for the newest brew of each recent
 * bean/method, so the card's text can be read in the dev preview (/?guidance-preview).
 *
 * Usage (Node 22.6+ for the .ts import):
 *   node scripts/sample-guidance-text.mjs [--count 8] [--out tmp/guidance-samples.json]
 */
import fs from "node:fs/promises";
import path from "node:path";
import * as P from "../supabase/functions/make-server-23508aac/brewPrompts.ts";
import { REPO_ROOT, loadHousehold, requireEnv, ANALYZE_USER_ID } from "./lib/household.mjs";
import { argValue, generateGuidance, mapLimit } from "./lib/guidanceArms.mjs";

requireEnv("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANALYZE_USER_ID", "OPENAI_API_KEY");

const COUNT = parseInt(argValue("--count", "8"), 10);
const ONLY = argValue("--only", null); // substring of "roaster name" to test one coffee
const BASELINE = argValue("--baseline", "newest"); // newest | best
const EFFORT = argValue("--effort", "medium"); // the app's live call uses low
const RUNS = parseInt(argValue("--runs", "1"), 10);
const OUT = path.join(REPO_ROOT, argValue("--out", "tmp/guidance-samples.json"));
const arm = { version: "new", model: P.MODEL, label: `new:${P.MODEL}` };

const hh = await loadHousehold(ANALYZE_USER_ID);
const coffeesById = new Map(hh.coffees.map((c) => [c.id, c]));
const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

// Bean + method groups (bags of the same coffee together), newest first
const groups = new Map();
for (const b of [...hh.householdBrews].sort(byNewest)) {
  const c = coffeesById.get(b.coffeeId);
  if (!c) continue;
  const key = `${c.roaster}|${c.name}|${b.brewMethod}`;
  if (!groups.has(key)) groups.set(key, { coffee: c, method: b.brewMethod, brews: [] });
  groups.get(key).brews.push(b);
}
const picked = [...groups.values()]
  .filter((g) => g.brews.length >= 2 && (!ONLY || `${g.coffee.roaster} ${g.coffee.name}`.toLowerCase().includes(ONLY.toLowerCase())))
  .slice(0, COUNT)
  .flatMap((g) => Array.from({ length: RUNS }, () => g));

const samples = await mapLimit(picked, 4, async (g) => {
  const best = [...g.brews].filter((b) => b.quality).sort((a, b) => b.quality - a.quality || new Date(b.createdAt) - new Date(a.createdAt))[0];
  const baseline = BASELINE === "best" && best ? best : g.brews[0];
  const ids = hh.coffees.filter((c) => c.roaster === g.coffee.roaster && c.name === g.coffee.name).map((c) => c.id);
  const label = `${g.coffee.roaster} — ${g.coffee.name} (${g.method}${baseline.quality ? '' : ', unrated'})`;
  if (baseline.quality === 3) return { label, baseline, data: "dialed in" };
  try {
    const out = await generateGuidance(arm, {
      coffee: g.coffee,
      coffees: hh.coffees,
      householdBrews: hh.householdBrews,
      brewMethod: g.method,
      sameCoffeeIds: ids,
      baselineId: baseline.id,
      requesterUserId: baseline.userId,
      userNames: hh.userNames,
      grinderProfiles: hh.grinderProfiles,
      effort: EFFORT,
    });
    const [main, ...alts] = out.full.suggestions;
    if (process.env.DEBUG_RAW) console.log(`  raw suggestions: ${out.raw?.suggestions?.length}, ${(out.elapsedMs / 1000).toFixed(1)}s`);
    console.log(`✓ ${label}: ${main?.parameter} → ${main?.newValue}\n    ${main?.explanation}${alts.map((a) => `\n    ALT ${a.title} | ${a.parameter} → ${a.newValue}`).join('')}`);
    // The card resolves trends from the coffee's brews, so ship them along (oldest first).
    return { label, baseline, history: [...g.brews].reverse(), data: out.full };
  } catch (e) {
    console.error(`✗ ${label}: ${e.message.slice(0, 200)}`);
    return null;
  }
});

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(samples.filter(Boolean), null, 2));
console.log(`Wrote ${samples.filter(Boolean).length} samples to ${path.relative(REPO_ROOT, OUT)}`);
