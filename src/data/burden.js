// Cumulative local-anaesthetic burden across one appointment.
//
// Everything here is pure, so the numbers can be tested without rendering anything.
//
// TWO FIGURES, AND WHY THERE ARE TWO
// ----------------------------------
// `administeredPct` is the sum of each drug's milligrams over its own maximum recommended
// dose. It is the figure the MRD actually speaks to, and it is the one the gauge is keyed
// to. Time plays no part in it.
//
// `adjustedPct` is the same sum with each dose reduced by first-order elimination over the
// time since it was given. It exists because toxicity is a plasma-concentration event
// rather than a cumulative-dose one - the EXPAREL label puts it plainly in PI 10: "Acute
// emergencies from local anesthetics are generally related to high plasma concentrations" -
// so 300 mg now and 300 mg in four hours is not the exposure that 600 mg at once would be.
//
// It is an ESTIMATE AND NOT A PERMISSION. No FDA label or AAPD guideline sanctions
// exceeding an MRD because time has passed, MRDs are not plasma models, and a one-
// compartment decay starting at the moment of injection is optimistic in the first
// half-hour because absorption is still going on. It is reported beside the administered
// figure, never in place of it, so that the reasoning is visible and recorded rather than
// done in someone's head.
//
// THREE THINGS NEVER DECAY
//   - Exparel, a sustained-release depot whose exposure outlasts the appointment (PI 5.2, 11).
//   - Methemoglobinaemia, a cumulative metabolite effect rather than a concentration one.
//   - Epinephrine, whose ceiling is a per-appointment cardiovascular limit.

import {
  LOCAL_ANESTHETICS,
  EPI_RATIOS,
  getEffectiveMaxMg,
  getMethemoglobinemiaCap,
  getEpiLimit,
  remainingFraction,
} from './drugConstants.js';   // extension kept so plain Node can import this, not just Vite

const EXPAREL_ID = 'exparel-13-liposomal';

const byId = (id) => LOCAL_ANESTHETICS.find((d) => d.id === id);

/**
 * Flatten rounds into one entry per drug + concentration + round.
 * A round is `{ atMinutes, carpules: { [drugId]: { [ratio]: count } } }`.
 */
export function flattenRounds(rounds) {
  const out = [];
  (rounds || []).forEach((round, roundIndex) => {
    const at = round.atMinutes || 0;
    Object.entries(round.carpules || {}).forEach(([drugId, byRatio]) => {
      const drug = byId(drugId);
      if (!drug) return;
      Object.entries(byRatio || {}).forEach(([ratio, count]) => {
        if (!count || count <= 0) return;
        const volumeMl = count * drug.carpuleSize;
        const epiConc = ratio === 'plain' ? 0 : (EPI_RATIOS[ratio] || 0);
        out.push({
          roundIndex,
          atMinutes: at,
          drugId,
          drug,
          drugName: drug.name,
          epiRatio: ratio,
          count,
          volumeMl,
          mgDelivered: volumeMl * drug.concentration,
          epiDelivered: volumeMl * epiConc,
          color: drug.color,
        });
      });
    });
  });
  return out;
}

/**
 * Label sequencing rules that are not dose ceilings and so take no part in the sum.
 */
export function sequencingWarnings(entries) {
  const warnings = [];
  const exparel = entries.filter((e) => e.drugId === EXPAREL_ID);
  if (!exparel.length) return warnings;

  const exparelMg = exparel.reduce((s, e) => s + e.mgDelivered, 0);
  const rules = byId(EXPAREL_ID).sequencing;

  // PI 2.5 / 7: bupivacaine HCl to Exparel must not exceed 1:2 by milligram.
  const bupiMg = entries
    .filter((e) => e.drug.family === 'bupivacaine' && e.drugId !== EXPAREL_ID)
    .reduce((s, e) => s + e.mgDelivered, 0);
  if (bupiMg > 0) {
    const allowed = exparelMg / rules.bupivacaineRatioMax;
    if (bupiMg > allowed + 1e-9) {
      warnings.push({
        key: 'bupi-ratio',
        severity: 'high',
        text: `Bupivacaine HCl ${bupiMg.toFixed(1)} mg exceeds the 1:2 ratio with Exparel ` +
              `${exparelMg.toFixed(1)} mg - the label allows up to ${allowed.toFixed(1)} mg ` +
              `when admixed or given immediately before (PI 2.5, 7).`,
      });
    }
  }

  // PI 2.5 / 7: Exparel must follow a non-bupivacaine local by at least 20 minutes.
  const earliestExparel = Math.min(...exparel.map((e) => e.atMinutes));
  const tooClose = entries.filter(
    (e) => e.drug.family !== 'bupivacaine' &&
           e.atMinutes > earliestExparel - rules.nonBupivacaineDelayMin &&
           e.atMinutes <= earliestExparel
  );
  if (tooClose.length) {
    const names = [...new Set(tooClose.map((e) => e.drugName))].join(', ');
    warnings.push({
      key: 'exparel-delay',
      severity: 'high',
      text: `Exparel should follow ${names} by at least ` +
            `${rules.nonBupivacaineDelayMin} minutes; a non-bupivacaine local may release ` +
            `bupivacaine from the liposomes (PI 2.5, 7). If the delay was kept, put the ` +
            `Exparel in a later round so the record shows it.`,
    });
  }

  return warnings;
}

const EMPTY = (epiLimit) => ({
  byDrug: [],
  administeredPct: 0,
  adjustedPct: 0,
  anyDecay: false,
  elapsedMinutes: 0,
  totalEpi: 0,
  epiLimit,
  epiPct: 0,
  metHb: { percent: 0, mg: 0, cap: 0, drugName: null },
  activeDrugCount: 0,
  warnings: [],
});

/**
 * The whole picture for one appointment.
 *
 * `rounds`  - doses grouped by when they were given, each with `atMinutes` from the first.
 * `context` - { weightKg, patientType, mrdStandard, ageMonths, isCardiac, isPregnant,
 *              nowMinutes }. `nowMinutes` defaults to the latest round, so the newest dose
 *              is counted whole and earlier ones have decayed by the gap.
 */
export function computeBurden(rounds, context = {}) {
  const {
    weightKg, patientType, mrdStandard, ageMonths, isCardiac, isPregnant,
  } = context;
  const epiLimit = getEpiLimit(patientType, isCardiac, isPregnant, weightKg);

  const entries = flattenRounds(rounds);
  if (!entries.length) return EMPTY(epiLimit);

  const nowMinutes = context.nowMinutes != null
    ? context.nowMinutes
    : entries.reduce((m, e) => Math.max(m, e.atMinutes), 0);

  const totals = {};
  let totalEpi = 0;

  entries.forEach((e) => {
    if (!totals[e.drugId]) {
      totals[e.drugId] = {
        drugId: e.drugId, drug: e.drug, drugName: e.drugName, color: e.color,
        administeredMg: 0, adjustedMg: 0,
      };
    }
    const t = totals[e.drugId];
    t.administeredMg += e.mgDelivered;
    t.adjustedMg += e.mgDelivered * remainingFraction(e.drug, nowMinutes - e.atMinutes);
    totalEpi += e.epiDelivered;          // never decayed: a per-appointment ceiling
  });

  let administeredPct = 0;
  let adjustedPct = 0;
  let anyDecay = false;
  let metHb = { percent: 0, mg: 0, cap: 0, drugName: null };
  const byDrug = [];

  Object.values(totals).forEach((t) => {
    const maxMg = getEffectiveMaxMg(t.drug, patientType, mrdStandard, weightKg);
    const admFraction = maxMg > 0 ? t.administeredMg / maxMg : 0;
    const adjFraction = maxMg > 0 ? t.adjustedMg / maxMg : 0;
    administeredPct += admFraction;
    adjustedPct += adjFraction;
    if (t.adjustedMg < t.administeredMg - 1e-9) anyDecay = true;

    // Methemoglobinaemia: its own axis, on the administered total, never decayed.
    const cap = getMethemoglobinemiaCap(t.drug, weightKg, ageMonths);
    if (cap && cap > 0) {
      const pct = (t.administeredMg / cap) * 100;
      if (pct > metHb.percent) {
        metHb = { percent: pct, mg: t.administeredMg, cap, drugName: t.drugName };
      }
    }

    byDrug.push({
      drugId: t.drugId,
      drugName: t.drugName,
      color: t.color,
      decays: !t.drug.noDecay && !!t.drug.halfLifeMin,
      administeredMg: t.administeredMg,
      adjustedMg: t.adjustedMg,
      maxMg,
      administeredPct: admFraction * 100,
      adjustedPct: adjFraction * 100,
    });
  });

  return {
    byDrug,
    administeredPct: administeredPct * 100,
    adjustedPct: adjustedPct * 100,
    anyDecay,
    elapsedMinutes: nowMinutes,
    totalEpi,
    epiLimit,
    epiPct: epiLimit > 0 ? (totalEpi / epiLimit) * 100 : 0,
    metHb,
    activeDrugCount: byDrug.length,
    warnings: sequencingWarnings(entries),
  };
}
