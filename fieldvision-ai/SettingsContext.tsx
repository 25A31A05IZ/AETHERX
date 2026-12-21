import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AppSettings,
  DateFormatPreference,
  TempUnit,
  ThemePreference,
} from '../types/fieldvision';

const SETTINGS_STORAGE_KEY = 'fieldvision_app_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  tempUnit: 'C',
  dateFormat: 'DD MMM YYYY',
  notifyHighRisk: true,
  notifyWeatherRisk: true,
  notifyScanComplete: true,
};

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
  setTheme: (theme: ThemePreference) => void;
  setTempUnit: (unit: TempUnit) => void;
  setDateFormat: (fmt: DateFormatPreference) => void;
  formatTemperature: (tempC: number | null | undefined) => string;
  formatDate: (isoOrDate: string, locale?: string, fallback?: string) => string;
  formatDateTime: (isoOrDate: string, locale?: string, fallback?: string) => string;
  isDarkActive: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      theme:
        parsed.theme === 'dark' || parsed.theme === 'system' || parsed.theme === 'light'
          ? parsed.theme
          : 'light',
      tempUnit: parsed.tempUnit === 'F' ? 'F' : 'C',
      dateFormat:
        parsed.dateFormat === 'MM/DD/YYYY' ||
        parsed.dateFormat === 'YYYY-MM-DD' ||
        parsed.dateFormat === 'DD MMM YYYY'
          ? parsed.dateFormat
          : 'DD MMM YYYY',
      notifyHighRisk:
        typeof parsed.notifyHighRisk === 'boolean' ? parsed.notifyHighRisk : true,
      notifyWeatherRisk:
        typeof parsed.notifyWeatherRisk === 'boolean' ? parsed.notifyWeatherRisk : true,
      notifyScanComplete:
        typeof parsed.notifyScanComplete === 'boolean' ? parsed.notifyScanComplete : true,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (ev: MediaQueryListEvent) => setSystemPrefersDark(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDarkActive =
    settings.theme === 'dark' || (settings.theme === 'system' && systemPrefersDark);

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkActive) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDarkActive]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_APP_SETTINGS);
  }, []);

  const setTheme = useCallback((theme: ThemePreference) => {
    setSettings((prev) => ({ ...prev, theme }));
  }, []);

  const setTempUnit = useCallback((tempUnit: TempUnit) => {
    setSettings((prev) => ({ ...prev, tempUnit }));
  }, []);

  const setDateFormat = useCallback((dateFormat: DateFormatPreference) => {
    setSettings((prev) => ({ ...prev, dateFormat }));
  }, []);

  const formatTemperature = useCallback(
    (tempC: number | null | undefined): string => {
      if (typeof tempC !== 'number' || !Number.isFinite(tempC)) return '—';
      if (settings.tempUnit === 'F') {
        return `${((tempC * 9) / 5 + 32).toFixed(1)}°F`;
      }
      return `${tempC.toFixed(1)}°C`;
    },
    [settings.tempUnit],
  );

  const formatDate = useCallback(
    (isoOrDate: string, locale = 'en-IN', fallback = ''): string => {
      try {
        const normalized = isoOrDate.includes('T')
          ? isoOrDate
          : `${isoOrDate}T00:00:00`;
        const dt = new Date(normalized);
        if (Number.isNaN(dt.getTime())) return fallback || isoOrDate;

        const yyyy = String(dt.getFullYear());
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const dd = String(dt.getDate()).padStart(2, '0');

        if (settings.dateFormat === 'YYYY-MM-DD') {
          return `${yyyy}-${mm}-${dd}`;
        }
        if (settings.dateFormat === 'MM/DD/YYYY') {
          return `${mm}/${dd}/${yyyy}`;
        }
        return new Intl.DateTimeFormat(locale, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(dt);
      } catch {
        return fallback || isoOrDate;
      }
    },
    [settings.dateFormat],
  );

  const formatDateTime = useCallback(
    (isoOrDate: string, locale = 'en-IN', fallback = ''): string => {
      try {
        const dt = new Date(isoOrDate);
        if (Number.isNaN(dt.getTime())) return fallback || isoOrDate;
        const datePart = formatDate(isoOrDate, locale, fallback);
        const timePart = new Intl.DateTimeFormat(locale, {
          hour: '2-digit',
          minute: '2-digit',
        }).format(dt);
        return `${datePart} · ${timePart}`;
      } catch {
        return fallback || isoOrDate;
      }
    },
    [formatDate],
  );

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      resetSettings,
      setTheme,
      setTempUnit,
      setDateFormat,
      formatTemperature,
      formatDate,
      formatDateTime,
      isDarkActive,
    }),
    [
      settings,
      updateSettings,
      resetSettings,
      setTheme,
      setTempUnit,
      setDateFormat,
      formatTemperature,
      formatDate,
      formatDateTime,
      isDarkActive,
    ],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return ctx;
}
