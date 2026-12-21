import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Sparkles, AlertTriangle, X } from 'lucide-react';
import {
  findCropByName,
  getGroupedCrops,
  type CropCategoryId,
} from '../data/crops';
import { useLanguage } from '../contexts/LanguageContext';

interface CropSelectDropdownProps {
  value: string;
  onChange: (cropId: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function CropSelectDropdown({
  value,
  onChange,
  disabled = false,
  ariaLabel,
  className = '',
}: CropSelectDropdownProps) {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedItem = useMemo(() => findCropByName(value), [value]);

  const categoryLabel = (cat: CropCategoryId): string => {
    switch (cat) {
      case 'cereals':
        return t('cropCategoryCereals');
      case 'cash':
        return t('cropCategoryCash');
      case 'oilseeds':
        return t('cropCategoryOilseeds');
      case 'pulses':
        return t('cropCategoryPulses');
      case 'vegetables':
        return t('cropCategoryVegetables');
      case 'spices':
        return t('cropCategorySpices');
      case 'fruits':
        return t('cropCategoryFruits');
      default:
        return t('cropCategoryOther');
    }
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getGroupedCrops()
      .map((group) => {
        const catText = categoryLabel(group.category).toLowerCase();
        const items = q
          ? group.items.filter(
              (item) =>
                item.label.toLowerCase().includes(q) ||
                item.teLabel.toLowerCase().includes(q) ||
                item.aliases.some((a) => a.toLowerCase().includes(q)) ||
                catText.includes(q),
            )
          : group.items;
        return { ...group, items };
      })
      .filter((g) => g.items.length > 0);
  }, [query, language.code]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const displaySelected = selectedItem
    ? language.code === 'te'
      ? selectedItem.teLabel
      : selectedItem.label
    : value || t('cropCategoryOther');

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[42px] inline-flex items-center justify-between gap-2 rounded-xl border border-[#c8d8cb] dark:border-[#244432] bg-white dark:bg-[#0d1f16] px-3.5 py-2 text-left text-sm text-[#0e281b] dark:text-[#ecf4ef] hover:border-[#8bb394] focus:outline-none focus:ring-2 focus:ring-[#166534] disabled:opacity-60 transition-colors"
      >
        <span className="truncate font-medium">{displaySelected}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#5d7367] dark:text-[#98b5a3] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 mt-1.5 w-full min-w-[260px] rounded-xl border border-[#c8d8cb] dark:border-[#244432] bg-white dark:bg-[#0f2419] shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-[#e3ebe4] dark:border-[#1e3a2b] bg-[#f7faf7] dark:bg-[#0c1d14]">
            <div className="relative flex items-center">
              <Search
                className="h-3.5 w-3.5 text-[#5d7367] dark:text-[#98b5a3] absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('cropSearchPlaceholder')}
                className="w-full rounded-lg border border-[#d6e2d9] dark:border-[#244432] bg-white dark:bg-[#0f2419] pl-8 pr-7 py-1.5 text-xs text-[#0e281b] dark:text-[#ecf4ef] placeholder:text-[#7c9485] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 p-0.5 rounded text-[#5d7367] hover:text-[#0e281b] dark:hover:text-white"
                  aria-label={t('cancel')}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto py-1">
            {groups.length === 0 ? (
              <p className="px-3 py-4 text-xs text-center text-[#5d7367] dark:text-[#98b5a3]">
                {t('cropNoMatches')}
              </p>
            ) : (
              groups.map((group) => (
                <div key={group.category} className="py-1">
                  <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5d7367] dark:text-[#98b5a3] bg-[#f4f8f5] dark:bg-[#0c1d14]">
                    {categoryLabel(group.category)}
                  </p>
                  {group.items.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    const primary = language.code === 'te' ? item.teLabel : item.label;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(item.id);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#e9f7ed] dark:bg-[#173a26] text-[#14532d] dark:text-[#86efac] font-semibold'
                            : 'text-[#0e281b] dark:text-[#ecf4ef] hover:bg-[#f2f8f4] dark:hover:bg-[#153122]'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          <span className="truncate">{primary}</span>
                        </span>
                        {item.visualAiSupported ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#eef6f0] dark:bg-[#143020] text-[#166534] dark:text-[#86efac] shrink-0">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{t('cropMlVisualBadge')}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 shrink-0">
                            <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{t('cropUnsupportedOption')}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
