// Local Anesthetic Drug Constants
// Concentrations: percentage (%) means g/100mL, so 2% = 20mg/mL
// Epinephrine ratios: 1:100,000 = 0.01mg/mL = 10mcg/mL

// Available epinephrine concentration ratios
export const EPI_RATIOS = {
  '1:50,000':  0.02,
  '1:80,000':  0.0125,
  '1:100,000': 0.01,
  '1:200,000': 0.005,
};

// CDC weight-for-age reference data (3rd-97th percentile, sex-averaged)
// Used for weight validation only, not drug restrictions
const WEIGHT_FOR_AGE = [
  { minMonths: 6,   maxMonths: 11,  min: 5,  max: 13 },
  { minMonths: 12,  maxMonths: 35,  min: 6,  max: 20 },
  { minMonths: 36,  maxMonths: 71,  min: 10, max: 30 },
  { minMonths: 72,  maxMonths: 143, min: 15, max: 55 },
  { minMonths: 144, maxMonths: 215, min: 25, max: 100 },
];

// Elimination half-lives in minutes, used ONLY by the time-adjusted burden estimate
// (see remainingFraction). Each is the SLOW end of the range this file already records in
// the `halfLife` string, because a longer half-life decays less and is therefore the
// conservative choice for a figure whose error direction matters.
//
// A drug with no `halfLifeMin` never decays. That is deliberate: an unknown half-life must
// not silently become "it has all gone".
export const LOCAL_ANESTHETICS = [
  {
    id: 'lidocaine-2-epi-100k',
    name: 'Lidocaine 2%',
    epiRatio: '1:100,000',
    concentration: 20, // mg/mL (2% = 20mg/mL)
    // TODO(verify): this file carried no half-life for lidocaine. 120 min is the slow end of
    // the commonly cited 1.5-2 h elimination half-life. Confirm before relying on the
    // time-adjusted figure for lidocaine.
    halfLifeMin: 120,
    // Adult defaults (backward compatible)
    maxDosePerKg: 7,
    absoluteMax: 500,
    epiConcentration: 0.01, // mg/mL (1:100,000)
    carpuleSize: 1.7, // mL
    color: 'blue',
    category: 'amide',
    onset: '2-4 min',
    duration: '2.5-3.5 hrs',
    mrd: {
      adult:   { maxDosePerKg: 7.0, absoluteMax: 500 },
      pedAAPD: { maxDosePerKg: 4.4, absoluteMax: 300 },
      pedFDA:  { maxDosePerKg: 7.0, absoluteMax: 500 },
    },
    availableEpiRatios: ['1:50,000', '1:80,000', '1:100,000', '1:200,000'],
    defaultEpiRatio: '1:100,000',
    pediatric: {
      // Age restrictions by MRD standard
      fda:  { minAgeMonths: 6 },   // No specific FDA age restriction; app minimum is 6mo
      aapd: { minAgeMonths: 6 },   // AAPD lists for all pediatric ages
    }
  },
  {
    id: 'articaine-4-epi-100k',
    name: 'Articaine 4%',
    epiRatio: '1:100,000',
    concentration: 40,
    maxDosePerKg: 7,
    absoluteMax: 500,
    epiConcentration: 0.01,
    carpuleSize: 1.7,
    color: 'emerald',
    category: 'amide',
    onset: '1-9 min',
    duration: '1-2 hrs',
    halfLife: '44 min',
    halfLifeMin: 44,
    mrd: {
      adult:   { maxDosePerKg: 7.0, absoluteMax: 500 },
      pedAAPD: { maxDosePerKg: 7.0, absoluteMax: 500 },
      pedFDA:  { maxDosePerKg: 7.0, absoluteMax: 500 },
    },
    availableEpiRatios: ['1:100,000', '1:200,000'],
    defaultEpiRatio: '1:100,000',
    pediatric: {
      // FDA label: not recommended <4 years. AAPD lists it with footnote re manufacturer rec.
      fda:  { minAgeMonths: 48 },  // 4 years per FDA labeling
      aapd: { minAgeMonths: 6 },   // AAPD does not restrict by age
    }
  },
  {
    id: 'bupivacaine-05-epi-200k',
    name: 'Bupivacaine 0.5%',
    family: 'bupivacaine',
    epiRatio: '1:200,000',
    concentration: 5,
    maxDosePerKg: 2,
    absoluteMax: 90,
    epiConcentration: 0.005,
    carpuleSize: 1.8,
    color: 'amber',
    category: 'amide',
    onset: '2-10 min',
    duration: 'up to 7 hrs',
    halfLife: '2.7 hrs',
    halfLifeMin: 162,          // 2.7 h
    mrd: {
      adult:   { maxDosePerKg: 2.0, absoluteMax: 90 },
      pedAAPD: { maxDosePerKg: 1.3, absoluteMax: 90 },
      pedFDA:  { maxDosePerKg: 2.0, absoluteMax: 90 },
    },
    availableEpiRatios: ['1:200,000'],
    defaultEpiRatio: '1:200,000',
    pediatric: {
      // Both FDA and AAPD: not recommended <12 years
      fda:  { minAgeMonths: 144 }, // 12 years
      aapd: { minAgeMonths: 144 }, // 12 years (AAPD: "long-acting LA not recommended for children")
      warnings: { general: 'Risk of prolonged soft tissue numbness and self-inflicted injury.' },
    }
  },
  {
    id: 'mepivacaine-3-plain',
    name: 'Mepivacaine 3%',
    epiRatio: 'Plain',
    concentration: 30,
    maxDosePerKg: 6.6,
    absoluteMax: 400,
    epiConcentration: 0,
    carpuleSize: 1.7,
    color: 'purple',
    category: 'amide',
    onset: '0.5-4 min',
    duration: '20-40 min',
    halfLife: '1.9-3.2 hrs',
    halfLifeMin: 192,          // 3.2 h, the slow end of the recorded range
    mrd: {
      adult:   { maxDosePerKg: 6.6, absoluteMax: 400 },
      pedAAPD: { maxDosePerKg: 4.4, absoluteMax: 300 },
      pedFDA:  { maxDosePerKg: 6.6, absoluteMax: 400 },
    },
    availableEpiRatios: [],
    defaultEpiRatio: null,
    pediatric: {
      fda:  { minAgeMonths: 6 },
      aapd: { minAgeMonths: 6 },
      warnings: { infantMonths: 12, infantWarning: 'Immature hepatic CYP enzymes — use lowest effective dose.' },
    }
  },
  {
    id: 'prilocaine-4-plain',
    name: 'Prilocaine 4%',
    epiRatio: 'Plain',
    concentration: 40,
    // Systemic LAST ceiling (FDA Citanest label: 8 mg/kg, max 600 mg) — the value used in the
    // additive LA-toxicity sum. Methemoglobinemia is a SEPARATE, prilocaine-specific axis (see
    // `methemoglobinemia` below) and is intentionally NOT folded into this systemic ceiling.
    maxDosePerKg: 8,
    absoluteMax: 600,
    epiConcentration: 0,
    carpuleSize: 1.8,
    color: 'cyan',
    category: 'amide',
    onset: '2-3 min',
    duration: '20 min - 2.5 hrs',
    halfLife: '1.6 hrs',
    halfLifeMin: 96,           // 1.6 h
    // SYSTEMIC (LAST) ceilings only — methemoglobinemia is handled separately (see below) and is
    // never folded in here. FDA systemic label = 8 mg/kg / 600 mg, applied across ages (min(mg/kg*wt,
    // cap) naturally lowers the absolute limit in small children, so no child>adult inversion). AAPD
    // publishes no prilocaine dose, so the conservative mode uses Malamed's plain-prilocaine 6 mg/kg
    // with the systemic 600 mg cap (NOT the 400 mg methemoglobinemia cap).
    mrd: {
      adult:   { maxDosePerKg: 8.0, absoluteMax: 600 },
      pedAAPD: { maxDosePerKg: 6.0, absoluteMax: 600 },
      pedFDA:  { maxDosePerKg: 8.0, absoluteMax: 600 },
    },
    availableEpiRatios: [],
    defaultEpiRatio: null,
    // Methemoglobinemia: a SEPARATE toxicity axis, specific to prilocaine (o-toluidine metabolite).
    // NOT additive with other amides' systemic LAST, so it is tracked independently of the dose sum
    // and applied in ALL modes (not tied to the FDA/AAPD toggle). Cap: Citanest Plain monograph
    // "no more than 400 mg per procedure" (cyanosis reported >400 mg); stricter 2.5 mg/kg in
    // children <6 yr (Guay 2009 / conservative pediatric practice). See getMethemoglobinemiaCap().
    methemoglobinemia: {
      absoluteCapMg: 400,
      childMaxDosePerKg: 2.5,
      childMaxAgeMonths: 72, // <6 years
      warning: 'Methemoglobinemia risk (o-toluidine metabolite). Monitor for cyanosis or low SpO₂ unresponsive to oxygen; keep methylene blue available. Avoid in congenital methemoglobinemia or G6PD deficiency.',
    },
    pediatric: {
      // FDA dental label: no specific age cutoff, but methemoglobinemia risk is documented.
      // AAPD: prilocaine is relatively contraindicated in metHb-susceptible patients (G6PD
      //   deficiency, anemia, very young); AAPD does NOT publish a prilocaine mg/kg dose.
      fda:  { minAgeMonths: 12 },  // Restricted <1yr (methemoglobinemia risk in infants)
      aapd: { minAgeMonths: 12 },  // Restricted <1yr
    }
  },
  {
    // EXPAREL (bupivacaine liposome injectable suspension), FDA label rev. 11/2023.
    //
    // Deliberately a SEPARATE drug from bupivacaine HCl rather than a concentration of it.
    // The label forbids treating them as the same substance: "EXPAREL is not substitutable
    // with other bupivacaine products even if the strength is the same. Therefore, it is not
    // possible to convert a dose from other bupivacaine products to an EXPAREL dose and vice
    // versa" (PI 2.1), and its milligrams are bupivacaine FREE BASE, not HCl salt - 100 mg
    // bupivacaine HCl contains 88.6 mg free base (PI 11). So the two get separate
    // denominators, and their fractions add, which is what the additive-toxicity statement
    // in PI 7 calls for.
    id: 'exparel-13-liposomal',
    name: 'Exparel 1.3%',
    family: 'bupivacaine',
    subtitle: 'bupivacaine liposome',
    epiRatio: 'Plain',
    concentration: 13.3,       // mg/mL (PI 3)
    epiConcentration: 0,
    // Drawn from a single-dose vial, not a carpule, so the counter steps in mL (PI 3:
    // 266 mg/20 mL and 133 mg/10 mL vials).
    unit: 'mL',
    unitStep: 1,               // mL per press
    carpuleSize: 1,            // mL per step, so the shared volume math needs no special case
    vialSizesMl: [10, 20],
    // Backward-compatible adult fields (see mrd below for the authoritative figures)
    maxDosePerKg: null,
    absoluteMax: 266,
    color: 'rose',
    category: 'amide',
    onset: '~10-30 min',
    duration: 'up to 72 hrs',
    // NOT decayed by the time-adjusted estimate. Exparel is a sustained-release depot: the
    // bupivacaine released from it "has a different pharmacokinetic and systemic profile
    // relative to other bupivacaine products" (PI 11), and the label says to avoid additional
    // local anesthetic for 96 hours afterwards (PI 5.2, 7). Its contribution therefore
    // persists past the whole appointment and must never shrink with elapsed time.
    noDecay: true,
    noDecayReason: 'Sustained release - exposure persists for days (PI 5.2, 11)',
    mrd: {
      // Adults: a flat ceiling with no mg/kg figure in the label at all (PI 2.2), so
      // maxDosePerKg is null and getEffectiveMaxMg returns the cap regardless of weight.
      adult:   { maxDosePerKg: null, absoluteMax: 266 },
      // Ages 6 to <17: 4 mg/kg up to a maximum of 266 mg (PI 2.2).
      pedFDA:  { maxDosePerKg: 4.0,  absoluteMax: 266 },
      // AAPD publishes no Exparel dose; the FDA pediatric figure is used in both modes.
      pedAAPD: { maxDosePerKg: 4.0,  absoluteMax: 266 },
    },
    availableEpiRatios: [],
    defaultEpiRatio: null,
    // Not recommended in pregnancy (PI 5.2) - a hard block, not an epinephrine adjustment.
    contraindications: {
      pregnant: 'Not recommended in pregnant patients (PI 5.2)',
    },
    // Sequencing rules from the label. These are not dose ceilings and take no part in the
    // fraction sum; they are surfaced as warnings when the relevant drugs are both present.
    sequencing: {
      bupivacaineRatioMax: 2,  // mg bupivacaine HCl : mg Exparel must not exceed 1:2 (PI 2.5, 7)
      nonBupivacaineDelayMin: 20, // Exparel follows lidocaine/other non-bupivacaine LA by >=20 min (PI 2.5, 7)
      avoidFurtherLaHours: 96, // avoid additional local anesthetic for 96 h afterwards (PI 5.2, 7)
    },
    pediatric: {
      // Infiltration is established for ages 6 and older; not recommended under 6 (PI 1, 5.2, 8.4).
      fda:  { minAgeMonths: 72 },
      aapd: { minAgeMonths: 72 },
      warnings: {
        general: 'Single administration only (PI 2.1). Avoid additional local anesthetic within 96 hours (PI 5.2).',
      },
    }
  }
];

// Epinephrine limits
export const EPINEPHRINE_LIMITS = {
  healthy: 0.2,           // mg (200 mcg) — healthy (all ages)
  cardiac: 0.04,          // mg (40 mcg) — cardiac/compromised (all ages)
  pregnant: 0.04,         // mg (40 mcg) — pregnant (same as cardiac)
};

// --- Helper functions ---

/**
 * Check if a drug is available for the given age.
 * Uses the stricter of FDA and AAPD restrictions (higher minAgeMonths).
 */
export function isDrugAvailable(drug, ageMonths, context = {}) {
  const minAge = Math.max(drug.pediatric.fda.minAgeMonths, drug.pediatric.aapd.minAgeMonths);
  if (ageMonths < minAge) return false;
  return !getContraindication(drug, context);
}

/**
 * A label contraindication that blocks the drug outright for this patient, or null.
 * Separate from the age floor and from epinephrine limits: pregnancy lowers the epi cap for
 * every drug, but for Exparel the label withholds the drug itself (PI 5.2).
 */
export function getContraindication(drug, context = {}) {
  const ci = drug.contraindications;
  if (!ci) return null;
  if (ci.pregnant && context.isPregnant) return ci.pregnant;
  return null;
}

/**
 * Get the restriction reason for a drug at the given age, or null if available.
 */
export function getDrugRestrictionReason(drug, ageMonths) {
  const fdaMin = drug.pediatric.fda.minAgeMonths;
  const aapdMin = drug.pediatric.aapd.minAgeMonths;
  const minAge = Math.max(fdaMin, aapdMin);
  if (ageMonths >= minAge) return null;

  const years = Math.round(minAge / 12);
  if (drug.id === 'articaine-4-epi-100k') return `Not recommended under ${years} years (FDA)`;
  if (drug.id === 'bupivacaine-05-epi-200k') return `Not recommended under ${years} years (FDA + AAPD)`;
  if (drug.id === 'prilocaine-4-plain') return 'Methemoglobinemia risk — not recommended under 1 year';
  return `Not recommended under ${years} years`;
}

/**
 * Get the effective MRD (maxDosePerKg and absoluteMax) for a drug
 * given the patient context.
 */
export function getEffectiveMrd(drug, patientType, mrdStandard) {
  // SYSTEMIC LAST ceiling only. Methemoglobinemia is a separate, prilocaine-specific axis
  // (see getMethemoglobinemiaCap) and is deliberately NOT applied to this systemic denominator.
  if (patientType === 'adult') {
    return drug.mrd.adult;
  }
  const key = mrdStandard === 'aapd' ? 'pedAAPD' : 'pedFDA';
  return drug.mrd[key];
}

/**
 * The systemic-LAST denominator in milligrams: the most of this drug this patient may have
 * in one appointment.
 *
 * This is the single place that turns an MRD into a number. A drug whose maxDosePerKg is
 * null is CAP-ONLY - the label gives a flat ceiling and no mg/kg figure, as Exparel does for
 * adults (PI 2.2) - so weight does not enter and the cap is returned as it stands.
 */
export function getEffectiveMaxMg(drug, patientType, mrdStandard, weightKg) {
  const mrd = getEffectiveMrd(drug, patientType, mrdStandard);
  if (mrd.maxDosePerKg == null) return mrd.absoluteMax;
  if (!weightKg || weightKg <= 0) return 0;
  return Math.min(mrd.maxDosePerKg * weightKg, mrd.absoluteMax);
}

/**
 * The fraction of a dose still aboard after `minutesElapsed`, by first-order elimination.
 *
 * Returns 1 - no decay at all - for a drug marked noDecay and for a drug with no recorded
 * half-life. Both defaults err the same way: toward counting the whole dose.
 */
export function remainingFraction(drug, minutesElapsed) {
  if (!drug || drug.noDecay) return 1;
  const halfLife = drug.halfLifeMin;
  if (!halfLife || halfLife <= 0) return 1;
  if (!minutesElapsed || minutesElapsed <= 0) return 1;
  return Math.pow(0.5, minutesElapsed / halfLife);
}

/**
 * Methemoglobinemia dose cap (mg) for a drug, or null if the drug carries no metHb risk.
 * This is a SEPARATE axis from the additive LAST sum and is applied in ALL modes (independent
 * of the FDA/AAPD toggle). Among this app's injectables, only prilocaine has a metHb descriptor.
 */
export function getMethemoglobinemiaCap(drug, weightKg, ageMonths) {
  const m = drug.methemoglobinemia;
  if (!m) return null;
  let cap = m.absoluteCapMg;
  // Stricter weight-based cap in young children (e.g., 2.5 mg/kg <6 yr).
  if (weightKg > 0 && ageMonths != null && ageMonths < m.childMaxAgeMonths) {
    cap = Math.min(cap, m.childMaxDosePerKg * weightKg);
  }
  return cap;
}

/**
 * Compute the epinephrine limit for the current patient context.
 */
export function getEpiLimit(patientType, isCardiac, isPregnant, weightKg) {
  if (isCardiac) return EPINEPHRINE_LIMITS.cardiac;
  if (isPregnant) return EPINEPHRINE_LIMITS.pregnant;
  return EPINEPHRINE_LIMITS.healthy;
}

/**
 * Get warnings for a drug at the given age.
 * Returns an array of warning strings.
 */
export function getDrugWarnings(drug, ageMonths, mrdStandard) {
  const warnings = [];

  // General warnings (e.g., bupivacaine soft tissue injury)
  if (drug.pediatric.warnings?.general) {
    warnings.push(drug.pediatric.warnings.general);
  }

  // Infant hepatic immaturity warning (mepivacaine)
  if (drug.pediatric.warnings?.infantMonths && ageMonths < drug.pediatric.warnings.infantMonths) {
    warnings.push(drug.pediatric.warnings.infantWarning);
  }

  // Methemoglobinemia is handled as a separate prilocaine-specific axis (getMethemoglobinemiaCap),
  // surfaced on the drug card in all modes — intentionally not part of these pediatric warnings.

  return warnings;
}

/**
 * Validate weight against expected CDC range for age.
 * Returns null if valid, or a warning string if outside range.
 */
export function validateWeightForAge(ageMonths, weightKg) {
  if (!ageMonths || ageMonths < 6 || !weightKg || weightKg <= 0) return null;

  const range = WEIGHT_FOR_AGE.find(r => ageMonths >= r.minMonths && ageMonths <= r.maxMonths);
  if (!range) return null;

  if (weightKg < range.min || weightKg > range.max) {
    let msg = `Weight of ${weightKg.toFixed(1)} kg is outside the typical range (${range.min}-${range.max} kg) for this age.`;
    if (weightKg > 40) {
      msg += ' Consider switching to Adult dosing.';
    }
    return msg;
  }
  return null;
}

/**
 * Get the effective epi concentration for a drug, considering user overrides.
 */
export function getEffectiveEpiConcentration(drug, epiOverrides) {
  if (!drug.availableEpiRatios || drug.availableEpiRatios.length === 0) {
    return drug.epiConcentration;
  }
  const selectedRatio = epiOverrides?.[drug.id];
  if (selectedRatio && EPI_RATIOS[selectedRatio] !== undefined) {
    return EPI_RATIOS[selectedRatio];
  }
  return drug.epiConcentration;
}

/**
 * Convert age input to months for internal use.
 * Accepts { years, months } object.
 */
export function ageToMonths(years, months = 0) {
  return (years || 0) * 12 + (months || 0);
}
