import React from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  CloudSun,
  FileDown,
  Globe,
  History,
  Mic,
  Moon,
  Satellite,
  Sun,
} from 'lucide-react';
import type { PageId } from '../types/fieldvision';
import { FieldVisionLogo } from '../components/Logo';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import heroFieldImg from '../assets/images/hero_agritech_field_1797832633048.jpg';
import featureLeafImg from '../assets/images/feature_leaf_scan_1797832632433.jpg';
import featureSatImg from '../assets/images/feature_satellite_monitoring_1797832632765.jpg';
import benefitFarmerImg from '../assets/images/benefit_farmer_tablet_1797832633830.jpg';

interface LandingPageProps {
  onNavigate: (page: PageId) => void;
  totalScans: number;
  geeConnected: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  totalScans,
  geeConnected,
}) => {
  const { language, setLanguageCode, t } = useLanguage();
  const { settings, updateSettings, isDarkActive } = useSettings();

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleLanguage = () => {
    setLanguageCode(language.code === 'te' ? 'en' : 'te');
  };

  const toggleTheme = () => {
    updateSettings({ theme: isDarkActive ? 'light' : 'dark' });
  };

  const features = [
    {
      icon: Camera,
      title: t('landingFeatLeafTitle'),
      desc: t('landingFeatLeafDesc'),
      image: featureLeafImg,
      alt: t('landingFeatLeafAlt'),
      action: () => onNavigate('photo-analysis'),
    },
    {
      icon: Satellite,
      title: t('landingFeatSatTitle'),
      desc: t('landingFeatSatDesc'),
      image: featureSatImg,
      alt: t('landingFeatSatAlt'),
      action: () => onNavigate('satellite'),
    },
  ];

  const compactCapabilities = [
    {
      icon: CloudSun,
      title: t('landingFeatWeatherTitle'),
      desc: t('landingFeatWeatherDesc'),
      action: () => onNavigate('dashboard'),
    },
    {
      icon: Mic,
      title: t('landingFeatVoiceTitle'),
      desc: t('landingFeatVoiceDesc'),
      action: () => onNavigate('dashboard'),
    },
    {
      icon: FileDown,
      title: t('landingFeatPdfTitle'),
      desc: t('landingFeatPdfDesc'),
      action: () => onNavigate('history'),
    },
    {
      icon: History,
      title: t('landingFeatHistoryTitle'),
      desc: t('landingFeatHistoryDesc'),
      action: () => onNavigate('history'),
    },
  ];

  const steps = [
    { num: '01', title: t('landingStep1Title'), desc: t('landingStep1Desc') },
    { num: '02', title: t('landingStep2Title'), desc: t('landingStep2Desc') },
    { num: '03', title: t('landingStep3Title'), desc: t('landingStep3Desc') },
  ];

  const benefits = [
    t('landingBenefit1'),
    t('landingBenefit2'),
    t('landingBenefit3'),
    t('landingBenefit4'),
  ];

  return (
    <div className="min-h-screen bg-[#f6f9f6] dark:bg-[#09150f] text-[#0e281b] dark:text-[#ecf5ef] flex flex-col">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#dce5dd] dark:border-white/10 bg-white/95 dark:bg-[#0c1e15]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center shrink-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#15803d] rounded-lg"
          >
            <FieldVisionLogo inverted={isDarkActive} />
          </button>

          {/* Zone 2: Concise Nav Links (hidden on small mobile) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3c5646] dark:text-[#b6cfc0]">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="whitespace-nowrap shrink-0 hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors"
            >
              {t('landingNavFeatures')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="whitespace-nowrap shrink-0 hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors"
            >
              {t('landingNavHowItWorks')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('benefits')}
              className="whitespace-nowrap shrink-0 hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors"
            >
              {t('landingNavBenefits')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('language')}
              className="whitespace-nowrap shrink-0 hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors"
            >
              {t('landingNavLanguage')}
            </button>
          </nav>

          {/* Zone 3: Language, Theme, Primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-9 px-3 rounded-lg border border-[#dce5dd] dark:border-white/15 text-xs font-semibold text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#edf5ee] dark:hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              aria-label={t('uiToggleLanguage')}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{language.code === 'te' ? 'EN' : 'తెలుగు'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg border border-[#dce5dd] dark:border-white/15 text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#edf5ee] dark:hover:bg-white/10 transition-colors flex items-center justify-center shrink-0"
              aria-label={t('uiToggleTheme')}
              title={`${t('uiThemeLabel')}: ${settings.theme}`}
            >
              {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="h-9 px-4 rounded-lg bg-[#14532d] hover:bg-[#166534] dark:bg-[#22c55e] dark:hover:bg-[#16a34a] text-white dark:text-[#052e16] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {t('landingCtaDashboard')}
            </button>
          </div>
        </div>
      </header>

      {/* Full-bleed Hero */}
      <section className="relative overflow-hidden bg-[#0e281b] min-h-[540px] lg:min-h-[600px] flex items-center">
        <img
          src={heroFieldImg}
          alt="Lush green farmland stretching across sunlit agricultural plots"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#071810]/92 via-[#0b2317]/80 to-[#0e281b]/45" />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#bbf7d0] mb-4">
              {t('brandName')} · {t('landingHeroMetaPrefix')}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-tight leading-[1.08] text-white text-balance">
              {t('landingHeroHeadline')}
            </h1>
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#e2efe5] max-w-xl">
              {t('landingHeroIntro')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="h-12 px-6 rounded-xl bg-[#86efac] hover:bg-[#4ade80] text-[#052e16] font-semibold text-sm sm:text-base transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>{t('landingCtaDashboard')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('photo-analysis')}
                className="h-12 px-6 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm sm:text-base backdrop-blur-xs transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span>{t('landingCtaAnalyze')}</span>
              </button>
            </div>

            <div className="mt-10 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#d4e9da] tabular-nums">
              <span>23 {t('landingNavLanguage')}</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>
                {geeConnected ? t('landingGeeConnectedLabel') : t('landingGeeReadyLabel')}
              </span>
              {totalScans > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span>
                    {totalScans} {t('histScanCountLabel')}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Key Features Bento Grid */}
      <section id="features" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-22">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0e281b] dark:text-white text-balance">
            {t('landingFeaturesTitle')}
          </h2>
          <p className="mt-3 text-base text-[#496354] dark:text-[#a8c2b3] leading-relaxed">
            {t('landingFeaturesSubtitle')}
          </p>
        </div>

        {/* Two flagship visual cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                onClick={feat.action}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') feat.action();
                }}
                className="group cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 hover:border-[#86c99d] dark:hover:border-[#4ade80]/40 transition-all shadow-[0_2px_12px_rgba(14,40,27,0.04)]"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#e8f1ea] dark:bg-[#132e20]">
                  <img
                    src={feat.image}
                    alt={feat.alt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="p-6">
                  <div className="w-10 h-10 rounded-xl bg-[#e9f5ec] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0e281b] dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#496354] dark:text-[#a8c2b3]">
                    {feat.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* 4 compact capability cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {compactCapabilities.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.action}
                className="text-left p-5 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 hover:border-[#86c99d] dark:hover:border-[#4ade80]/40 transition-colors flex flex-col h-full"
              >
                <div className="w-9 h-9 rounded-lg bg-[#e9f5ec] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] flex items-center justify-center mb-3.5 shrink-0">
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#496354] dark:text-[#a8c2b3]">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="bg-white dark:bg-[#0c1e15] border-y border-[#dce5dd] dark:border-white/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0e281b] dark:text-white text-balance">
              {t('landingHowTitle')}
            </h2>
            <p className="mt-2.5 text-base text-[#496354] dark:text-[#a8c2b3]">
              {t('landingHowSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {steps.map((step) => (
              <div
                key={step.num}
                className="pt-6 border-t border-[#c7d6ca] dark:border-white/15 flex flex-col"
              >
                <span className="font-mono text-2xl font-bold text-[#15803d] dark:text-[#86efac] tabular-nums">
                  {step.num}
                </span>
                <h3 className="mt-3 font-display text-lg font-bold text-[#0e281b] dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#496354] dark:text-[#a8c2b3]">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits for Farmers */}
      <section id="benefits" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-22">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#e8f1ea] dark:bg-[#132e20] border border-[#dce5dd] dark:border-white/10">
              <img
                src={benefitFarmerImg}
                alt={t('landingBenefitImgAlt')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0e281b] dark:text-white text-balance">
              {t('landingBenefitsTitle')}
            </h2>
            <p className="mt-3 text-base text-[#496354] dark:text-[#a8c2b3] leading-relaxed">
              {t('landingBenefitsSubtitle')}
            </p>

            <ul className="mt-6 space-y-3.5">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#15803d] dark:text-[#4ade80] shrink-0 mt-0.5" />
                  <span className="text-sm sm:text-[15px] text-[#1e3528] dark:text-[#dbeee1] leading-relaxed">
                    {benefit}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('photo-analysis')}
                className="h-11 px-5 rounded-xl bg-[#14532d] hover:bg-[#166534] dark:bg-[#22c55e] dark:hover:bg-[#16a34a] text-white dark:text-[#052e16] text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>{t('landingCtaAnalyze')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('language')}
                className="h-11 px-5 rounded-xl border border-[#c7d6ca] dark:border-white/20 text-[#1e3528] dark:text-[#ecf5ef] hover:bg-[#edf5ee] dark:hover:bg-white/10 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t('settingsAllLanguagesBtn')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-auto border-t border-[#dce5dd] dark:border-white/10 bg-white dark:bg-[#0c1e15]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="max-w-xl">
            <FieldVisionLogo inverted={isDarkActive} />
            <p className="mt-1.5 text-xs text-[#53685c] dark:text-[#96b0a1]">
              {t('landingFooterDesc')} {t('landingFooterDisclaimer')}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-[#3c5646] dark:text-[#b6cfc0] shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors whitespace-nowrap"
            >
              {t('landingCtaDashboard')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors whitespace-nowrap"
            >
              {t('navSettings')}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="hover:text-[#14532d] dark:hover:text-[#86efac] transition-colors whitespace-nowrap"
            >
              {language.code === 'te' ? 'English' : 'తెలుగు'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
