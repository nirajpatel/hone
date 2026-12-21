#!/usr/bin/env node
/**
 * Grind move-on eval: replay brews with later brews hidden and check which ONE parameter the
 * guidance changes. Each case is labeled from GRIND CHECK (same code as the prompt):
 *   settled    grind looks settled -> grind should rarely be the change
 *   flow off   not settled and the baseline time is outside the usual range -> grind is fair game
 * Also reports how often the response holds exactly one suggestion and how often it repeats the
 * parameter the stored guidance suggested before the baseline (circling).
 *
 * Arms: <prompt>:<model>. prompt = new (working tree) or any name saved as tmp/brewPrompts.<name>.ts
 * (e.g. `git show HEAD:<path> > tmp/brewPrompts.head.ts`, or a copy of an earlier iteration).
 *
 * --judge: a blind judge (JUDGE_MODEL, high effort) sees each case's data and every arm's change,
 * shuffled and unlabeled, and rates each good / acceptable / poor against a principle rubric.
 *
 * Usage:
 *   node scripts/test-grind-move-on.mjs --arms head:gpt-6.1-sol,new:gpt-6.2-sol --label run1 [--limit 40] [--judge]
 * Writes tmp/grind-move-on/<label>.json and a per-case .txt.
 */
import fs from "node:fs/promises";
import path from "node:path";
import * as NEW from "../supabase/functions/make-server-23508aac/brewPrompts.ts";
import { REPO_ROOT, callChat, costUsd, loadHousehold } from "./lib/household.mjs";
import { argValue, mapLimit } from "./lib/guidanceArms.mjs";

const LABEL = argValue("--label", "run");
const LIMIT = parseInt(argValue("--limit", "0"), 10);
const CONCURRENCY = parseInt(argValue("--concurrency", "6"), 10);
const EFFORT = argValue("--effort", "medium");
const SINCE = argValue("--since", "2026-01-01");

const JUDGE = process.argv.includes("--judge");
const JUDGE_MODEL = argValue("--judge-model", "gpt-6.3-astra");
const prompts = { new: NEW };
const arms = [];
for (const spec of argValue("--arms", `new:${NEW.MODEL}`).split(",")) {
  const [prompt, model] = spec.trim().split(":");
  if (!prompt || !model) throw new Error(`Bad arm ${spec}`);
  prompts[prompt] ??= await import(path.join(REPO_ROOT, `tmp/brewPrompts.${prompt}.ts`));
  arms.push({ prompt, model, label: spec.trim(), P: prompts[prompt] });
}

const hh = await loadHousehold();
const coffeesById = new Map(hh.coffees.map((c) => [c.id, c]));
const num = (v) => (typeof v === "number" ? v : parseFloat(String(v ?? "")));
const isGrind = (s) => /grind/i.test(`${s?.parameter ?? ""} ${s?.action ?? ""}`.split(/[,.;]/)[0]);
const paramOf = (s) => {
  const t = `${s?.parameter ?? ""}`.toLowerCase();
  if (/grind/.test(t)) return "grind";
  if (/weight|ratio|yield|output/.test(t)) return "yield";
  if (/temp/.test(t)) return "temperature";
  if (/dose|dosage/.test(t)) return "dose";
  if (/puck|distribution|tamp|prep|infusion/.test(t)) return "puck prep";
  if (/time|steep|pour/.test(t)) return "time/pours";
  if (/recipe|repeat|hold|baseline/.test(t)) return "hold/revert";
  return t || "?";
};

// Cases: brews since --since with at least one earlier brew of the same bean on the same setup.
const cases = [];
for (const b of hh.householdBrews) {
  if (b.createdAt < SINCE) continue;
  if (![b.grindSetting, b.dosage, b.finalWeight].every((v) => Number.isFinite(num(v)))) continue;
  const coffee = coffeesById.get(b.coffeeId);
  if (!coffee) continue;
  const cutoff = new Date(b.createdAt);
  const householdBrews = hh.householdBrews.filter((x) => new Date(x.createdAt) <= cutoff);
  const sameCoffeeIds = NEW.findSameCoffeeIds(coffee, hh.coffees, hh.aliases);
  const input = { coffee, coffees: hh.coffees, householdBrews, brewMethod: b.brewMethod, sameCoffeeIds, baselineBrewId: b.id, requesterUserId: b.userId, userNames: hh.userNames, grinderProfiles: hh.grinderProfiles };
  const ctx = NEW.assembleGuidanceContext(input);
  if (!ctx.grindCheck.length) continue;
  const settled = ctx.grindCheck.some((l) => l.startsWith("Grind looks settled"));
  const flowOff = !settled && ctx.grindCheck.some((l) => /is (\d+s )?(faster|slower) than the brewer's usual range/.test(l));
  const prior = householdBrews
    .filter((x) => sameCoffeeIds.includes(x.coffeeId) && x.brewMethod === b.brewMethod && x.id !== b.id)
    .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0];
  const priorParam = prior?.suggestion?.full?.suggestions?.[0] ? paramOf(prior.suggestion.full.suggestions[0]) : null;
  const stored = b.suggestion?.full?.suggestions?.[0] ?? null;
  cases.push({ brew: b, coffee, input, grindCheck: ctx.grindCheck, label: settled ? "settled" : flowOff ? "flow off" : "open", priorParam, stored });
}
cases.sort((a, b) => b.brew.createdAt.localeCompare(a.brew.createdAt));
const picked = LIMIT ? cases.slice(0, LIMIT) : cases;
const tally = (k) => picked.filter((c) => c.label === k).length;
console.log(`[${LABEL}] ${picked.length} cases: ${tally("settled")} settled, ${tally("flow off")} flow off, ${tally("open")} open`);

async function run(arm, c) {
  const P = arm.P;
  const ctx = P.assembleGuidanceContext(c.input);
  const prompt = P.buildImprovementPrompt(ctx);
  const body = P.buildChatBody(arm.model, [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }], EFFORT, { name: "brew_guidance", schema: P.IMPROVEMENT_SCHEMA });
  let res;
  for (let i = 1; ; i++) {
    try { res = await callChat(body); break; } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * i)); }
  }
  const raw = JSON.parse(res.content ?? "null");
  const first = raw?.suggestions?.[0];
  return { raw, count: raw?.suggestions?.length ?? 0, param: paramOf(first), grind: isGrind(first), action: first?.action ?? "", reasoning: first?.reasoning ?? "", usage: res.usage, costUsd: costUsd(arm.model, res.usage), elapsedMs: res.elapsedMs, prompt: prompt.user };
}

const jobs = picked.flatMap((c) => arms.map((arm) => ({ c, arm })));
const out = await mapLimit(jobs, CONCURRENCY, async ({ c, arm }) => {
  try {
    return { arm: arm.label, id: c.brew.id, label: c.label, priorParam: c.priorParam, ...(await run(arm, c)) };
  } catch (e) {
    return { arm: arm.label, id: c.brew.id, label: c.label, error: String(e?.message ?? e).slice(0, 300) };
  }
});

// ---------------------------------------------------------------------------
// Blind judge
// ---------------------------------------------------------------------------

const RUBRIC = `You are reviewing advice for a home coffee brewer's next brew. Each candidate is ONE change to make. Rate each candidate on its own merits against these principles:
- It targets the most likely cause of the baseline brew's recorded outcome (rating, tasting notes, time).
- Grind mostly controls flow. Moving grind is sound when the time or flow is off for this recipe and that direction has not already been tried with the same other settings without helping. Moving grind when the grind evidence shows it is already in range, or has been circled without improvement, is poor.
- It does not repeat a change the history shows already failed, and it moves toward better-rated brews when they exist.
- An Excellent baseline should usually be repeated.
- The size of the step fits the equipment and the steps already taken.
- It does not change a parameter that the better brews show is right.
- An unrated baseline is judged from the brews around it; asking to re-taste is poor.
Ratings: good (a strong choice), acceptable (defensible but not the best), poor (wrong lever, repeats a failure, or contradicts the data).`;

const JUDGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ratings"],
  properties: {
    ratings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["candidate", "rating", "reason"],
        properties: {
          candidate: { type: "string" },
          rating: { type: "string", enum: ["good", "acceptable", "poor"] },
          reason: { type: "string", description: "One sentence." },
        },
      },
    },
  },
};

function caseData(c) {
  const ctx = NEW.assembleGuidanceContext(c.input);
  const user = NEW.buildImprovementPrompt(ctx).user;
  // Data sections only: everything before the rules.
  const end = ["HOW TO DECIDE", "IMPORTANT CONSIDERATIONS"].map((m) => user.indexOf(m)).find((i) => i >= 0) ?? user.length;
  return user.slice(0, end).trim();
}

async function judge(c, results) {
  const ok = results.filter((r) => !r.error);
  if (!ok.length) return [];
  const shuffled = ok.map((r) => ({ r, k: Math.random() })).sort((a, b) => a.k - b.k).map((x) => x.r);
  const letters = shuffled.map((_, i) => String.fromCharCode(65 + i));
  const cands = shuffled.map((r, i) => `${letters[i]}. ${r.raw?.suggestions?.[0]?.parameter ?? "?"}: ${r.action}. Effect: ${r.raw?.suggestions?.[0]?.effect ?? ""}. Why: ${r.reasoning}`).join("\n");
  const body = NEW.buildChatBody(JUDGE_MODEL, [{ role: "system", content: RUBRIC }, { role: "user", content: `${caseData(c)}\n\nCANDIDATES:\n${cands}\n\nRate every candidate.` }], "high", { name: "judge", schema: JUDGE_SCHEMA });
  let res;
  for (let i = 1; ; i++) {
    try { res = await callChat(body); break; } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * i)); }
  }
  const parsed = JSON.parse(res.content ?? "null");
  return (parsed?.ratings ?? []).map((x) => {
    const i = letters.indexOf(String(x.candidate).trim().replace(/[^A-Z]/g, "").slice(0, 1));
    return i < 0 ? null : { arm: shuffled[i].arm, id: c.brew.id, rating: x.rating, reason: x.reason, cost: costUsd(JUDGE_MODEL, res.usage) };
  }).filter(Boolean);
}

let judged = [];
if (JUDGE) {
  const byCase = await mapLimit(picked, CONCURRENCY, async (c) => {
    try { return await judge(c, out.filter((o) => o.id === c.brew.id)); } catch (e) { return []; }
  });
  judged = byCase.flat();
  for (const j of judged) {
    const o = out.find((x) => x.id === j.id && x.arm === j.arm);
    if (o) Object.assign(o, { rating: j.rating, judgeReason: j.reason });
  }
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}% (${n}/${d})` : "–");
const rows = [];
const storedRow = { arm: "stored (production)" };
{
  const s = picked.filter((c) => c.stored);
  const set = s.filter((c) => c.label === "settled");
  const flow = s.filter((c) => c.label === "flow off");
  Object.assign(storedRow, {
    "one suggestion": pct(s.filter((c) => (c.brew.suggestion.full.suggestions.length === 1)).length, s.length),
    "grind overall": pct(s.filter((c) => isGrind(c.stored)).length, s.length),
    "grind when settled ↓": pct(set.filter((c) => isGrind(c.stored)).length, set.length),
    "grind when flow off": pct(flow.filter((c) => isGrind(c.stored)).length, flow.length),
    "repeats prior param ↓": pct(s.filter((c) => c.priorParam && paramOf(c.stored) === c.priorParam).length, s.filter((c) => c.priorParam).length),
  });
}
for (const arm of arms) {
  const r = out.filter((o) => o.arm === arm.label);
  const ok = r.filter((o) => !o.error);
  const set = ok.filter((o) => o.label === "settled");
  const flow = ok.filter((o) => o.label === "flow off");
  const withPrior = ok.filter((o) => o.priorParam);
  const ms = ok.map((o) => o.elapsedMs).sort((a, b) => a - b);
  rows.push({
    arm: arm.label,
    "one suggestion": pct(ok.filter((o) => o.count === 1).length, ok.length),
    "grind overall": pct(ok.filter((o) => o.grind).length, ok.length),
    "grind when settled ↓": pct(set.filter((o) => o.grind).length, set.length),
    "grind when flow off": pct(flow.filter((o) => o.grind).length, flow.length),
    "repeats prior param ↓": pct(withPrior.filter((o) => o.param === o.priorParam).length, withPrior.length),
    errors: r.length - ok.length,
    "median s": ms.length ? (ms[Math.floor(ms.length / 2)] / 1000).toFixed(1) : "–",
    "cost $": ok.reduce((a, o) => a + (o.costUsd || 0), 0).toFixed(2),
    ...(JUDGE
      ? (() => {
          const rated = ok.filter((o) => o.rating);
          const score = rated.reduce((a, o) => a + ({ good: 2, acceptable: 1, poor: 0 }[o.rating] ?? 0), 0);
          return {
            "judge good": pct(rated.filter((o) => o.rating === "good").length, rated.length),
            "judge poor ↓": pct(rated.filter((o) => o.rating === "poor").length, rated.length),
            "score /2": rated.length ? (score / rated.length).toFixed(2) : "–",
          };
        })()
      : {}),
  });
}
console.table([storedRow, ...rows]);

const mix = {};
for (const o of out.filter((o) => !o.error)) { mix[o.arm] ??= {}; mix[o.arm][o.param] = (mix[o.arm][o.param] ?? 0) + 1; }
console.log("Parameter mix:", JSON.stringify(mix, null, 1));
const errs = out.filter((o) => o.error);
if (errs.length) console.log("Errors:", [...new Set(errs.map((e) => `${e.arm}: ${e.error}`))].slice(0, 5).join("\n"));

const dir = path.join(REPO_ROOT, "tmp/grind-move-on");
await fs.mkdir(dir, { recursive: true });
await fs.writeFile(path.join(dir, `${LABEL}.json`), JSON.stringify({ arms: arms.map((a) => a.label), summary: [storedRow, ...rows], results: out.map(({ prompt, raw, ...o }) => ({ ...o, raw })) }, null, 1));
const txt = picked.map((c) => {
  const lines = [`== ${c.brew.createdAt.slice(0, 10)} ${c.coffee.name} (${c.brew.brewMethod}) [${c.label}] q=${NEW.qualityLabel(c.brew.quality)} notes: ${c.brew.tastingNotes ?? ""}`, ...c.grindCheck.map((l) => `   ${l}`)];
  if (c.stored) lines.push(`   stored: ${c.stored.parameter}: ${c.stored.action}`);
  for (const o of out.filter((o) => o.id === c.brew.id)) lines.push(`   ${o.arm}: ${o.error ? `ERROR ${o.error}` : `[${o.count}] ${o.param}: ${o.action} | ${o.reasoning}${o.rating ? `\n      judge: ${o.rating}: ${o.judgeReason}` : ""}`}`);
  return lines.join("\n");
}).join("\n\n");
await fs.writeFile(path.join(dir, `${LABEL}.txt`), txt);
if (JUDGE) console.log(`Judge cost $${judged.filter((j, i, a) => a.findIndex((x) => x.id === j.id) === i).reduce((a, j) => a + j.cost, 0).toFixed(2)}`);
console.log(`Wrote tmp/grind-move-on/${LABEL}.json and .txt`);
