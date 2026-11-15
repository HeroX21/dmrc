import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { searchStations } from '../shared/searchEngine.ts';
import type { MetroStation } from '../shared/types.ts';
import { LineIndicator } from './LineIndicator.tsx';

interface StationAutocompleteProps {
  label: string;
  value: string;
  onChange: (stationId: string) => void;
  placeholder: string;
  inputId?: string;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;

  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-blue-100 text-blue-900 dark:bg-blue-900/60 dark:text-blue-200 rounded-xs px-0.5 font-semibold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const StationAutocomplete: React.FC<StationAutocompleteProps> = ({
  label,
  value,
  onChange,
  placeholder,
  inputId,
}) => {
  const { stations, lines, getStationById, language } = useMetro();
  const generatedId = useId();
  const fieldId = inputId ?? generatedId;

  const selectedStation = getStationById(value);
  const [query, setQuery] = useState<string>(selectedStation?.name ?? '');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedStation) {
      setQuery(
        language === 'hi'
          ? `${selectedStation.name} (${selectedStation.hindiName})`
          : selectedStation.name
      );
    } else if (!value) {
      setQuery('');
    }
  }, [value, selectedStation, language]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        if (selectedStation) {
          setQuery(
            language === 'hi'
              ? `${selectedStation.name} (${selectedStation.hindiName})`
              : selectedStation.name
          );
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selectedStation, language]);

  // If query exactly equals the selected display text, show hub suggestions when opened
  const effectiveSearchQuery = useMemo(() => {
    if (!selectedStation) return query;
    const displayEn = selectedStation.name;
    const displayHi = `${selectedStation.name} (${selectedStation.hindiName})`;
    if (query === displayEn || query === displayHi) return '';
    return query;
  }, [query, selectedStation]);

  const results = useMemo(
    () => searchStations(effectiveSearchQuery, stations, lines, 10),
    [effectiveSearchQuery, stations, lines]
  );

  const selectStation = (station: MetroStation) => {
    onChange(station.id);
    setQuery(
      language === 'hi'
        ? `${station.name} (${station.hindiName})`
        : station.name
    );
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.min(results.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[highlightedIdx]) {
        selectStation(results[highlightedIdx].station);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <label
        htmlFor={fieldId}
        className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
        <input
          id={fieldId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={`${fieldId}-listbox`}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setIsOpen(true);
            setHighlightedIdx(0);
          }}
          onChange={(e) => {
            const nextText = e.target.value;
            setQuery(nextText);
            setIsOpen(true);
            setHighlightedIdx(0);
            if (selectedStation) {
              const displayEn = selectedStation.name;
              const displayHi = `${selectedStation.name} (${selectedStation.hindiName})`;
              if (nextText !== displayEn && nextText !== displayHi) {
                onChange('');
              }
            }
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-600/15 transition-colors"
        />
        {query && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              setQuery('');
              onChange('');
              setIsOpen(true);
            }}
            className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {isOpen && (
        <ul
          id={`${fieldId}-listbox`}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800"
        >
          {results.length === 0 ? (
            <li className="px-4 py-4 text-sm text-slate-500 dark:text-slate-400">
              No stations match &ldquo;{query}&rdquo;. Try English, Hindi, or landmarks (e.g. CP, IGI, NDLS).
            </li>
          ) : (
            results.map((match, idx) => {
              const st = match.station;
              const isHighlighted = idx === highlightedIdx;
              return (
                <li
                  key={st.id}
                  role="option"
                  aria-selected={st.id === value}
                  className={
                    isHighlighted
                      ? 'bg-slate-50 dark:bg-slate-800/80'
                      : 'bg-transparent'
                  }
                >
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectStation(st);
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          <HighlightedText text={st.name} query={effectiveSearchQuery} />
                        </span>
                      </div>
                      <div className="mt-0.5 pl-5.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                        <span>
                          <HighlightedText text={st.hindiName} query={effectiveSearchQuery} />
                        </span>
                        {st.isInterchange && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-blue-700 dark:text-blue-400">
                              Interchange Hub
                            </span>
                          </>
                        )}
                        {match.matchReason === 'alias' && st.aliases.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{st.aliases.slice(0, 2).join(', ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {st.lines.slice(0, 3).map((lid) => (
                        <LineIndicator key={lid} lineId={lid} compact />
                      ))}
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
