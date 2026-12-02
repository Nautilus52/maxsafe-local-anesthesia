import React, { useState, useMemo } from 'react';
import { Plus, Trash2, Minus, X, Info, AlertTriangle, Clock } from 'lucide-react';
import {
  LOCAL_ANESTHETICS,
  EPI_RATIOS,
  isDrugAvailable,
  getDrugRestrictionReason,
  getEffectiveMrd,
  getEffectiveMaxMg,
  getContraindication,
  getMethemoglobinemiaCap,
  getEpiLimit,
  getDrugWarnings,
} from '../data/drugConstants';
import { computeBurden, flattenRounds } from '../data/burden';
import GasGauge from './GasGauge';
import VerificationBanner from './VerificationBanner';

// Initialize carpules: each drug gets { [defaultEpiRatio or 'plain']: 0 }
const INITIAL_CARPULES = LOCAL_ANESTHETICS.reduce((acc, drug) => ({
  ...acc,
  [drug.id]: { [drug.defaultEpiRatio || 'plain']: 0 }
}), {});

// Doses are grouped into rounds, each with the minutes elapsed since the first. One round
// is the ordinary case and looks exactly as it always did; a second one appears only when
// the clinician asks for it, on a case long enough for elimination to matter.
const INITIAL_ROUNDS = [{ atMinutes: 0, carpules: INITIAL_CARPULES }];

// Get total carpules for a drug across all concentrations
const getTotalCarpules = (drugEntry) =>
  Object.values(drugEntry || {}).reduce((sum, c) => sum + c, 0);

// The same across every round of the appointment
const getAppointmentCount = (rounds, drugId) =>
  (rounds || []).reduce((sum, r) => sum + getTotalCarpules(r.carpules[drugId]), 0);

// Get active (non-zero) concentration entries for a drug
const getActiveConcentrations = (drugEntry) =>
  Object.entries(drugEntry || {}).filter(([, count]) => count > 0);

// "2 h 40 min", "45 min"
const fmtElapsed = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} h ${rem} min` : `${h} h`;
};

export default function LocalAnesthesiaCalculator({
  weightKg, isCardiac, isPregnant, patientType, ageMonths, mrdStandard,
  hepaticStatus, renalImpairment, isDarkMode, resetKey
}) {

  // Doses by round: [{ atMinutes, carpules: { drugId: { epiRatio: count } } }]
  const [rounds, setRounds] = useState(INITIAL_ROUNDS);
  // The round the +/- buttons write into
  const [activeRound, setActiveRound] = useState(0);

  // Track which drugs have expanded concentration rows
  const [expandedConcentrations, setExpandedConcentrations] = useState({});

  // Reset when resetKey changes
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setRounds(INITIAL_ROUNDS);
    setActiveRound(0);
    setExpandedConcentrations({});
  }

  const current = rounds[activeRound] || rounds[0];
  const drugCarpules = current.carpules;

  const isPediatric = patientType === 'pediatric';

  // All drugs are always shown — restricted ones are greyed out
  const visibleDrugs = LOCAL_ANESTHETICS;

  // Every dose of the appointment, across all rounds
  const addedDrugs = useMemo(() => flattenRounds(rounds), [rounds]);

  // Write into whichever round is active
  const updateActive = (fn) => {
    setRounds(prev => prev.map((r, i) => (i === activeRound ? { ...r, carpules: fn(r.carpules) } : r)));
  };

  // Add/remove carpule for a specific drug + concentration
  const addCarpule = (drugId, epiRatio, amount = 1) => {
    // A cap-only drug (Exparel) needs no weight to have a ceiling, so it can be counted
    // before a weight is entered; everything else is weight-based.
    const drug = LOCAL_ANESTHETICS.find(d => d.id === drugId);
    const needsWeight = getEffectiveMrd(drug, patientType, mrdStandard).maxDosePerKg != null;
    if (needsWeight && (!weightKg || weightKg <= 0)) return;
    updateActive(prev => {
      const drugEntry = { ...(prev[drugId] || {}) };
      drugEntry[epiRatio] = Math.max(0, (drugEntry[epiRatio] || 0) + amount);
      return { ...prev, [drugId]: drugEntry };
    });
  };

  // A later round, for a case long enough that elimination matters
  const addRound = () => {
    setRounds(prev => {
      const last = prev[prev.length - 1];
      const next = [...prev, { atMinutes: (last.atMinutes || 0) + 60, carpules: INITIAL_CARPULES }];
      setActiveRound(next.length - 1);
      return next;
    });
  };

  const removeRound = (index) => {
    setRounds(prev => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      setActiveRound(a => Math.min(a, next.length - 1));
      return next;
    });
  };

  const setRoundTime = (index, minutes) => {
    setRounds(prev => prev.map((r, i) => (i === index ? { ...r, atMinutes: Math.max(0, minutes || 0) } : r)));
  };

  // Add a new concentration row to a drug
  const addConcentration = (drugId, ratio) => {
    updateActive(prev => {
      const drugEntry = { ...(prev[drugId] || {}) };
      if (!(ratio in drugEntry)) {
        drugEntry[ratio] = 0;
      }
      return { ...prev, [drugId]: drugEntry };
    });
    setExpandedConcentrations(prev => ({
      ...prev,
      [drugId]: [...(prev[drugId] || []), ratio]
    }));
  };

  // Remove a non-default concentration row from a drug
  const removeConcentration = (drugId, ratio) => {
    updateActive(prev => {
      const drugEntry = { ...(prev[drugId] || {}) };
      delete drugEntry[ratio];
      return { ...prev, [drugId]: drugEntry };
    });
    setExpandedConcentrations(prev => ({
      ...prev,
      [drugId]: (prev[drugId] || []).filter(r => r !== ratio)
    }));
  };

  const clearAll = () => {
    setRounds(INITIAL_ROUNDS);
    setActiveRound(0);
    setExpandedConcentrations({});
  };

  // Cumulative burden for the whole appointment. The arithmetic lives in ../data/burden
  // so it can be tested without rendering, and so the two figures it returns cannot drift
  // apart: `administeredPct` is the MRD figure that governs, `adjustedPct` the time-adjusted
  // estimate beside it.
  const calculations = useMemo(
    () => computeBurden(rounds, {
      weightKg, patientType, mrdStandard, ageMonths, isCardiac, isPregnant,
    }),
    [rounds, weightKg, patientType, mrdStandard, ageMonths, isCardiac, isPregnant]
  );

  // Drug card color helper
  const getDrugColors = (color) => {
    const colors = {
      blue:    { bg: isDarkMode ? 'bg-blue-500/10' : 'bg-blue-50', border: isDarkMode ? 'border-blue-500/30' : 'border-blue-200', text: isDarkMode ? 'text-blue-400' : 'text-blue-600', accent: 'bg-blue-500' },
      emerald: { bg: isDarkMode ? 'bg-emerald-500/10' : 'bg-emerald-50', border: isDarkMode ? 'border-emerald-500/30' : 'border-emerald-200', text: isDarkMode ? 'text-emerald-400' : 'text-emerald-600', accent: 'bg-emerald-500' },
      amber:   { bg: isDarkMode ? 'bg-amber-500/10' : 'bg-amber-50', border: isDarkMode ? 'border-amber-500/30' : 'border-amber-200', text: isDarkMode ? 'text-amber-400' : 'text-amber-600', accent: 'bg-amber-500' },
      purple:  { bg: isDarkMode ? 'bg-purple-500/10' : 'bg-purple-50', border: isDarkMode ? 'border-purple-500/30' : 'border-purple-200', text: isDarkMode ? 'text-purple-400' : 'text-purple-600', accent: 'bg-purple-500' },
      cyan:    { bg: isDarkMode ? 'bg-cyan-500/10' : 'bg-cyan-50', border: isDarkMode ? 'border-cyan-500/30' : 'border-cyan-200', text: isDarkMode ? 'text-cyan-400' : 'text-cyan-600', accent: 'bg-cyan-500' },
    };
    return colors[color] || colors.blue;
  };

  const metHbPct = calculations.metHb?.percent || 0;
  // Keyed to the ADMINISTERED figure. Time passing must never turn the gauge green.
  const summaryColor = calculations.administeredPct > 80 || calculations.epiPct > 80 || metHbPct > 100
    ? 'red' : calculations.administeredPct > 50 || calculations.epiPct > 50 || metHbPct > 80
    ? 'amber' : 'emerald';
  const showAdjusted = calculations.anyDecay && calculations.elapsedMinutes > 0;

  // Render a single concentration row with +/- buttons
  const renderConcentrationRow = (drug, epiRatio, count, isDefault) => {
    const isPlain = epiRatio === 'plain';
    const epiConc = isPlain ? 0 : (EPI_RATIOS[epiRatio] || 0);
    const volumeMl = count * drug.carpuleSize;
    const mgDelivered = volumeMl * drug.concentration;
    const epiDelivered = volumeMl * epiConc;
    // A cap-only drug has a ceiling without a weight, so its counter stays live
    const needsWeight = getEffectiveMrd(drug, patientType, mrdStandard).maxDosePerKg != null;
    const blocked = needsWeight && !weightKg;
    const inMl = drug.unit === 'mL';

    return (
      <div key={`${drug.id}-${epiRatio}`} className="flex items-center gap-2">
        {/* Concentration label + remove button */}
        <div className={`w-24 flex-shrink-0 text-xs font-medium flex items-center gap-1 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
          {!isPlain && (
            <button
              onClick={() => removeConcentration(drug.id, epiRatio)}
              className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${
                isDarkMode ? 'text-slate-500 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-400 hover:text-red-500 hover:bg-red-50'
              }`}
              aria-label={`Remove ${epiRatio} concentration`}
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <span>{inMl ? 'Volume' : isPlain ? 'Plain' : `Epi ${epiRatio}`}</span>
        </div>

        {/* Counter */}
        <button
          onClick={() => addCarpule(drug.id, epiRatio, -1)}
          disabled={count === 0 || blocked}
          aria-label={`Remove one ${inMl ? 'mL' : 'carpule'} of ${drug.name}`}
          className={`w-10 h-10 rounded-lg text-lg font-bold flex items-center justify-center btn-press focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
            count === 0 || blocked
              ? isDarkMode ? 'bg-or-dark-700/50 text-slate-600 cursor-not-allowed' : 'bg-slate-100 text-slate-300 cursor-not-allowed'
              : isDarkMode ? 'bg-or-dark-700 text-slate-200 hover:bg-or-dark-600' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          <Minus className="w-4 h-4" />
        </button>

        <div className="flex-1 text-center min-w-[60px]">
          <div className={`text-xl font-bold font-mono ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
            {count}{inMl && <span className="text-xs font-normal"> mL</span>}
          </div>
          {count > 0 && (
            <div className={`text-[10px] ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
              {mgDelivered.toFixed(1)}mg
              {epiDelivered > 0 && (
                <span className={isDarkMode ? 'text-amber-400/70' : 'text-amber-600'}> · {(epiDelivered * 1000).toFixed(0)}mcg epi</span>
              )}
            </div>
          )}
        </div>

        <button
          onClick={() => addCarpule(drug.id, epiRatio, 1)}
          disabled={blocked}
          aria-label={`Add one ${inMl ? 'mL' : 'carpule'} of ${drug.name}`}
          className={`w-10 h-10 rounded-lg text-lg font-bold flex items-center justify-center btn-press focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
            blocked
              ? isDarkMode ? 'bg-or-dark-700/50 text-slate-600 cursor-not-allowed' : 'bg-slate-100 text-slate-300 cursor-not-allowed'
              : isDarkMode ? 'bg-blue-600 text-white hover:bg-blue-500' : 'bg-blue-500 text-white hover:bg-blue-600'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-live="polite" aria-atomic="true">
        <GasGauge
          percentage={calculations.administeredPct}
          label="Cumulative LA Toxicity"
          sublabel="Fractional rule sum - as administered"
          detail={showAdjusted
            ? `${calculations.adjustedPct.toFixed(1)}% time-adjusted over ${fmtElapsed(calculations.elapsedMinutes)}`
            : undefined}
          isDarkMode={isDarkMode}
        />
        <GasGauge
          percentage={calculations.epiPct}
          label="Epinephrine Load"
          sublabel={`Limit: ${calculations.epiLimit.toFixed(3)}mg${
            (isCardiac || isPregnant) ? ' (Reduced)' : ' (Healthy)'
          }`}
          detail={`${calculations.totalEpi.toFixed(3)}mg (${(calculations.totalEpi * 1000).toFixed(0)} mcg) - per appointment, not time-adjusted`}
          isDarkMode={isDarkMode}
        />
      </div>

      {/* Summary Strip — sticky below header */}
      <div className={`sticky top-[48px] z-30 -mx-4 px-4 pt-2 pb-2 ${isDarkMode ? 'bg-or-dark-900/95 backdrop-blur-sm' : 'bg-[#f8f7f5]/95 backdrop-blur-sm'}`}>
      <div className={`rounded-xl px-4 py-2.5 text-sm font-medium text-center transition-colors ${
        summaryColor === 'red'
          ? isDarkMode ? 'bg-red-500/10 text-red-400 border border-red-500/30' : 'bg-red-50 text-red-600 border border-red-200'
          : summaryColor === 'amber'
          ? isDarkMode ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' : 'bg-amber-50 text-amber-600 border border-amber-200'
          : isDarkMode ? 'bg-or-dark-800/80 text-slate-400 border border-slate-700/50' : 'bg-white text-slate-400 border border-slate-200'
      }`}>
        <div>
          <span className="font-mono">{calculations.administeredPct.toFixed(1)}%</span> toxicity
          {showAdjusted && <>
            {' ('}<span className="font-mono">{calculations.adjustedPct.toFixed(1)}%</span>{' adj)'}
          </>}
          {' · '}
          <span className="font-mono">{(calculations.totalEpi * 1000).toFixed(0)}</span> mcg epi (<span className="font-mono">{calculations.epiPct.toFixed(0)}%</span>)
          {metHbPct > 0 && <>
            {' · '}
            <span className="font-mono">{metHbPct.toFixed(0)}%</span> metHb
          </>}
          {addedDrugs.length > 0 && <>
            {' · '}
            {calculations.activeDrugCount} drug{calculations.activeDrugCount !== 1 ? 's' : ''}
          </>}
        </div>

        {/* Clinical warnings — integrated into summary area */}
        {(isCardiac || isPregnant || hepaticStatus !== 'none' || renalImpairment) && (
          <div className="mt-2 space-y-1 text-xs font-normal">
            {isCardiac && (
              <div className={`flex items-center justify-center gap-1.5 ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}>
                <AlertTriangle className="w-3 h-3" />
                Cardiac — Epi limit: 0.04mg
              </div>
            )}
            {isPregnant && (
              <div className={`flex items-center justify-center gap-1.5 ${isDarkMode ? 'text-purple-400' : 'text-purple-600'}`}>
                <AlertTriangle className="w-3 h-3" />
                Pregnant — Epi limit: 0.04mg. Prefer lidocaine. Avoid prilocaine.
              </div>
            )}
            {hepaticStatus === 'moderate-severe' && (
              <div className={`flex items-center justify-center gap-1.5 ${isDarkMode ? 'text-orange-400' : 'text-orange-600'}`}>
                <AlertTriangle className="w-3 h-3" />
                Hepatic impairment — Reduce dose. Prefer articaine.
              </div>
            )}
            {hepaticStatus === 'mild' && (
              <div className={`flex items-center justify-center gap-1.5 ${isDarkMode ? 'text-yellow-400' : 'text-yellow-600'}`}>
                <Info className="w-3 h-3" />
                Mild hepatic impairment — Use minimum effective dose.
              </div>
            )}
            {renalImpairment && (
              <div className={`flex items-center justify-center gap-1.5 ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                <Info className="w-3 h-3" />
                Renal impairment — Verify electrolytes. Prefer articaine.
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      {/* Verification Banner */}
      <VerificationBanner
        toxicityPercent={calculations.administeredPct}
        epiPercent={calculations.epiPct}
        weightKg={weightKg || 0}
        patientType={patientType}
        isCardiac={isCardiac}
        isPregnant={isPregnant}
        ageMonths={ageMonths}
        mrdStandard={mrdStandard}
        epiLimit={calculations.epiLimit}
        drugSummary={calculations.byDrug.map(d => ({
          drugName: d.drugName,
          carpuleCount: addedDrugs.filter(e => e.drugId === d.drugId).reduce((s, e) => s + e.count, 0),
          mgDelivered: d.administeredMg,
          percentOfMax: d.administeredPct
        }))}
        metHb={calculations.metHb}
        isDarkMode={isDarkMode}
      />

      {/* Label sequencing rules - warnings, not part of any fraction */}
      {calculations.warnings.length > 0 && (
        <div className="space-y-2">
          {calculations.warnings.map(w => (
            <div key={w.key} className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
              isDarkMode
                ? 'bg-red-500/10 text-red-300 border-red-500/30'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}>
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
              <span>{w.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Rounds. Hidden entirely while there is only one, so the ordinary case looks
          exactly as it always has. */}
      {rounds.length > 1 && (
        <div className={`rounded-2xl p-3 border ${
          isDarkMode ? 'bg-or-dark-800/50 border-slate-700/50' : 'bg-white border-slate-200'
        }`}>
          <div className={`text-xs font-medium mb-2 flex items-center gap-1.5 ${
            isDarkMode ? 'text-slate-400' : 'text-slate-500'
          }`}>
            <Clock className="w-3.5 h-3.5" />
            Doses by time - editing round {activeRound + 1}
          </div>
          <div className="flex flex-wrap gap-2">
            {rounds.map((r, i) => (
              <div key={i} className={`flex items-center gap-1 rounded-lg px-2 py-1 border text-xs ${
                i === activeRound
                  ? isDarkMode ? 'bg-blue-500/15 border-blue-500/40 text-blue-300' : 'bg-blue-50 border-blue-300 text-blue-700'
                  : isDarkMode ? 'bg-or-dark-700/50 border-slate-700 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}>
                <button
                  onClick={() => setActiveRound(i)}
                  className="font-medium focus:outline-none"
                  aria-label={`Edit round ${i + 1}`}
                  aria-pressed={i === activeRound}
                >
                  Round {i + 1}
                </button>
                {i === 0 ? (
                  <span className="opacity-70">start</span>
                ) : (
                  <>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={r.atMinutes}
                      onChange={(e) => setRoundTime(i, parseInt(e.target.value, 10))}
                      aria-label={`Minutes from start for round ${i + 1}`}
                      className={`w-14 px-1 py-0.5 rounded text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-500/50 ${
                        isDarkMode ? 'bg-or-dark-900 text-slate-200 border border-slate-700' : 'bg-white text-slate-700 border border-slate-300'
                      }`}
                    />
                    <span className="opacity-70">min</span>
                    <button
                      onClick={() => removeRound(i)}
                      aria-label={`Remove round ${i + 1}`}
                      className="opacity-60 hover:opacity-100 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
          <p className={`mt-2 text-[11px] leading-snug ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
            The time-adjusted figure is an estimate of what is still aboard, shown beside the
            administered total and never in place of it. No label or guideline sanctions
            exceeding a maximum dose because time has passed. Epinephrine, Exparel and
            methemoglobinaemia are never time-adjusted.
          </p>
        </div>
      )}

      {/* Drug Cards */}
      <div className="grid grid-cols-1 gap-3">
        {visibleDrugs.map(drug => {
          const colors = getDrugColors(drug.color);
          const drugEntry = drugCarpules[drug.id] || {};
          const roundCount = getTotalCarpules(drugEntry);
          // The card reports the whole appointment, not just the round being edited
          const totalCount = getAppointmentCount(rounds, drug.id);
          const mrd = getEffectiveMrd(drug, patientType, mrdStandard);
          const maxDose = getEffectiveMaxMg(drug, patientType, mrdStandard, weightKg) || mrd.absoluteMax;
          const fromBurden = calculations.byDrug.find(d => d.drugId === drug.id);
          const totalMg = fromBurden ? fromBurden.administeredMg : 0;
          const adjustedMg = fromBurden ? fromBurden.adjustedMg : 0;
          const unitLabel = drug.unit === 'mL' ? 'mL' : 'carpule';
          const percentUsed = weightKg > 0 && totalCount > 0 ? (totalMg / maxDose) * 100 : 0;
          // Methemoglobinemia — separate prilocaine-specific axis, surfaced on the card in all modes.
          const metHbCap = getMethemoglobinemiaCap(drug, weightKg, ageMonths);
          const metHbPercent = metHbCap && totalMg > 0 ? (totalMg / metHbCap) * 100 : 0;
          const warnings = isPediatric ? getDrugWarnings(drug, ageMonths, mrdStandard) : [];
          // A label contraindication withholds the drug outright (Exparel in pregnancy,
          // PI 5.2); the prilocaine rule below is this app's own long-standing caution.
          const contraindication = getContraindication(drug, { isPregnant });
          const isDisabledByPregnancy = isPregnant && drug.id === 'prilocaine-4-plain';
          const ageRestriction = isPediatric ? getDrugRestrictionReason(drug, ageMonths) : null;
          const isDisabled = !!contraindication || isDisabledByPregnancy || !!ageRestriction;
          const disabledReason = contraindication
            || (isDisabledByPregnancy ? 'Not recommended in pregnancy' : ageRestriction);

          // Determine which concentration rows to show
          const isPlainDrug = !drug.availableEpiRatios || drug.availableEpiRatios.length === 0;
          const defaultRatio = drug.defaultEpiRatio || 'plain';
          const concentrationRows = Object.keys(drugEntry);
          const hasMultiConcentration = drug.availableEpiRatios && drug.availableEpiRatios.length > 1;
          const unusedConcentrations = hasMultiConcentration
            ? drug.availableEpiRatios.filter(r => !concentrationRows.includes(r))
            : [];
          const showAddConc = hasMultiConcentration && unusedConcentrations.length > 0;

          // Left border color based on the worse of the systemic-LAST and methemoglobinemia axes
          const severity = Math.max(percentUsed, metHbPercent);
          const borderLeftColor = totalCount > 0
            ? severity > 100 ? '#ef4444' : severity > 80 ? '#f59e0b' : '#10b981'
            : isDarkMode ? 'rgba(100,116,139,0.2)' : 'rgba(203,213,225,0.5)';

          return (
            <div
              key={drug.id}
              className={`rounded-2xl p-4 border-t border-r border-b transition-all relative ${colors.bg} ${colors.border} ${
                isDisabled ? 'opacity-50 pointer-events-none' : ''
              } border-l-4 overflow-hidden`}
              style={{ borderLeftColor }}
            >
              {isDisabled && (
                <div className={`absolute inset-0 rounded-2xl flex items-center justify-center z-10 pointer-events-none ${
                  isDarkMode ? 'bg-or-dark-900/60' : 'bg-white/60'
                }`}>
                  <span className={`px-3 py-1.5 rounded-lg text-sm font-bold text-center ${
                    isDarkMode ? 'bg-red-500/20 text-red-400' : 'bg-red-100 text-red-600'
                  }`}>{disabledReason}</span>
                </div>
              )}

              {/* Drug Header */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-3 h-3 rounded-full flex-shrink-0 ${colors.accent}`} />
                  <div className="min-w-0">
                    <h3 className={`font-semibold font-display ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                      {drug.name}
                    </h3>
                    <p className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      {mrd.maxDosePerKg == null
                        ? `max ${mrd.absoluteMax}mg`
                        : `${mrd.maxDosePerKg}mg/kg (max ${mrd.absoluteMax}mg)`}
                      {isPediatric && <span className={isDarkMode ? 'text-teal-400' : 'text-teal-600'}> — {mrdStandard === 'aapd' ? 'AAPD' : 'FDA'}</span>}
                      {' · '}{drug.unit === 'mL'
                        ? `${drug.vialSizesMl.join('/')}mL vial`
                        : `${drug.carpuleSize}mL`}
                    </p>
                    {drug.subtitle && (
                      <p className={`text-[10px] italic ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                        {drug.subtitle}
                      </p>
                    )}
                    {(drug.onset || drug.duration) && (
                      <p className={`text-xs ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                        {drug.onset && <span>Onset: {drug.onset}</span>}
                        {drug.onset && drug.duration && <span> · </span>}
                        {drug.duration && <span>Duration: {drug.duration}</span>}
                      </p>
                    )}
                  </div>
                </div>
                <span className={`text-lg font-bold font-mono flex-shrink-0 transition-opacity duration-200 ${
                  totalCount > 0 && weightKg > 0 ? 'opacity-100' : 'opacity-30'
                } ${
                  totalCount > 0 && weightKg > 0
                    ? percentUsed > 100 ? 'text-red-500' : percentUsed > 80 ? 'text-amber-500' : 'text-emerald-500'
                    : isDarkMode ? 'text-slate-500' : 'text-slate-400'
                }`}>{percentUsed.toFixed(0)}%</span>
              </div>

              {/* Pediatric warnings */}
              {warnings.length > 0 && (
                <div className={`mb-2 p-2 rounded-lg text-xs flex items-start gap-2 ${
                  isDarkMode ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-700'
                }`}>
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <div>{warnings.map((w, i) => <p key={i}>{w}</p>)}</div>
                </div>
              )}

              {/* Methemoglobinemia — separate prilocaine-specific axis (not part of the LAST sum) */}
              {drug.methemoglobinemia && totalCount > 0 && weightKg > 0 && (
                <div className={`mb-2 p-2 rounded-lg text-xs ${
                  metHbPercent > 100
                    ? isDarkMode ? 'bg-red-500/10 text-red-400' : 'bg-red-50 text-red-700'
                    : metHbPercent > 80
                    ? isDarkMode ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-700'
                    : isDarkMode ? 'bg-cyan-500/10 text-cyan-300' : 'bg-cyan-50 text-cyan-700'
                }`}>
                  <div className="flex items-center justify-between font-medium gap-2">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                      Methemoglobinemia risk
                    </span>
                    <span className="font-mono whitespace-nowrap">{totalMg.toFixed(0)} / {metHbCap.toFixed(0)} mg · {metHbPercent.toFixed(0)}%</span>
                  </div>
                </div>
              )}

              {/* What elapsed time has done to this drug, where it does anything */}
              {fromBurden && fromBurden.decays && adjustedMg < totalMg - 0.05 && (
                <div className={`mb-2 text-[11px] flex items-center gap-1.5 ${
                  isDarkMode ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  <Clock className="w-3 h-3 flex-shrink-0" />
                  <span className="font-mono">{totalMg.toFixed(0)}mg</span> given,
                  <span className="font-mono"> {adjustedMg.toFixed(0)}mg</span> estimated still aboard
                  {' '}(t&frac12; {drug.halfLifeMin} min)
                </div>
              )}
              {fromBurden && drug.noDecay && (
                <div className={`mb-2 text-[11px] flex items-center gap-1.5 ${
                  isDarkMode ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  <Clock className="w-3 h-3 flex-shrink-0" />
                  <span className="font-mono">{totalMg.toFixed(0)}mg</span> given - {drug.noDecayReason}
                </div>
              )}
              {/* With rounds in play the counter shows one round, so say the appointment
                  total for a drug that has no decay line of its own to carry it. */}
              {fromBurden && rounds.length > 1 && !drug.noDecay && adjustedMg >= totalMg - 0.05 && (
                <div className={`mb-2 text-[11px] flex items-center gap-1.5 ${
                  isDarkMode ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  <Clock className="w-3 h-3 flex-shrink-0" />
                  <span className="font-mono">{totalMg.toFixed(0)}mg</span> given across the appointment
                </div>
              )}

              {/* Concentration rows */}
              <div className="space-y-2">
                {concentrationRows.map(ratio =>
                  renderConcentrationRow(drug, ratio, drugEntry[ratio] || 0, ratio === defaultRatio)
                )}
              </div>

              {/* Add concentration button */}
              {showAddConc && (
                <div className="mt-2">
                  {unusedConcentrations.length === 1 ? (
                    <button
                      onClick={() => addConcentration(drug.id, unusedConcentrations[0])}
                      className={`text-xs font-medium ${isDarkMode ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-700'}`}
                    >
                      + Add {unusedConcentrations[0]}
                    </button>
                  ) : (
                    <details className="relative">
                      <summary className={`text-xs font-medium cursor-pointer select-none ${isDarkMode ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-700'}`}>
                        + Add concentration
                      </summary>
                      <div className={`mt-1 p-2 rounded-lg space-y-1 ${isDarkMode ? 'bg-or-dark-700' : 'bg-white border border-slate-200'}`}>
                        {unusedConcentrations.map(ratio => (
                          <button
                            key={ratio}
                            onClick={(e) => {
                              addConcentration(drug.id, ratio);
                              const el = e.target.closest('details');
                              if (el) el.open = false;
                            }}
                            className={`block w-full text-left px-3 py-2 rounded-lg text-sm btn-press ${
                              isDarkMode ? 'hover:bg-or-dark-600 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                            }`}
                          >
                            {ratio}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* A later round, for a case long enough that elimination matters */}
      <button
        onClick={addRound}
        disabled={addedDrugs.length === 0}
        className={`w-full py-3 rounded-xl font-medium transition-all btn-press focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
          addedDrugs.length === 0
            ? isDarkMode ? 'bg-blue-500/5 text-blue-400/40 border border-blue-500/15 cursor-not-allowed' : 'bg-blue-50/50 text-blue-400 border border-blue-200/50 cursor-not-allowed'
            : isDarkMode ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20' : 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100'
        }`}
      >
        <Clock className="w-4 h-4 inline mr-2" />
        Add a later round
      </button>

      {/* Clear All */}
      <button
        onClick={clearAll}
        disabled={addedDrugs.length === 0}
        className={`w-full py-3 rounded-xl font-medium transition-all btn-press focus:outline-none focus:ring-2 focus:ring-red-500/50 ${
          addedDrugs.length === 0
            ? isDarkMode ? 'bg-red-500/5 text-red-400/40 border border-red-500/15 cursor-not-allowed' : 'bg-red-50/50 text-red-400 border border-red-200/50 cursor-not-allowed'
            : isDarkMode ? 'bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20' : 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
        }`}
      >
        <Trash2 className="w-4 h-4 inline mr-2" />
        Clear All
      </button>

      {/* No weight warning */}
      {(!weightKg || weightKg <= 0) && (
        <div className={`rounded-2xl p-4 border ${isDarkMode ? 'bg-amber-500/5 border-amber-500/20' : 'bg-amber-50 border-amber-200'}`}>
          <p className={`text-sm text-center ${isDarkMode ? 'text-amber-400' : 'text-amber-700'}`}>
            Enter patient weight above to enable calculations
          </p>
        </div>
      )}
    </div>
  );
}
