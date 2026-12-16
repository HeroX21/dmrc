import React from 'react';
import { Globe, Moon, Sun } from 'lucide-react';
import { useMetro, type ActiveTab } from '../context/MetroContext.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const HeaderNav: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    language,
    setLanguage,
    theme,
    toggleTheme,
    t,
    appSettings,
  } = useMetro();

  const navItems: Array<{ id: ActiveTab; label: string; enabled: boolean }> = [
    { id: 'home', label: t.navHome, enabled: true },
    { id: 'planner', label: t.navPlanner, enabled: true },
    { id: 'map', label: t.navMap, enabled: appSettings.features.interactiveMap },
    { id: 'fare', label: t.navFares, enabled: appSettings.features.fareCalculator },
    { id: 'station', label: t.navStations, enabled: true },
  ];

  const primaryColor = appSettings.primaryColor || '#0B2545';

  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#090F1D]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 sm:gap-4 lg:gap-8 px-3 sm:px-6">
        {/* Zone 1: Customizable Brand Wordmark & Logo */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="inline-flex items-center gap-2 text-left font-display text-sm sm:text-lg font-bold tracking-tight text-[#0B2545] dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-md"
        >
          {appSettings.logoUrl ? (
            <img
              src={appSettings.logoUrl}
              alt=""
              className="h-7 w-7 rounded-lg object-cover shrink-0"
            />
          ) : (
            <svg
              width="24"
              height="24"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0 sm:w-[26px] sm:h-[26px]"
            >
              <rect width="32" height="32" rx="8" fill={primaryColor} />
              <circle cx="16" cy="16" r="10.5" stroke="#E2E8F0" strokeWidth="1.75" />
              <path d="M8.5 13H23.5" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" />
              <path d="M8.5 19H23.5" stroke="#EAB308" strokeWidth="2" strokeLinecap="round" />
              <path
                d="M12 13L16 19L20 13"
                stroke="#FFFFFF"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <span>{t.appName}</span>
        </button>

        {/* Zone 2: Clean single-line public navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6"
        >
          {navItems
            .filter((item) => item.enabled)
            .map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                    isActive
                      ? 'text-[#0B2545] dark:text-blue-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#0B2545] dark:bg-blue-400"
                      style={theme === 'light' ? { backgroundColor: primaryColor } : undefined}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
        </nav>

        {/* Zone 3: Public utilities only (NO public login/signup buttons) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            aria-label={language === 'en' ? 'Switch to Hindi' : 'Switch to English'}
            className="min-h-[38px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="sm:hidden">{language === 'en' ? 'हिं' : 'EN'}</span>
            <span className="hidden sm:inline">{language === 'en' ? 'हिंदी' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
            }
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
