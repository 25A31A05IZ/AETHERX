import { useState } from 'react';
import {
  LayoutDashboard,
  Satellite,
  Camera,
  FlaskConical,
  Droplets,
  GitCompareArrows,
  History,
  ClipboardList,
  UserRound,
  Languages,
  Settings,
  RotateCcw,
  Mic,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import type { PageId } from '../types/fieldvision';
import type { TranslationKey } from '../data/translations';
import { useLanguage } from '../contexts/LanguageContext';
import { FieldVisionLogo } from './Logo';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenVoice: () => void;
  onResetDemo: () => void;
  photoCount: number;
  alertCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userEmail?: string | null;
  onSignOut?: () => void;
}

const NAV_ITEMS: {
  id: PageId;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
  { id: 'satellite', labelKey: 'navSatellite', icon: Satellite },
  { id: 'photo-analysis', labelKey: 'navPhoto', icon: Camera },
  { id: 'soil', labelKey: 'navSoil', icon: FlaskConical },
  { id: 'water', labelKey: 'navWater', icon: Droplets },
  { id: 'combined', labelKey: 'navCombined', icon: GitCompareArrows },
  { id: 'history', labelKey: 'navHistory', icon: History },
  { id: 'recommendations', labelKey: 'navRecommendations', icon: ClipboardList },
  { id: 'profile', labelKey: 'navProfile', icon: UserRound },
  { id: 'language', labelKey: 'navLanguage', icon: Languages },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  onOpenVoice,
  onResetDemo,
  photoCount,
  alertCount,
  mobileOpen,
  onCloseMobile,
  userEmail,
  onSignOut,
}: SidebarProps) {
  const { language, t } = useLanguage();
  const [confirmReset, setConfirmReset] = useState(false);

  const handleNav = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const handleConfirmReset = () => {
    onResetDemo();
    setConfirmReset(false);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col bg-[#0e281b] dark:bg-[#091810] text-[#ecf4ef] border-r border-white/10">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#86efac] rounded-md"
          title={t('navLandingHome')}
        >
          <FieldVisionLogo inverted />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-[#b7d1c1] hover:text-white hover:bg-white/10 transition-colors"
          aria-label={t('closeMenuAria')}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label={t('navDashboard')}>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#86efac] ${
                isActive
                  ? 'bg-[#1a4b32] text-white'
                  : 'text-[#b7d1c1] hover:bg-white/5 hover:text-white'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#86efac]' : 'text-[#8fb39d]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{t(item.labelKey)}</span>
              </span>
              {item.id === 'photo-analysis' && photoCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#86efac]">
                  {photoCount}
                </span>
              )}
              {item.id === 'combined' && alertCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#fcd34d]">
                  {alertCount}
                </span>
              )}
              {item.id === 'language' && (
                <span className="text-[11px] text-[#86efac] truncate max-w-[68px]">
                  {language.nativeName}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Voice helper + Farm context & Reset Demo */}
      <div className="px-4 py-4 border-t border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => {
            onOpenVoice();
            onCloseMobile();
          }}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#22c55e] text-[#0a1f15] text-sm font-semibold hover:bg-[#4ade80] transition-colors whitespace-nowrap"
        >
          <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('micTapToSpeak')}</span>
        </button>

        <div className="text-xs leading-relaxed text-[#9dbca9]">
          <p className="font-medium text-[#e3efe7]">{t('farmName')}</p>
          <p>{t('demoSubtitle')}</p>
        </div>

        {userEmail ? (
          <div className="space-y-1.5">
            <p className="text-[11px] text-[#86efac] truncate">{userEmail}</p>
            <button
              type="button"
              onClick={() => {
                onSignOut?.();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#d7e8dc] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('navAuthSignOut')}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('auth')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#86efac]/35 bg-[#1a4b32]/60 text-xs font-semibold text-[#dcfce7] hover:bg-[#1a4b32] transition-colors whitespace-nowrap"
          >
            <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t('navAuthSignIn')}</span>
          </button>
        )}

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#d7e8dc] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t('resetDemo')}</span>
          </button>
        ) : (
          <div className="rounded-lg bg-[#153a28] p-2.5 space-y-2 border border-white/15">
            <p className="text-xs text-[#e6f2ea]">
              {t('confirmReset')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmReset}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-[#dcfce7] text-[#0e281b] text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap"
              >
                {t('confirm')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-white/10 text-[#e6f2ea] text-xs font-medium hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:z-30">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#07150e]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
