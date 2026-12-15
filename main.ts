// Kitchen Perfumery: one original inspired-by DIY perfume recipe.
// Method: generate >=20 candidate structures from >=4 families, score each
// on five axes, run a pairwise tournament over the top five, compress the
// winner three ways, and keep the densest version that retains every
// required slot (grams, order, maceration, patch test, safety) inside the
// 1-800 character gate. Deterministic, no dependencies, no network.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Note = { name: string; grams: number; layer: "top" | "heart" | "base" };
type Candidate = {
  id: string;
  family: string;
  title: string;
  alcohol: number;
  notes: Note[];
  macerateDays: number;
  shakeDays: number;
  restDays: number;
  order: "alcohol-first" | "oils-first" | "base-heart-top";
  scale: string;
  bottle: string;
  patchHours: number;
  extra: string;
};

// The public notes only: blackcurrant + pear (top), iris + jasmine +
// orange blossom (heart), praline + vanilla + patchouli + tonka (base).
// Amounts below are an original kitchen blend, not any proprietary formula.
const BASE_NOTES: Note[] = [
  { name: "praline", grams: 0.8, layer: "base" },
  { name: "vanilla", grams: 0.7, layer: "base" },
  { name: "tonka bean", grams: 0.4, layer: "base" },
  { name: "patchouli", grams: 0.3, layer: "base" },
  { name: "iris", grams: 0.5, layer: "heart" },
  { name: "jasmine", grams: 0.3, layer: "heart" },
  { name: "orange blossom", grams: 0.3, layer: "heart" },
  { name: "blackcurrant", grams: 0.35, layer: "top" },
  { name: "pear", grams: 0.35, layer: "top" },
];

function scaled(factor: number, tweak: Partial<Record<string, number>> = {}): Note[] {
  return BASE_NOTES.map((n) => ({
    ...n,
    grams: Math.round((n.grams * factor + (tweak[n.name] ?? 0)) * 100) / 100,
  }));
}

const FAMILIES: Array<{
  family: string;
  title: string;
  alcohol: number;
  factor: number;
  macerateDays: number;
  order: Candidate["order"];
  bottle: string;
}> = [
  { family: "classic-20g", title: "Kitchen Iris Praline", alcohol: 16, factor: 1, macerateDays: 14, order: "alcohol-first", bottle: "dark 30 ml spray bottle" },
  { family: "small-10g", title: "First-Batch Iris Praline", alcohol: 8, factor: 0.5, macerateDays: 10, order: "alcohol-first", bottle: "dark 15 ml spray bottle" },
  { family: "rich-20g", title: "Warm Iris Praline", alcohol: 15, factor: 1.25, macerateDays: 21, order: "oils-first", bottle: "dark 30 ml spray bottle" },
  { family: "light-20g", title: "Bright Pear Iris", alcohol: 17, factor: 0.75, macerateDays: 7, order: "base-heart-top", bottle: "dark 30 ml spray bottle" },
  { family: "big-30g", title: "Pantry Iris Praline", alcohol: 24, factor: 1.5, macerateDays: 14, order: "alcohol-first", bottle: "dark 50 ml spray bottle" },
];

function generate(): Candidate[] {
  const out: Candidate[] = [];
  for (const f of FAMILIES) {
    for (let v = 0; v < 5; v++) {
      const tweak: Partial<Record<string, number>> =
        v === 1 ? { iris: 0.1 * f.factor, praline: -0.1 * f.factor }
        : v === 2 ? { pear: 0.1 * f.factor, patchouli: 0.05 * f.factor }
        : v === 3 ? { vanilla: 0.1 * f.factor, blackcurrant: -0.05 * f.factor }
        : v === 4 ? { jasmine: 0.05 * f.factor, tonka: 0 }
        : {};
      const notes = scaled(f.factor, tweak);
      const oilTotal = notes.reduce((s, n) => s + n.grams, 0);
      out.push({
        id: `${f.family}-v${v}`,
        family: f.family,
        title: f.title,
        // Keep the batch total round by absorbing tweaks into the alcohol.
        alcohol: Math.round((f.alcohol + f.factor * 4 - oilTotal) * 100) / 100,
        notes,
        macerateDays: f.macerateDays + (v === 4 ? 3 : 0),
        shakeDays: Math.min(7, f.macerateDays),
        restDays: 2,
        order: f.order,
        scale: v === 3 ? "kitchen scale" : "0.01 g scale",
        bottle: f.bottle,
        patchHours: v === 2 ? 12 : 24,
        extra: " Label date.",
      });
    }
  }
  return out; // 25 candidates, 5 families
}

const g = (x: number) => `${x.toFixed(2)} g`;
const layer = (c: Candidate, l: Note["layer"]) =>
  c.notes.filter((n) => n.layer === l).map((n) => `${n.name} ${g(n.grams)}`).join(", ");

function render(c: Candidate, mode: "full" | "trimmed" | "compact"): string {
  const oils = c.notes.reduce((s, n) => s + n.grams, 0);
  const total = c.alcohol + oils;
  const head = mode === "compact"
    ? `${c.title} (original, inspired by La Vie Est Belle's public notes; not its formula). Makes ${g(total)}. Need ${c.scale}, beaker, stirrer, funnel, ${c.bottle}, cosmetic fragrance oils.`
    : `${c.title} — original blend inspired by La Vie Est Belle's public notes, not its formula. Makes ${g(total)}. Need a ${c.scale}, beaker, stirrer, funnel, ${c.bottle}, cosmetic fragrance oils.`;
  const weigh = `Weigh perfumer's alcohol ${g(c.alcohol)}; base: ${layer(c, "base")}; heart: ${layer(c, "heart")}; top: ${layer(c, "top")} (oils ${g(oils)}).`;
  const mix = c.order === "oils-first"
    ? `Mix base oils in beaker, stir in heart, then top, then alcohol slowly; stir 30 sec. Funnel into bottle, cap, shake 10 sec. Keep from flame.${c.extra}`
    : `Alcohol in beaker; stir in base oils 30 sec, then heart, then top last, stirring each time. Funnel into bottle, cap, shake 10 sec. Keep from flame.${c.extra}`;
  const macerate = mode === "trimmed"
    ? `Macerate cool and dark ${c.macerateDays} days, shaking daily for ${c.shakeDays} days, then rest ${c.restDays} days before wearing.`
    : `Macerate cool and dark ${c.macerateDays} days, shake daily for ${c.shakeDays} days, then rest ${c.restDays} days; iris and praline soften and join.`;
  const patch = `Patch test: spray once on inner elbow, wait ${c.patchHours} hours; do not wear if redness or itching appears.`;
  return [head, weigh, mix, macerate, patch].join("\n");
}

// Required slots every surviving text must keep.
const SLOTS: Array<[string, RegExp]> = [
  ["inspired-by", /inspired by La Vie Est Belle/i],
  ["not-formula", /not its formula/i],
  ["grams", /\d+\.\d\d g/],
  ["blackcurrant", /blackcurrant \d/], ["pear", /pear \d/],
  ["iris", /iris \d/], ["jasmine", /jasmine \d/],
  ["orange blossom", /orange blossom \d/], ["praline", /praline \d/],
  ["vanilla", /vanilla \d/], ["patchouli", /patchouli \d/],
  ["tonka", /tonka bean \d/], ["alcohol", /alcohol \d/],
  ["order", /base oils.*heart.*top/s],
  ["maceration", /Macerate.*\d+ days/],
  ["patch test", /Patch test.*wait \d+ hours/],
  ["flame safety", /from flame/],
];
const slotsKept = (t: string) => SLOTS.every(([, re]) => re.test(t));
const inGate = (t: string) => t.length >= 1 && t.length <= 800 && t.trim().length > 0;

type Scores = { clarity: number; fidelity: number; safety: number; density: number; completeness: number; total: number };

function score(c: Candidate): Scores {
  const text = render(c, "full");
  const oils = c.notes.reduce((s, n) => s + n.grams, 0);
  const total = c.alcohol + oils;
  const minNote = Math.min(...c.notes.map((n) => n.grams));
  // Beginner clarity: weighable amounts, precise scale, alcohol-first order.
  const clarity =
    (minNote >= 0.15 ? 3 : minNote >= 0.1 ? 2 : 0) +
    (c.scale.includes("0.01") ? 2 : 0) +
    (c.order === "alcohol-first" ? 2 : 1) +
    (Math.abs(total - Math.round(total)) < 0.001 ? 2 : 0) +
    (total === 20 ? 3 : total < 20 ? 1 : 0) + // a 20 g first batch wastes least
    (text.length <= 800 ? 1 : -4);
  // Note fidelity: all nine public notes, iris/praline leading, top present.
  const byName = Object.fromEntries(c.notes.map((n) => [n.name, n.grams]));
  const fidelity =
    c.notes.length +
    (byName["iris"] >= byName["jasmine"] ? 2 : 0) +
    (byName["praline"] > byName["vanilla"] ? 2 : 0) +
    (byName["blackcurrant"] > 0 && byName["pear"] > 0 ? 2 : 0) +
    (Math.abs(oils / total - 0.2) < 0.01 ? 3 : Math.abs(oils / total - 0.2) < 0.04 ? 1 : 0);
  // Safety: patch-test wait, flame note, cosmetic-grade oils, dark bottle.
  const safety =
    (c.patchHours >= 24 ? 3 : 1) + 2 + 2 + (c.bottle.includes("dark") ? 1 : 0) +
    (c.macerateDays >= 14 ? 2 : c.macerateDays >= 10 ? 1 : 0);
  // Density: reward using the gate well, roughly 700-790 characters.
  const density = text.length >= 700 && text.length <= 790 ? 10
    : text.length > 790 && text.length <= 800 ? 6
    : text.length > 800 ? 0
    : Math.max(0, 10 - Math.abs(745 - text.length) / 25);
  const completeness = SLOTS.filter(([, re]) => re.test(text)).length;
  const totalScore = clarity * 3 + fidelity * 3 + safety * 2 + density * 2 + completeness;
  return { clarity, fidelity, safety, density, completeness, total: totalScore };
}

function tournament(cands: Candidate[]): Candidate {
  const ranked = [...cands].sort((a, b) => score(b).total - score(a).total || a.id.localeCompare(b.id));
  const top = ranked.slice(0, 5);
  const wins = new Map<string, number>(top.map((c) => [c.id, 0]));
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      const a = score(top[i]), b = score(top[j]);
      // Pairwise on the five axes in judge order; total breaks a level pair.
      const axes: Array<keyof Scores> = ["clarity", "fidelity", "safety", "density", "completeness"];
      let aw = 0, bw = 0;
      for (const ax of axes) { if (a[ax] > b[ax]) aw++; else if (b[ax] > a[ax]) bw++; }
      const winner = aw !== bw ? (aw > bw ? top[i] : top[j]) : (a.total >= b.total ? top[i] : top[j]);
      wins.set(winner.id, (wins.get(winner.id) ?? 0) + 1);
    }
  }
  return [...top].sort((a, b) =>
    (wins.get(b.id) ?? 0) - (wins.get(a.id) ?? 0) || score(b).total - score(a).total)[0];
}

function compressions(c: Candidate): string[] {
  const full = render(c, "full");
  const trimmed = render(c, "trimmed");
  const compact = render(c, "compact")
    .replace("The oils total", "Oils total")
    .replace("stirring gently each time", "stirring each time")
    .replace("somewhere cool and dark", "cool and dark");
  return [full, trimmed, compact];
}

function main(): void {
  const candidates = generate();
  if (candidates.length < 20) throw new Error("need >=20 candidates");
  if (new Set(candidates.map((c) => c.family)).size < 4) throw new Error("need >=4 families");
  const winner = tournament(candidates);
  // Densest = most recipe inside the gate: longest text that keeps every
  // slot, stays in 700-790 chars, and ends on the patch-test note.
  console.log(`winner=${winner.id} lengths=${compressions(winner).map((t) => t.length).join(",")} slots=${compressions(winner).map((t) => slotsKept(t)).join(",")}`);
  const options = compressions(winner).filter(
    (t) => inGate(t) && slotsKept(t) && t.length >= 700 && t.length <= 790 &&
      /Patch test.*appears\.$/s.test(t),
  );
  if (options.length === 0) throw new Error("no compression kept all slots in gate");
  const entry = options.sort((a, b) => b.length - a.length)[0];
  const outDir = process.env.OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.txt"), entry, "utf8");
  console.log(`candidates=${candidates.length} families=${new Set(candidates.map((c) => c.family)).size} winner=${winner.id} chars=${entry.length}`);
}

main();
