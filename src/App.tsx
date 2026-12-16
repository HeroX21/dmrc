import React from 'react';
import { AlertTriangle } from 'lucide-react';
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
  const { activeTab, setActiveTab, t, appSettings, isAdmin, networkVersion } = useMetro();

  if (activeTab === 'admin') {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090F1D] text-slate-900 dark:text-slate-100">
        <main className="flex-1">
          <AdminView />
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  const showMaintenanceGate = appSettings.maintenanceMode.enabled && !isAdmin;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090F1D] text-slate-900 dark:text-slate-100">
      <HeaderNav />

      {appSettings.announcement.enabled && appSettings.announcement.text.trim() && (
        <div
          role="status"
          className={`border-b px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 ${
            appSettings.announcement.severity === 'disruption'
              ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
              : appSettings.announcement.severity === 'advisory'
              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
              : 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-200'
          }`}
        >
          <span>{appSettings.announcement.text}</span>
        </div>
      )}

      <main className="flex-1 pb-20 lg:pb-8">
        {showMaintenanceGate ? (
          <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Scheduled Maintenance
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {appSettings.maintenanceMode.message}
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'home' && <HomeView />}
            {activeTab === 'planner' && <RoutePlannerView />}
            {activeTab === 'map' && <MetroMapView />}
            {activeTab === 'fare' && <FareCalculatorView />}
            {activeTab === 'station' && <StationDetailsView />}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090F1D] mb-16 lg:mb-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {t.appName} · {t.tagline} · v{appSettings.appVersion} (Net {networkVersion})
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
