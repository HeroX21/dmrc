import React from 'react';
import { MetroProvider, useMetro } from './context/MetroContext.tsx';
import { AdminView } from './components/AdminView.tsx';
import { FareCalculatorView } from './components/FareCalculatorView.tsx';
import { HeaderNav } from './components/HeaderNav.tsx';
import { HomeView } from './components/HomeView.tsx';
import { MetroMapView } from './components/MetroMapView.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { RoutePlannerView } from './components/RoutePlannerView.tsx';
import { StationDetailsView } from './components/StationDetailsView.tsx';

function MainShell() {
  const { activeTab, setActiveTab, t } = useMetro();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090F1D] text-slate-900 dark:text-slate-100">
      <HeaderNav />

      <main className="flex-1 pb-20 lg:pb-8">
        {activeTab === 'home' && <HomeView />}
        {activeTab === 'planner' && <RoutePlannerView />}
        {activeTab === 'map' && <MetroMapView />}
        {activeTab === 'fare' && <FareCalculatorView />}
        {activeTab === 'station' && <StationDetailsView />}
        {activeTab === 'admin' && <AdminView />}
      </main>

      <footer className="hidden lg:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090F1D]">
        <div className="mx-auto max-w-7xl px-6 py-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            {t.appName} · {t.tagline}
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('fare')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Fare Rules
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Network Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Data Management
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <MetroProvider>
      <MainShell />
    </MetroProvider>
  );
}
