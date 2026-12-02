import { describe, it, expect } from 'vitest';
import { computeBurden, flattenRounds, sequencingWarnings } from './burden';
import { LOCAL_ANESTHETICS } from './drugConstants';

const ADULT = {
  weightKg: 70,
  patientType: 'adult',
  mrdStandard: 'fda',
  ageMonths: 480,
  isCardiac: false,
  isPregnant: false,
};

// One round of doses at `atMinutes`.
const round = (atMinutes, carpules) => ({ atMinutes, carpules });

const LIDO = 'lidocaine-2-epi-100k';
const ARTIC = 'articaine-4-epi-100k';
const BUPI = 'bupivacaine-05-epi-200k';
const EXPAREL = 'exparel-13-liposomal';

const drug = (id) => LOCAL_ANESTHETICS.find((d) => d.id === id);

describe('The milligrams, straight from carpules', () => {
  it('reproduces the bupivacaine line of the reference note', () => {
    // 2 carpules of 0.5% bupivacaine 1:200,000, at 1.8 mL each
    const r = computeBurden([round(0, { [BUPI]: { '1:200,000': 2 } })], ADULT);
    const b = r.byDrug.find((d) => d.drugId === BUPI);
    expect(b.administeredMg).toBeCloseTo(18, 5);
    expect(r.totalEpi).toBeCloseTo(0.018, 5);
  });

  it('and the articaine line', () => {
    // 1 carpule of 4% articaine 1:100,000, at 1.7 mL
    const r = computeBurden([round(0, { [ARTIC]: { '1:100,000': 1 } })], ADULT);
    const a = r.byDrug.find((d) => d.drugId === ARTIC);
    expect(a.administeredMg).toBeCloseTo(68, 5);
    expect(r.totalEpi).toBeCloseTo(0.017, 5);
  });

  it('and both together, with the epinephrine summed', () => {
    const r = computeBurden([
      round(0, { [BUPI]: { '1:200,000': 2 }, [ARTIC]: { '1:100,000': 1 } }),
    ], ADULT);
    expect(r.totalEpi).toBeCloseTo(0.035, 5);
    expect(r.activeDrugCount).toBe(2);
  });

  it('Exparel is drawn in mL, so 3 steps is 39.9 mg', () => {
    const r = computeBurden([round(0, { [EXPAREL]: { plain: 3 } })], ADULT);
    const e = r.byDrug.find((d) => d.drugId === EXPAREL);
    expect(e.administeredMg).toBeCloseTo(39.9, 5);
    expect(e.maxMg).toBe(266);
    expect(e.administeredPct).toBeCloseTo(15.0, 1);
  });
});

describe('Two figures, and the one that governs', () => {
  it('with everything given at once they agree', () => {
    const r = computeBurden([round(0, { [LIDO]: { '1:100,000': 4 } })], ADULT);
    expect(r.administeredPct).toBeCloseTo(r.adjustedPct, 10);
    expect(r.anyDecay).toBe(false);
  });

  it('a dose one half-life ago counts half toward the adjusted figure, and whole toward the administered one', () => {
    const lido = drug(LIDO);
    const r = computeBurden([
      round(0, { [LIDO]: { '1:100,000': 4 } }),
      round(lido.halfLifeMin, { [LIDO]: { '1:100,000': 4 } }),
    ], ADULT);
    const d = r.byDrug.find((x) => x.drugId === LIDO);
    // 8 carpules x 1.7 mL x 20 mg/mL = 272 mg administered
    expect(d.administeredMg).toBeCloseTo(272, 5);
    // the first four have halved: 68 + 136 = 204
    expect(d.adjustedMg).toBeCloseTo(204, 5);
    expect(r.anyDecay).toBe(true);
    expect(r.adjustedPct).toBeLessThan(r.administeredPct);
  });

  it('a long case can pass the administered ceiling while the adjusted figure stays under it', () => {
    // 70 kg adult, lidocaine 2%: 4.4 mg/kg capped at 300 -> 300 mg
    // Five rounds of 3 carpules (102 mg) two hours apart = 510 mg administered.
    const rounds = [0, 120, 240, 360, 480].map((t) => round(t, { [LIDO]: { '1:100,000': 3 } }));
    const r = computeBurden(rounds, { ...ADULT, mrdStandard: 'aapd' });
    expect(r.administeredPct).toBeGreaterThan(100);
    expect(r.adjustedPct).toBeLessThan(r.administeredPct);
    // and the administered figure is still reported in full, undiminished
    const d = r.byDrug.find((x) => x.drugId === LIDO);
    expect(d.administeredMg).toBeCloseTo(510, 5);
  });

  it('elapsed time is measured to the newest dose', () => {
    const r = computeBurden([
      round(0, { [LIDO]: { '1:100,000': 1 } }),
      round(90, { [LIDO]: { '1:100,000': 1 } }),
    ], ADULT);
    expect(r.elapsedMinutes).toBe(90);
  });
});

describe('What must never decay', () => {
  it('epinephrine is a per-appointment ceiling, however long the case runs', () => {
    const once = computeBurden([
      round(0, { [ARTIC]: { '1:100,000': 2 } }),
    ], ADULT);
    const spread = computeBurden([
      round(0, { [ARTIC]: { '1:100,000': 1 } }),
      round(300, { [ARTIC]: { '1:100,000': 1 } }),
    ], ADULT);
    expect(spread.totalEpi).toBeCloseTo(once.totalEpi, 10);
    expect(spread.epiPct).toBeCloseTo(once.epiPct, 10);
  });

  it('Exparel given hours ago still counts in full', () => {
    const r = computeBurden([
      round(0, { [EXPAREL]: { plain: 10 } }),
      round(600, { [LIDO]: { '1:100,000': 1 } }),
    ], ADULT);
    const e = r.byDrug.find((d) => d.drugId === EXPAREL);
    expect(e.administeredMg).toBeCloseTo(133, 5);
    expect(e.adjustedMg).toBeCloseTo(133, 5);
    expect(e.decays).toBe(false);
  });

  it('methemoglobinaemia is measured on the administered total, not the decayed one', () => {
    const PRILO = 'prilocaine-4-plain';
    const r = computeBurden([
      round(0, { [PRILO]: { plain: 2 } }),
      round(300, { [PRILO]: { plain: 2 } }),
    ], ADULT);
    // 4 carpules x 1.8 mL x 40 mg/mL = 288 mg, against the 400 mg Citanest cap
    expect(r.metHb.mg).toBeCloseTo(288, 5);
    expect(r.metHb.cap).toBe(400);
    expect(r.metHb.percent).toBeCloseTo(72, 1);
  });
});

describe('Label sequencing rules, which are warnings and not fractions', () => {
  it('the reference note sits inside the 1:2 bupivacaine ratio', () => {
    // 18 mg bupivacaine HCl against 39.9 mg Exparel: the allowance is 19.95 mg
    const entries = flattenRounds([
      round(0, { [BUPI]: { '1:200,000': 2 }, [EXPAREL]: { plain: 3 } }),
    ]);
    expect(sequencingWarnings(entries).some((w) => w.key === 'bupi-ratio')).toBe(false);
  });

  it('and one more carpule of bupivacaine breaks it', () => {
    const entries = flattenRounds([
      round(0, { [BUPI]: { '1:200,000': 3 }, [EXPAREL]: { plain: 3 } }),
    ]);
    const w = sequencingWarnings(entries).find((x) => x.key === 'bupi-ratio');
    expect(w).toBeDefined();
    expect(w.text).toMatch(/1:2 ratio/);
  });

  it('articaine less than 20 minutes before Exparel is called out', () => {
    const entries = flattenRounds([
      round(0, { [ARTIC]: { '1:100,000': 1 } }),
      round(10, { [EXPAREL]: { plain: 3 } }),
    ]);
    expect(sequencingWarnings(entries).some((w) => w.key === 'exparel-delay')).toBe(true);
  });

  it('and twenty minutes later is not', () => {
    const entries = flattenRounds([
      round(0, { [ARTIC]: { '1:100,000': 1 } }),
      round(20, { [EXPAREL]: { plain: 3 } }),
    ]);
    expect(sequencingWarnings(entries).some((w) => w.key === 'exparel-delay')).toBe(false);
  });

  it('bupivacaine alongside Exparel raises no delay warning - the rule is for other families', () => {
    const entries = flattenRounds([
      round(0, { [BUPI]: { '1:200,000': 1 } }),
      round(5, { [EXPAREL]: { plain: 3 } }),
    ]);
    expect(sequencingWarnings(entries).some((w) => w.key === 'exparel-delay')).toBe(false);
  });

  it('no Exparel, no sequencing warnings', () => {
    const entries = flattenRounds([round(0, { [ARTIC]: { '1:100,000': 4 } })]);
    expect(sequencingWarnings(entries)).toEqual([]);
  });
});

describe('Nothing entered', () => {
  it('reads as zero rather than throwing', () => {
    const r = computeBurden([], ADULT);
    expect(r.administeredPct).toBe(0);
    expect(r.adjustedPct).toBe(0);
    expect(r.byDrug).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('and so does a round with empty counts', () => {
    const r = computeBurden([round(0, { [LIDO]: { '1:100,000': 0 } })], ADULT);
    expect(r.activeDrugCount).toBe(0);
  });
});
