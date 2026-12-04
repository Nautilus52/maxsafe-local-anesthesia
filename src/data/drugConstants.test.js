import { describe, it, expect } from 'vitest';
import {
  LOCAL_ANESTHETICS,
  getEffectiveMrd,
  getEffectiveMaxMg,
  getMethemoglobinemiaCap,
  getContraindication,
  isDrugAvailable,
  remainingFraction,
} from './drugConstants';

// The systemic-LAST denominator comes from the shared helper throughout, so these tests
// cannot drift from what the calculator computes.

describe('Systemic-LAST MRD invariant — a pediatric ceiling must never exceed the adult ceiling', () => {
  // Compared as EFFECTIVE ceilings in milligrams across a range of weights rather than as
  // raw mg/kg. A cap-only drug (Exparel in adults) has no mg/kg figure to compare, so the
  // old `ped.maxDosePerKg <= adult.maxDosePerKg` form could not express the invariant for
  // it; this form covers every drug and still guards the original "a child appears to
  // tolerate more than an adult" inversion.
  const WEIGHTS = [10, 20, 40, 70, 100];
  for (const drug of LOCAL_ANESTHETICS) {
    for (const pedKey of ['fda', 'aapd']) {
      for (const weightKg of WEIGHTS) {
        it(`${drug.name}: pediatric/${pedKey} at ${weightKg} kg <= adult`, () => {
          const ped = getEffectiveMaxMg(drug, 'pediatric', pedKey, weightKg);
          const adult = getEffectiveMaxMg(drug, 'adult', pedKey, weightKg);
          expect(ped).toBeLessThanOrEqual(adult);
        });
      }
    }
    it(`${drug.name}: pediatric absoluteMax never exceeds adult`, () => {
      expect(drug.mrd.pedFDA.absoluteMax).toBeLessThanOrEqual(drug.mrd.adult.absoluteMax);
      expect(drug.mrd.pedAAPD.absoluteMax).toBeLessThanOrEqual(drug.mrd.adult.absoluteMax);
    });
  }
});

describe('Cap-only ceilings — a drug with no mg/kg figure ignores weight', () => {
  const exparel = LOCAL_ANESTHETICS.find((d) => d.id === 'exparel-13-liposomal');

  it('Exparel exists and is drawn in mL from a vial, not in carpules', () => {
    expect(exparel).toBeDefined();
    expect(exparel.unit).toBe('mL');
    expect(exparel.concentration).toBe(13.3);        // PI 3
    expect(exparel.vialSizesMl).toEqual([10, 20]);   // 133 mg and 266 mg
  });

  it('3 mL is the 39.9 mg in the reference note', () => {
    expect(3 * exparel.concentration).toBeCloseTo(39.9, 5);
  });

  it('adults get the flat 266 mg cap whatever they weigh (PI 2.2)', () => {
    expect(getEffectiveMaxMg(exparel, 'adult', 'fda', 40)).toBe(266);
    expect(getEffectiveMaxMg(exparel, 'adult', 'fda', 70)).toBe(266);
    expect(getEffectiveMaxMg(exparel, 'adult', 'fda', 120)).toBe(266);
  });

  it('children get 4 mg/kg up to 266 mg (PI 2.2)', () => {
    expect(getEffectiveMaxMg(exparel, 'pediatric', 'fda', 20)).toBe(80);
    expect(getEffectiveMaxMg(exparel, 'pediatric', 'fda', 70)).toBe(266); // min(280, 266)
  });

  it('a weight-based drug still needs a weight; a cap-only one does not', () => {
    const lido = LOCAL_ANESTHETICS.find((d) => d.id === 'lidocaine-2-epi-100k');
    expect(getEffectiveMaxMg(lido, 'adult', 'fda', 0)).toBe(0);
    expect(getEffectiveMaxMg(exparel, 'adult', 'fda', 0)).toBe(266);
  });
});

describe('Contraindications — withholding the drug, not adjusting a number', () => {
  const exparel = LOCAL_ANESTHETICS.find((d) => d.id === 'exparel-13-liposomal');
  const adultAge = 480;

  it('Exparel is not available in pregnancy (PI 5.2)', () => {
    expect(isDrugAvailable(exparel, adultAge, { isPregnant: true })).toBe(false);
    expect(getContraindication(exparel, { isPregnant: true })).toMatch(/pregnant/i);
  });

  it('and is available otherwise, from 6 years (PI 1, 5.2, 8.4)', () => {
    expect(isDrugAvailable(exparel, adultAge, { isPregnant: false })).toBe(true);
    expect(isDrugAvailable(exparel, 72, {})).toBe(true);   // 6 yr
    expect(isDrugAvailable(exparel, 71, {})).toBe(false);  // just under
  });

  it('pregnancy does not withhold the other amides', () => {
    for (const drug of LOCAL_ANESTHETICS) {
      if (drug.id === 'exparel-13-liposomal') continue;
      expect(getContraindication(drug, { isPregnant: true })).toBeNull();
    }
  });
});

describe('Elimination — what decays and what must not', () => {
  const lido = LOCAL_ANESTHETICS.find((d) => d.id === 'lidocaine-2-epi-100k');
  const artic = LOCAL_ANESTHETICS.find((d) => d.id === 'articaine-4-epi-100k');
  const exparel = LOCAL_ANESTHETICS.find((d) => d.id === 'exparel-13-liposomal');

  it('one half-life leaves half aboard', () => {
    expect(remainingFraction(artic, artic.halfLifeMin)).toBeCloseTo(0.5, 10);
    expect(remainingFraction(lido, lido.halfLifeMin * 2)).toBeCloseTo(0.25, 10);
  });

  it('nothing has gone at time zero, or going backwards', () => {
    expect(remainingFraction(lido, 0)).toBe(1);
    expect(remainingFraction(lido, -30)).toBe(1);
  });

  it('Exparel never decays — it outlasts the appointment (PI 5.2, 11)', () => {
    expect(exparel.noDecay).toBe(true);
    expect(remainingFraction(exparel, 600)).toBe(1);
  });

  it('a drug with no recorded half-life never decays either', () => {
    expect(remainingFraction({ halfLifeMin: null }, 600)).toBe(1);
    expect(remainingFraction({}, 600)).toBe(1);
  });

  it('every decaying drug has a half-life, and it is a positive number of minutes', () => {
    for (const drug of LOCAL_ANESTHETICS) {
      if (drug.noDecay) continue;
      expect(typeof drug.halfLifeMin).toBe('number');
      expect(drug.halfLifeMin).toBeGreaterThan(0);
    }
  });
});

describe('Prilocaine 4% plain — LAST sum uses the systemic ceiling, not the metHb cap', () => {
  const prilo = LOCAL_ANESTHETICS.find((d) => d.id === 'prilocaine-4-plain');

  it('LAST ceilings are systemic (8/600 FDA, 6/600 conservative) — never the 400 mg metHb cap', () => {
    expect(prilo.mrd.adult).toEqual({ maxDosePerKg: 8.0, absoluteMax: 600 });
    expect(prilo.mrd.pedFDA).toEqual({ maxDosePerKg: 8.0, absoluteMax: 600 });
    expect(prilo.mrd.pedAAPD).toEqual({ maxDosePerKg: 6.0, absoluteMax: 600 });
  });

  it('no child>adult inversion at 70 kg: adult and 5yr-FDA share the systemic ceiling (both 560 mg)', () => {
    const adultMax = getEffectiveMaxMg(prilo, 'adult', 'fda', 70);
    const pedFdaMax = getEffectiveMaxMg(prilo, 'pediatric', 'fda', 70);
    expect(adultMax).toBe(560); // min(8*70, 600)
    expect(pedFdaMax).toBe(560);
    expect(pedFdaMax).toBeLessThanOrEqual(adultMax);
  });

  it('AAPD mode no longer collapses prilocaine LAST onto a metHb cap (the old conflation bug)', () => {
    expect(getEffectiveMrd(prilo, 'pediatric', 'aapd')).toEqual({ maxDosePerKg: 6.0, absoluteMax: 600 });
  });
});

describe('Methemoglobinemia — separate, prilocaine-only axis, applied in all modes', () => {
  const prilo = LOCAL_ANESTHETICS.find((d) => d.id === 'prilocaine-4-plain');

  it('only prilocaine carries a metHb cap; every other amide returns null', () => {
    for (const drug of LOCAL_ANESTHETICS) {
      const cap = getMethemoglobinemiaCap(drug, 70, 480);
      if (drug.id === 'prilocaine-4-plain') expect(cap).toBe(400);
      else expect(cap).toBeNull();
    }
  });

  it('older child / adult uses the 400 mg Citanest Plain absolute cap', () => {
    expect(getMethemoglobinemiaCap(prilo, 70, 480)).toBe(400); // adult
    expect(getMethemoglobinemiaCap(prilo, 40, 120)).toBe(400); // 10 yr, 40 kg (>=6 yr)
  });

  it('young child (<6 yr) uses the stricter 2.5 mg/kg cap', () => {
    expect(getMethemoglobinemiaCap(prilo, 20, 60)).toBe(50);  // 5 yr, 20 kg: min(400, 2.5*20)
    expect(getMethemoglobinemiaCap(prilo, 70, 60)).toBe(175); // min(400, 2.5*70)
  });

  it('reported case (70 kg, 360 mg): metHb 90% adult / 206% at 5 yr, while LAST stays 64% either age', () => {
    // metHb axis (separate from the additive sum)
    expect((360 / getMethemoglobinemiaCap(prilo, 70, 480)) * 100).toBeCloseTo(90.0, 1); // adult
    expect((360 / getMethemoglobinemiaCap(prilo, 70, 60)) * 100).toBeCloseTo(205.7, 1); // 5 yr
    // LAST axis (additive-sum denominator) — age-consistent, no inversion
    expect((360 / getEffectiveMaxMg(prilo, 'adult', 'fda', 70)) * 100).toBeCloseTo(64.3, 1);
    expect((360 / getEffectiveMaxMg(prilo, 'pediatric', 'fda', 70)) * 100).toBeCloseTo(64.3, 1);
  });
});
