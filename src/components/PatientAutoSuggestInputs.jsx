import { useEffect, useRef, useState } from "react";

/**
 * Dual Patient Name + Phone inputs with 700ms debounced autocomplete & cached lookup.
 * Auto-fills both name & phone and tracks linked Patient ID/Code when selected.
 */
export default function PatientAutoSuggestInputs({
  patientName,
  patientPhone,
  patientCode,
  onChange,
  fetchSuggestions,
  compact = false,
  namePlaceholder = "Optional / Walk-in",
  phonePlaceholder = "Optional",
}) {
  const [activeField, setActiveField] = useState(null); // "name" | "phone" | null
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const cacheRef = useRef(new Map());
  const reqSeqRef = useRef(0);
  const timerRef = useRef(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const onDocMouseDown = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setActiveField(null);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const triggerLookup = (rawVal, field) => {
    window.clearTimeout(timerRef.current);
    const trimmed = String(rawVal || "").trim();
    if (trimmed.length < 2) {
      setSearchTerm("");
      setResults([]);
      setSearching(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    if (cacheRef.current.has(cacheKey)) {
      setSearchTerm(trimmed);
      setResults(cacheRef.current.get(cacheKey));
      setSearching(false);
      setActiveField(field);
      return;
    }

    setSearchTerm(trimmed);
    setActiveField(field);
    const mySeq = ++reqSeqRef.current;

    timerRef.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetchSuggestions(trimmed);
        if (mySeq !== reqSeqRef.current) return;
        const items = res?.items || [];
        cacheRef.current.set(cacheKey, items);
        setResults(items);
      } catch {
        if (mySeq === reqSeqRef.current) setResults([]);
      } finally {
        if (mySeq === reqSeqRef.current) setSearching(false);
      }
    }, 700);
  };

  const selectPatient = (item) => {
    window.clearTimeout(timerRef.current);
    reqSeqRef.current += 1;
    setActiveField(null);
    setResults([]);
    setSearching(false);
    onChange({
      patientName: item.patientName || "",
      patientPhone: item.patientPhone || patientPhone || "",
      patientId: item.patientId || null,
      patientCode: item.patientCode || null,
    });
  };

  const inputCls = compact
    ? "w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-400"
    : "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400";

  const showDropdown = Boolean(activeField && searchTerm.length >= 2);

  return (
    <div ref={wrapperRef} className="relative grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 flex items-center justify-between text-xs font-bold text-slate-600">
          <span>Patient Name</span>
          {patientCode && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
              {patientCode}
            </span>
          )}
        </span>
        <input
          value={patientName}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              patientName: val,
              patientPhone,
              patientId: null,
              patientCode: null,
            });
            triggerLookup(val, "name");
          }}
          onFocus={() => {
            if (String(patientName || "").trim().length >= 2 && results.length) {
              setActiveField("name");
            }
          }}
          placeholder={namePlaceholder}
          autoComplete="off"
          className={inputCls}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-bold text-slate-600">Patient Phone</span>
        <input
          value={patientPhone}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              patientName,
              patientPhone: val,
              patientId: null,
              patientCode: null,
            });
            triggerLookup(val, "phone");
          }}
          onFocus={() => {
            if (String(patientPhone || "").trim().length >= 2 && results.length) {
              setActiveField("phone");
            }
          }}
          placeholder={phonePlaceholder}
          autoComplete="off"
          className={inputCls}
        />
      </label>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
          {searching ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-400">Searching clinic patients…</div>
          ) : results.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-400">
              No matching patient found — continue typing for walk-in bill.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((item, idx) => (
                <li key={`${item.patientId || item.patientName}-${item.patientPhone || idx}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectPatient(item);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left text-xs hover:bg-indigo-50/70"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800">{item.patientName}</span>
                      {item.patientCode && (
                        <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                          {item.patientCode}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500">
                      {item.patientPhone || "No phone"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
