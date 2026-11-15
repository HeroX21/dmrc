import React from 'react';
import { useMetro } from '../context/MetroContext.tsx';

export const LineIndicator: React.FC<{
  lineId: string;
  compact?: boolean;
}> = ({ lineId, compact = false }) => {
  const { getLineById, language } = useMetro();
  const line = getLineById(lineId);
  if (!line) return null;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
      <span
        className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
        style={{ backgroundColor: line.color }}
        aria-hidden="true"
      />
      <span>{compact ? line.code : language === 'hi' ? line.hindiName : line.name}</span>
    </span>
  );
};
