import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Globe,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  User,
} from 'lucide-react';
import type {
  DateFormatPreference,
  FarmerProfile,
  PageId,
  TempUnit,
  ThemePreference,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';

interface SettingsPageProps {
  profile: FarmerProfile | null;
  onNavigate: (page: PageId) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ profile, onNavigate }) => {
  const { language, setLanguageCode, t } = useLanguage();
  const { settings, updateSettings, resetSettings } = useSettings();
  const [notice, setNotice] = useState<string | null>(null);

  const flashNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => {
      setNotice((prev) => (prev === text ? null : prev));
    }, 2400);
  };

  const handleTheme = (theme: ThemePreference) => {
    updateSettings({ theme });
    flashNotice(t('settingsSavedToast'));
  };

  const handleTempUnit = (tempUnit: TempUnit) => {
    updateSettings({ tempUnit });
    flashNotice(t('settingsSavedToast'));
  };

  const handleDateFormat = (dateFormat: DateFormatPreference) => {
    updateSettings({ dateFormat });
    flashNotice(t('settingsSavedToast'));
  };

  const toggleSetting = (key: 'notifyHighRisk' | 'notifyWeatherRisk' | 'notifyScanComplete') => {
    updateSettings({ [key]: !settings[key] });
    flashNotice(t('settingsSavedToast'));
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0e281b] dark:text-white">
            {t('settingsTitle')}
          </h1>
          <p className="mt-1 text-sm text-[#496354] dark:text-[#a8c2b3]">
            {t('settingsSubtitle')}
          </p>
        </div>

        {notice && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] dark:text-[#4ade80]">
            <Check className="w-4 h-4" />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* Farmer Profile summary card */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          {profile?.photoDataUrl ? (
            <img
              src={profile.photoDataUrl}
              alt={profile.name}
              className="w-12 h-12 rounded-xl object-cover border border-[#dce5dd] dark:border-white/10 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#e9f5ec] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
          )}
          <div>
            <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
              {profile?.name || t('settingsProfileCardTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-[#53685c] dark:text-[#96b0a1]">
              {profile
                ? `${profile.village}, ${profile.district}, ${profile.state} · ${profile.landAreaAcres} ac`
                : t('settingsProfileCardDesc')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="h-9 px-4 rounded-xl border border-[#c7d6ca] dark:border-white/20 text-sm font-semibold text-[#1e3528] dark:text-[#ecf5ef] hover:bg-[#edf5ee] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {t('settingsOpenProfile')}
        </button>
      </section>

      {/* Language Selection */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#e9f5ec] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] flex items-center justify-center shrink-0">
            <Globe className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
              {t('settingsLanguageTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-[#53685c] dark:text-[#96b0a1] mt-0.5">
              {t('settingsLanguageDesc')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setLanguageCode('en');
              flashNotice(t('settingsSavedToast'));
            }}
            className={`h-10 px-5 rounded-xl text-sm font-semibold border transition-colors ${
              language.code === 'en'
                ? 'bg-[#14532d] border-[#14532d] text-white dark:bg-[#22c55e] dark:border-[#22c55e] dark:text-[#052e16]'
                : 'border-[#dce5dd] dark:border-white/15 text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f5f1] dark:hover:bg-white/10'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => {
              setLanguageCode('te');
              flashNotice(t('settingsSavedToast'));
            }}
            className={`h-10 px-5 rounded-xl text-sm font-semibold border transition-colors ${
              language.code === 'te'
                ? 'bg-[#14532d] border-[#14532d] text-white dark:bg-[#22c55e] dark:border-[#22c55e] dark:text-[#052e16]'
                : 'border-[#dce5dd] dark:border-white/15 text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f5f1] dark:hover:bg-white/10'
            }`}
          >
            తెలుగు (Telugu)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('language')}
            className="h-10 px-4 rounded-xl text-sm font-semibold text-[#15803d] dark:text-[#86efac] hover:bg-[#edf5ee] dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            {t('settingsAllLanguagesBtn')} →
          </button>
        </div>
      </section>

      {/* Theme Preferences */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 space-y-4">
        <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
          {t('settingsThemeTitle')}
        </h2>
        <div className="grid grid-cols-3 gap-3 max-w-md">
          {(
            [
              { id: 'light', label: t('settingsThemeLight'), icon: Sun },
              { id: 'dark', label: t('settingsThemeDark'), icon: Moon },
              { id: 'system', label: t('settingsThemeSystem'), icon: Monitor },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = settings.theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTheme(item.id)}
                className={`p-3.5 rounded-xl border flex flex-col items-center gap-2 transition-colors ${
                  active
                    ? 'bg-[#e9f5ec] dark:bg-[#173a27] border-[#15803d] dark:border-[#4ade80] text-[#14532d] dark:text-[#86efac]'
                    : 'border-[#dce5dd] dark:border-white/15 text-[#3c5646] dark:text-[#b6cfc0] hover:bg-[#f6faf7] dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Units & Date Format */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 space-y-5">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-4.5 h-4.5 text-[#14532d] dark:text-[#86efac]" />
          <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
            {t('settingsUnitsTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold text-[#53685c] dark:text-[#96b0a1] mb-2">
              {t('settingsTempUnitLabel')}
            </p>
            <div className="flex gap-2">
              {(['C', 'F'] as TempUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => handleTempUnit(u)}
                  className={`h-9 px-4 rounded-xl border text-sm font-semibold transition-colors ${
                    settings.tempUnit === u
                      ? 'bg-[#14532d] border-[#14532d] text-white dark:bg-[#22c55e] dark:border-[#22c55e] dark:text-[#052e16]'
                      : 'border-[#dce5dd] dark:border-white/15 text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f5f1] dark:hover:bg-white/5'
                  }`}
                >
                  °{u}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#53685c] dark:text-[#96b0a1] mb-2">
              {t('settingsDateFormatLabel')}
            </p>
            <div className="flex flex-wrap gap-2">
              {(['DD MMM YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as DateFormatPreference[]).map(
                (fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleDateFormat(fmt)}
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold font-mono transition-colors ${
                      settings.dateFormat === fmt
                        ? 'bg-[#14532d] border-[#14532d] text-white dark:bg-[#22c55e] dark:border-[#22c55e] dark:text-[#052e16]'
                        : 'border-[#dce5dd] dark:border-white/15 text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f5f1] dark:hover:bg-white/5'
                    }`}
                  >
                    {fmt}
                  </button>
                ),
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 space-y-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-4.5 h-4.5 text-[#14532d] dark:text-[#86efac]" />
          <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
            {t('settingsNotifyTitle')}
          </h2>
        </div>

        <div className="divide-y divide-[#edf2ee] dark:divide-white/8">
          {(
            [
              {
                key: 'notifyHighRisk',
                title: t('settingsNotifyHighRisk'),
                desc: t('settingsNotifyHighRiskDesc'),
              },
              {
                key: 'notifyWeatherRisk',
                title: t('settingsNotifyWeather'),
                desc: t('settingsNotifyWeatherDesc'),
              },
              {
                key: 'notifyScanComplete',
                title: t('settingsNotifyScanDone'),
                desc: t('settingsNotifyScanDoneDesc'),
              },
            ] as const
          ).map((item) => {
            const checked = settings[item.key];
            return (
              <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#0e281b] dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => toggleSetting(item.key)}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    checked ? 'bg-[#15803d] dark:bg-[#22c55e]' : 'bg-[#cbd6cd] dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Reset defaults */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => {
            resetSettings();
            flashNotice(t('settingsResetConfirm'));
          }}
          className="h-9 px-4 rounded-xl border border-[#dce5dd] dark:border-white/15 text-xs font-semibold text-[#53685c] dark:text-[#96b0a1] hover:text-[#0e281b] dark:hover:text-white hover:bg-white dark:hover:bg-white/5 transition-colors inline-flex items-center gap-2"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('settingsResetBtn')}</span>
        </button>
      </div>
    </div>
  );
};
