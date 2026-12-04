import React, { useState, useMemo, useEffect } from 'react';
import { Shield, AlertTriangle, Moon, Sun, RefreshCw, Info } from 'lucide-react';
import GlobalSettings from './components/GlobalSettings';
import LocalAnesthesiaCalculator from './components/LocalAnesthesiaCalculator';

// Most patients here are weighed in pounds, so that is what the form opens on.
const DEFAULT_WEIGHT = 150;
const DEFAULT_WEIGHT_UNIT = 'lbs';

function App() {
  // Theme state - check localStorage or system preference
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('maxsafe-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Global state
  const [weight, setWeight] = useState(DEFAULT_WEIGHT);
  const [weightUnit, setWeightUnit] = useState(DEFAULT_WEIGHT_UNIT);
  const [isCardiac, setIsCardiac] = useState(false);
  const [isPregnant, setIsPregnant] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  // Reset asks before it wipes, but it cannot ask with window.confirm: a sandboxed frame
  // without allow-modals ignores the call and returns false, which silently turned the
  // whole button into a no-op. One click arms it, a second within a few seconds does it.
  const [resetArmed, setResetArmed] = useState(false);

  // Pediatric mode state
  const [patientType, setPatientType] = useState('adult'); // 'adult' | 'pediatric'
  const [ageYears, setAgeYears] = useState(6);
  const [mrdStandard, setMrdStandard] = useState('aapd'); // 'aapd' | 'fda'

  // Derived: age in months for drug restriction logic
  const ageMonths = useMemo(() => Math.round((ageYears || 0) * 12), [ageYears]);

  // Organ impairment state (advisory only — no dose modifications)
  const [hepaticStatus, setHepaticStatus] = useState('none'); // 'none' | 'mild' | 'moderate-severe'
  const [renalImpairment, setRenalImpairment] = useState(false);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    localStorage.setItem('maxsafe-theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // Calculate weight in kg for all calculations
  const weightKg = useMemo(() => {
    if (!weight || weight <= 0) return 0;
    return weightUnit === 'kg' ? weight : weight / 2.205;
  }, [weight, weightUnit]);

  // Reset all data (resetKey increment triggers child state resets)
  const handleReset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    setWeight(DEFAULT_WEIGHT);
    setWeightUnit(DEFAULT_WEIGHT_UNIT);
    setIsCardiac(false);
    setIsPregnant(false);
    setPatientType('adult');
    setAgeYears(6);
    setMrdStandard('aapd');
    setHepaticStatus('none');
    setRenalImpairment(false);
    setResetKey(k => k + 1);
  };

  // An armed reset disarms itself rather than waiting indefinitely to be clicked
  useEffect(() => {
    if (!resetArmed) return undefined;
    const t = setTimeout(() => setResetArmed(false), 4000);
    return () => clearTimeout(t);
  }, [resetArmed]);

  // Toggle theme
  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  return (
    <div className={`min-h-screen transition-colors duration-200 ${
      isDarkMode
        ? 'bg-or-dark-900 text-slate-100'
        : 'text-slate-900'
    }`}>
      {/* Header */}
      <header className={`sticky top-0 z-50 backdrop-blur-sm border-b transition-colors duration-200 ${
        isDarkMode
          ? 'bg-or-dark-900/95 border-slate-800'
          : 'bg-white/95 border-slate-200'
      }`}>
        <div className="max-w-2xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-blue-600 rounded-lg">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className={`text-lg font-bold font-display tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                  MaxSafe
                </h1>
                <p className={`text-[10px] font-medium tracking-wide uppercase ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  LA Calculator
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
                  isDarkMode
                    ? 'hover:bg-or-dark-700'
                    : 'hover:bg-slate-200'
                }`}
                aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {isDarkMode ? (
                  <Sun className="w-5 h-5 text-amber-400" />
                ) : (
                  <Moon className="w-5 h-5 text-slate-600" />
                )}
              </button>
              <button
                onClick={handleReset}
                onBlur={() => setResetArmed(false)}
                className={`rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50 flex items-center gap-1.5 ${
                  resetArmed
                    ? isDarkMode
                      ? 'px-2.5 py-2 bg-red-500/15 text-red-400 border border-red-500/40'
                      : 'px-2.5 py-2 bg-red-50 text-red-600 border border-red-300'
                    : isDarkMode
                      ? 'p-2 hover:bg-or-dark-700'
                      : 'p-2 hover:bg-slate-200'
                }`}
                aria-label={resetArmed ? 'Confirm reset of all patient data' : 'Reset all data'}
                title={resetArmed ? 'Click again to reset' : 'Reset all data'}
              >
                <RefreshCw className={`w-5 h-5 ${
                  resetArmed ? '' : isDarkMode ? 'text-slate-400' : 'text-slate-600'
                }`} />
                {resetArmed && <span className="text-xs font-semibold">Reset?</span>}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 py-4">
        {/* Global Settings */}
        <div className="animate-enter animate-enter-1">
        <GlobalSettings
          weight={weight}
          setWeight={setWeight}
          weightUnit={weightUnit}
          setWeightUnit={setWeightUnit}
          isCardiac={isCardiac}
          setIsCardiac={setIsCardiac}
          isPregnant={isPregnant}
          setIsPregnant={setIsPregnant}
          patientType={patientType}
          setPatientType={setPatientType}
          ageYears={ageYears}
          setAgeYears={setAgeYears}
          mrdStandard={mrdStandard}
          setMrdStandard={setMrdStandard}
          hepaticStatus={hepaticStatus}
          setHepaticStatus={setHepaticStatus}
          renalImpairment={renalImpairment}
          setRenalImpairment={setRenalImpairment}
          isDarkMode={isDarkMode}
        />
        </div>

        {/* Calculator */}
        <div className="mt-4 animate-enter animate-enter-2">
          <LocalAnesthesiaCalculator
            weightKg={weightKg}
            isCardiac={isCardiac}
            isPregnant={isPregnant}
            patientType={patientType}
            ageMonths={ageMonths}
            mrdStandard={mrdStandard}
            hepaticStatus={hepaticStatus}
            renalImpairment={renalImpairment}
            isDarkMode={isDarkMode}
            resetKey={resetKey}
          />
        </div>

        {/* Medical Disclaimer */}
        <div className={`mt-6 rounded-2xl p-4 border text-xs ${
          isDarkMode
            ? 'bg-or-dark-800/50 border-slate-700/50 text-slate-500'
            : 'bg-slate-50 border-slate-200 text-slate-400'
        }`}>
          <p className="font-medium mb-1">Disclaimer</p>
          <p>
            This calculator is intended as a clinical decision support tool only. It does not replace
            professional judgment. Always verify doses independently and consider patient-specific
            factors (hepatic/renal function, drug interactions, age, comorbidities). The authors
            assume no liability for clinical decisions made using this tool.
          </p>
        </div>
      </main>

    </div>
  );
}

export default App;
