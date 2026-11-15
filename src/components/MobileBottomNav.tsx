import React from 'react';
import {
  Compass,
  Home,
  IndianRupee,
  Map as MapIcon,
  TrainFront,
} from 'lucide-react';
import { useMetro, type ActiveTab } from '../context/MetroContext.tsx';

export const MobileBottomNav: React.FC = () => {
  const { activeTab, setActiveTab, t } = useMetro();

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'planner', label: t.navPlanner, icon: Compass },
    { id: 'map', label: t.navMap, icon: MapIcon },
    { id: 'fare', label: t.navFares, icon: IndianRupee },
    { id: 'station', label: t.navStations, icon: TrainFront },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090F1D]/95 backdrop-blur-md"
    >
      <div className="grid h-full grid-cols-5 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive
                  ? 'text-[#0B2545] dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-[70px]">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
