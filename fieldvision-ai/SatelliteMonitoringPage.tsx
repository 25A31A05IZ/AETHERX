import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertCircle,
  Calendar,
  Camera,
  Cloud,
  Droplets,
  GitCompareArrows,
  Info,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Satellite,
  Square,
  Thermometer,
  Trash2,
  Wind,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  CombinedZoneEvaluation,
  FarmProfile,
  FieldLocation,
  GeeConfigStatus,
  GeeNdviResponse,
  LiveGpsCoords,
  LocalWeatherData,
  NdviCell,
  PageId,
  SatelliteObservation,
  SatelliteServiceStatus,
  Sentinel2Scene,
} from '../types/fieldvision';
import { DEMO_FARM_ASSETS, getNdviColor } from '../data/demoData';
import { useLanguage } from '../contexts/LanguageContext';
import { useLiveGps } from '../hooks/useLiveGps';
import type { SpeechController } from '../utils/speechPlayer';
import {
  fetchLocalWeather,
  reverseGeocodeCoords,
  searchSentinel2Scenes,
  type ReverseGeocodeResult,
} from '../services/satelliteProvider';
import { AudioGuideButton } from '../components/AudioGuideButton';
import { SatelliteFieldMap } from '../components/SatelliteFieldMap';
import { PhotoObservationModal } from '../components/PhotoObservationModal';

interface SatelliteMonitoringPageProps {
  farm: FarmProfile;
  fieldLocation: FieldLocation | null;
  onOpenLocationModal: () => void;
  onUpdateFieldLocation: (loc: FieldLocation) => void;
  onClearFieldLocation: () => void;
  observations: SatelliteObservation[];
  selectedDate: string;
  onChangeDate: (date: string) => void;
  compareDate: string;
  onChangeCompareDate: (date: string) => void;
  compareMode: boolean;
  onToggleCompareMode: (value: boolean) => void;
  selectedZoneId: string;
  onSelectZone: (zoneId: string, goToPage?: PageId) => void;
  photos: AnalyzedPhotoRecord[];
  evaluations: CombinedZoneEvaluation[];
  onDeletePhoto: (id: string) => void;
  speech: SpeechController;
  geeStatus: GeeConfigStatus | null;
  geeResult: GeeNdviResponse | null;
  geeLoading: boolean;
  geeMaxCloud: number;
  onChangeGeeMaxCloud: (value: number) => void;
  onRefreshGee: (lat?: number | null, lng?: number | null, maxCloudOverride?: number) => Promise<void>;
}

type MapMode = 'live-map' | 'demo-grid';
type LayerView = 'overlay' | 'grid' | 'aerial';
type GeeTileMode = 'none' | 'ndvi' | 'rgb';

function deltaColor(delta: number): string {
  if (delta >= 0.04) return '#15803d';
  if (delta >= -0.03) return '#64748b';
  if (delta >= -0.1) return '#d97706';
  return '#dc2626';
}

export function SatelliteMonitoringPage({
  farm,
  fieldLocation,
  onOpenLocationModal,
  onUpdateFieldLocation,
  onClearFieldLocation,
  observations,
  selectedDate,
  onChangeDate,
  compareDate,
  onChangeCompareDate,
  compareMode,
  onToggleCompareMode,
  selectedZoneId,
  onSelectZone,
  photos,
  evaluations,
  onDeletePhoto,
  speech,
  geeStatus,
  geeResult,
  geeLoading,
  geeMaxCloud,
  onChangeGeeMaxCloud,
  onRefreshGee,
}: SatelliteMonitoringPageProps) {
  const {
    language,
    t,
    translatePlotName,
    translatePlotNote,
    translateCropName,
    translateIrrigation,
    formatShortDate,
    formatLongDate,
  } = useLanguage();
  const gps = useLiveGps();

  const [mapMode, setMapMode] = useState<MapMode>('live-map');
  const [layerView, setLayerView] = useState<LayerView>('overlay');
  const [selectedCellId, setSelectedCellId] = useState<string>('G5');
  const [aerialError, setAerialError] = useState(false);

  const [showDemoNdviOverlay, setShowDemoNdviOverlay] = useState(true);
  const [liveTileMode, setLiveTileMode] = useState<GeeTileMode>('none');
  const [showPhotoMarkers, setShowPhotoMarkers] = useState(true);
  const [activePhotoModal, setActivePhotoModal] = useState<AnalyzedPhotoRecord | null>(null);
  const [scenes, setScenes] = useState<Sentinel2Scene[]>([]);
  const [satStatus, setSatStatus] = useState<SatelliteServiceStatus | null>(null);
  const [scenesLoading, setScenesLoading] = useState(false);

  const [liveGeo, setLiveGeo] = useState<ReverseGeocodeResult | null>(null);
  const [weather, setWeather] = useState<LocalWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [gpsSavedToast, setGpsSavedToast] = useState<string | null>(null);

  const liveGeeData = geeResult?.ok && geeResult.data ? geeResult.data : null;
  const hasLiveGeeNdviTile = Boolean(liveGeeData?.ndviLayer.tileUrlTemplate);
  const hasLiveGeeRgbTile = Boolean(liveGeeData?.rgbLayer.tileUrlTemplate);

  // Automatically display real Earth Engine NDVI raster layer when available
  useEffect(() => {
    if (hasLiveGeeNdviTile) {
      setLiveTileMode('ndvi');
    } else if (!hasLiveGeeRgbTile) {
      setLiveTileMode('none');
    }
  }, [hasLiveGeeNdviTile, hasLiveGeeRgbTile, liveGeeData?.sceneId]);

  const activeCoords = useMemo(() => {
    if (fieldLocation) {
      return {
        latitude: fieldLocation.latitude,
        longitude: fieldLocation.longitude,
      };
    }
    if (gps.liveCoords) {
      return {
        latitude: gps.liveCoords.latitude,
        longitude: gps.liveCoords.longitude,
      };
    }
    return null;
  }, [fieldLocation, gps.liveCoords]);

  const activeLat = activeCoords?.latitude ?? null;
  const activeLng = activeCoords?.longitude ?? null;

  const showSavedFeedback = useCallback((msg: string) => {
    setGpsSavedToast(msg);
    window.setTimeout(() => {
      setGpsSavedToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadSentinelScenes = useCallback(async () => {
    if (activeLat === null || activeLng === null) {
      setScenes([]);
      return;
    }
    setScenesLoading(true);
    try {
      const resp = await searchSentinel2Scenes(activeLat, activeLng, 5);
      setScenes(resp.scenes ?? []);
      setSatStatus(resp.status ?? null);
    } catch {
      setScenes([]);
    } finally {
      setScenesLoading(false);
    }
  }, [activeLat, activeLng]);

  useEffect(() => {
    void loadSentinelScenes();
  }, [loadSentinelScenes]);

  const loadWeather = useCallback(async () => {
    if (activeLat === null || activeLng === null) {
      setWeather(null);
      return;
    }
    setWeatherLoading(true);
    try {
      const data = await fetchLocalWeather(activeLat, activeLng);
      setWeather(data);
    } catch {
      setWeather(null);
    } finally {
      setWeatherLoading(false);
    }
  }, [activeLat, activeLng]);

  useEffect(() => {
    void loadWeather();
  }, [loadWeather]);

  const reverseGeocodeAndBuildLocation = useCallback(
    async (coords: LiveGpsCoords, source: 'gps' | 'manual'): Promise<FieldLocation> => {
      const geo = await reverseGeocodeCoords(
        coords.latitude,
        coords.longitude,
        language.code,
      ).catch(() => ({} as ReverseGeocodeResult));
      if (geo.village || geo.mandal || geo.district || geo.state) {
        setLiveGeo(geo);
      }
      return {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracyMeters,
        village: geo.village || undefined,
        mandal: geo.mandal || undefined,
        district: geo.district || undefined,
        state: geo.state || undefined,
        source,
        consentGranted: true,
        updatedAt: new Date().toISOString(),
      };
    },
    [language.code],
  );

  const handleUseCurrentLocation = useCallback(async () => {
    if (!fieldLocation?.consentGranted) {
      onOpenLocationModal();
      return;
    }
    const coords = await gps.requestCurrentPosition();
    if (!coords) return;
    const saved = await reverseGeocodeAndBuildLocation(coords, 'gps');
    onUpdateFieldLocation(saved);
    showSavedFeedback(t('gpsSavedMsg'));
  }, [
    fieldLocation,
    gps,
    onOpenLocationModal,
    onUpdateFieldLocation,
    reverseGeocodeAndBuildLocation,
    showSavedFeedback,
    t,
  ]);

  const handleToggleLiveTracking = useCallback(() => {
    if (gps.isWatching) {
      gps.stopWatching();
      return;
    }
    if (!fieldLocation?.consentGranted) {
      onOpenLocationModal();
      return;
    }
    gps.startWatching((coords) => {
      void reverseGeocodeCoords(coords.latitude, coords.longitude, language.code)
        .then((geo) => {
          if (geo.village || geo.mandal || geo.district || geo.state) {
            setLiveGeo(geo);
          }
        })
        .catch(() => undefined);
    });
  }, [fieldLocation, gps, language.code, onOpenLocationModal]);

  const handleSaveCurrentGps = useCallback(async () => {
    if (!gps.liveCoords) return;
    const saved = await reverseGeocodeAndBuildLocation(gps.liveCoords, 'gps');
    onUpdateFieldLocation(saved);
    showSavedFeedback(t('gpsSavedMsg'));
  }, [gps.liveCoords, onUpdateFieldLocation, reverseGeocodeAndBuildLocation, showSavedFeedback, t]);

  const handleClearLocation = useCallback(() => {
    gps.stopWatching();
    setLiveGeo(null);
    setScenes([]);
    setWeather(null);
    onClearFieldLocation();
  }, [gps, onClearFieldLocation]);

  const handleMapClickMove = useCallback(
    async (lat: number, lng: number) => {
      const next: FieldLocation = {
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        village: fieldLocation?.village,
        mandal: fieldLocation?.mandal,
        district: fieldLocation?.district,
        state: fieldLocation?.state,
        source: 'manual',
        consentGranted: true,
        accuracyMeters: undefined,
        updatedAt: new Date().toISOString(),
      };
      onUpdateFieldLocation(next);
      const geo = await reverseGeocodeCoords(lat, lng, language.code).catch(
        () => ({} as ReverseGeocodeResult),
      );
      if (geo.village || geo.mandal || geo.district || geo.state) {
        setLiveGeo(geo);
        onUpdateFieldLocation({
          ...next,
          village: geo.village || undefined,
          mandal: geo.mandal || undefined,
          district: geo.district || undefined,
          state: geo.state || undefined,
        });
      }
      showSavedFeedback(t('gpsSavedMsg'));
    },
    [fieldLocation, language.code, onUpdateFieldLocation, showSavedFeedback, t],
  );

  const currentObs = useMemo(
    () => observations.find((o) => o.date === selectedDate) ?? observations[observations.length - 1],
    [observations, selectedDate],
  );
  const baselineObs = useMemo(
    () => observations.find((o) => o.date === compareDate) ?? observations[0],
    [observations, compareDate],
  );

  const selectedCell: NdviCell = useMemo(() => {
    return (
      currentObs.cells.find((c) => c.id === selectedCellId) ??
      currentObs.cells.find((c) => c.zoneId === selectedZoneId) ??
      currentObs.cells[0]
    );
  }, [currentObs, selectedCellId, selectedZoneId]);

  const baselineCell = useMemo(() => {
    return baselineObs.cells.find((c) => c.id === selectedCell.id) ?? baselineObs.cells[0];
  }, [baselineObs, selectedCell]);

  const cellHistory = useMemo(() => {
    return observations.map((obs) => {
      const match = obs.cells.find((c) => c.id === selectedCell.id);
      return {
        label: formatShortDate(obs.date, obs.shortDate),
        ndvi: match ? match.ndvi : 0,
      };
    });
  }, [observations, selectedCell, formatShortDate]);

  const summaryCounts = useMemo(() => {
    let high = 0;
    let mod = 0;
    let low = 0;
    let sum = 0;
    for (const c of currentObs.cells) {
      sum += c.ndvi;
      if (c.ndvi >= 0.62) high++;
      else if (c.ndvi >= 0.44) mod++;
      else low++;
    }
    return {
      avg: (sum / currentObs.cells.length).toFixed(2),
      high,
      mod,
      low,
    };
  }, [currentObs]);

  const selectedDelta = Number((selectedCell.ndvi - baselineCell.ndvi).toFixed(2));
  const selectedZone = farm.zones.find((z) => z.id === selectedCell.zoneId) ?? farm.zones[0];

  const getLocalizedBand = (ndvi: number) => {
    if (ndvi >= 0.62) return t('bandHigh');
    if (ndvi >= 0.44) return t('bandModerate');
    return t('bandLow');
  };

  const handleCellClick = (cell: NdviCell) => {
    setSelectedCellId(cell.id);
    onSelectZone(cell.zoneId);
  };

  const satModeLabel =
    satStatus?.activeMode === 'earth-engine-sentinel2'
      ? t('satModeGee')
      : satStatus?.activeMode === 'sentinel-hub'
        ? t('satModeSentinelHub')
        : satStatus?.activeMode === 'open-stac-metadata'
          ? t('satModeStac')
          : t('satModeDemo');

  const fieldLocDisplay = fieldLocation
    ? [
        fieldLocation.village,
        fieldLocation.mandal,
        fieldLocation.district,
        fieldLocation.state,
      ]
        .filter(Boolean)
        .join(', ') || `${fieldLocation.latitude.toFixed(5)}°, ${fieldLocation.longitude.toFixed(5)}°`
    : liveGeo
      ? [liveGeo.village, liveGeo.mandal, liveGeo.district, liveGeo.state]
          .filter(Boolean)
          .join(', ') || t('gpsNotSet')
      : t('gpsNotSet');

  const sourceLabel = !fieldLocation
    ? gps.liveCoords
      ? t('gpsSourceGps')
      : t('gpsSourceDemo')
    : fieldLocation.source === 'gps'
      ? t('gpsSourceGps')
      : t('gpsSourceManual');

  const gpsErrorText =
    gps.errorCode === 'permission_denied'
      ? t('gpsDeniedMsg')
      : gps.errorCode === 'timeout'
        ? t('gpsTimeoutMsg')
        : gps.errorCode === 'unavailable'
          ? t('gpsUnavailableMsg')
          : gps.errorCode === 'unsupported'
            ? t('gpsUnsupportedMsg')
            : null;

  const hasUnsavedLiveDiff = Boolean(
    gps.liveCoords &&
      (!fieldLocation ||
        Math.abs(gps.liveCoords.latitude - fieldLocation.latitude) > 0.0001 ||
        Math.abs(gps.liveCoords.longitude - fieldLocation.longitude) > 0.0001),
  );

  return (
    <div className="space-y-6">
      {/* Honest Satellite & Demo Data Notice + Audio Guide */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#f0f7f2] border border-[#cde0d1] px-4 py-3.5 text-sm text-[#1e3d2b]">
        <div className="flex items-start gap-3">
          <Info className="h-4 w-4 text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-semibold">{satModeLabel}.</strong>{' '}
            {t('satNdviTileNotice')}
          </p>
        </div>
        <AudioGuideButton
          id="guide-satellite"
          text={t('guideSatellite')}
          speech={speech}
          size="sm"
        />
      </div>

      {/* Mode Switcher + Real-Time GPS Location Strip */}
      <div className="bg-white border border-[#dde5de] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#f0f4f1] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setMapMode('live-map')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mapMode === 'live-map'
                  ? 'bg-[#0e281b] text-white shadow-sm'
                  : 'text-[#41574b] hover:text-[#0e281b]'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('satTabLiveMap')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('demo-grid')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mapMode === 'demo-grid'
                  ? 'bg-[#0e281b] text-white shadow-sm'
                  : 'text-[#41574b] hover:text-[#0e281b]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('satTabNdviGrid')}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleUseCurrentLocation()}
              disabled={gps.locating}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#14532d] text-white text-xs font-semibold hover:bg-[#0e281b] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {gps.locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#86efac]" aria-hidden="true" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-[#86efac]" aria-hidden="true" />
              )}
              <span>
                {gps.locating ? t('gpsLocating') : t('gpsUseMyLocationBtn')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleLiveTracking}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                gps.isWatching
                  ? 'bg-[#dc2626] border-[#dc2626] text-white hover:bg-[#b91c1c]'
                  : 'bg-white border-[#c8d8cb] text-[#0e281b] hover:bg-[#f1f6f2]'
              }`}
            >
              {gps.isWatching ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>{t('gpsStopSharingBtn')}</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-[#2563eb]" aria-hidden="true" />
                  <span>{t('gpsStartLiveBtn')}</span>
                </>
              )}
            </button>

            {hasUnsavedLiveDiff && (
              <button
                type="button"
                onClick={() => void handleSaveCurrentGps()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#2563eb] text-white text-xs font-semibold hover:bg-[#1d4ed8] transition-colors whitespace-nowrap"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('gpsSaveCurrentBtn')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-[#c8d8cb] bg-white text-[#1e3d2b] text-xs font-medium hover:bg-[#f1f6f2] transition-colors whitespace-nowrap"
            >
              <span>{t('gpsMarkOnMapBtn')}</span>
            </button>

            {fieldLocation && (
              <button
                type="button"
                onClick={handleClearLocation}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-xs font-medium hover:bg-[#fee2e2] transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('gpsClearLocationBtn')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Location Readout Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ebf1ec]">
          <div className="flex items-start gap-2.5 text-xs text-[#33483c]">
            <MapPin className="h-4 w-4 text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#0e281b]">{fieldLocDisplay}</p>
              {activeCoords ? (
                <p className="font-mono text-[11px] text-[#5d7367] tabular-nums mt-0.5">
                  {activeCoords.latitude.toFixed(5)}°, {activeCoords.longitude.toFixed(5)}° · {sourceLabel}
                  {(gps.liveCoords?.accuracyMeters ?? fieldLocation?.accuracyMeters)
                    ? ` · ±${gps.liveCoords?.accuracyMeters ?? fieldLocation?.accuracyMeters}${t('gpsMetersUnit')}`
                    : ''}
                </p>
              ) : (
                <p className="text-[11px] text-[#6b7d72] mt-0.5">{t('gpsManualHint')}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gps.isWatching && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eff6ff] border border-[#bfdbfe] text-[11px] font-semibold text-[#1d4ed8]">
                <span className="h-2 w-2 rounded-full bg-[#2563eb] animate-pulse" aria-hidden="true" />
                {t('gpsLiveActiveLabel')}
              </span>
            )}
            {gpsSavedToast && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f0fdf4] border border-[#86efac] text-[11px] font-semibold text-[#14532d]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {gpsSavedToast}
              </span>
            )}
          </div>
        </div>

        {gpsErrorText && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#991b1b]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{gpsErrorText}</p>
          </div>
        )}
      </div>

      {/* LIVE SATELLITE MAP + SENTINEL-2 + FARMER PHOTO PINS */}
      {mapMode === 'live-map' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 bg-white border border-[#dde5de] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0e281b]">
                  {t('satTabLiveMap')}
                </h2>
                <p className="text-xs text-[#5d7367] mt-0.5">
                  {t('satMapClickToMove')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {hasLiveGeeNdviTile && (
                  <button
                    type="button"
                    onClick={() => setLiveTileMode(liveTileMode === 'ndvi' ? 'none' : 'ndvi')}
                    className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap ${
                      liveTileMode === 'ndvi'
                        ? 'bg-[#14532d] border-[#14532d] text-white'
                        : 'bg-white border-[#c8d8cb] text-[#14532d]'
                    }`}
                  >
                    {t('geeLayerNdviBtn')}
                  </button>
                )}
                {hasLiveGeeRgbTile && (
                  <button
                    type="button"
                    onClick={() => setLiveTileMode(liveTileMode === 'rgb' ? 'none' : 'rgb')}
                    className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap ${
                      liveTileMode === 'rgb'
                        ? 'bg-[#0e281b] border-[#0e281b] text-white'
                        : 'bg-white border-[#c8d8cb] text-[#0e281b]'
                    }`}
                  >
                    {t('geeLayerRgbBtn')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLiveTileMode('none');
                    setShowDemoNdviOverlay((prev) => !prev);
                  }}
                  className={`px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
                    liveTileMode === 'none' && showDemoNdviOverlay
                      ? 'bg-[#f0fdf4] border-[#86efac] text-[#14532d]'
                      : 'bg-white border-[#c8d8cb] text-[#4f6559]'
                  }`}
                >
                  {t('satMapNdviOverlayLabel')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPhotoMarkers((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
                    showPhotoMarkers
                      ? 'bg-[#0e281b] border-[#0e281b] text-white'
                      : 'bg-white border-[#c8d8cb] text-[#4f6559]'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t('satMapPhotosToggle')} ({photos.length})
                  </span>
                </button>
              </div>
            </div>

            {!activeCoords && (
              <div className="rounded-lg bg-[#f0f7f2] border border-[#cde0d1] px-3.5 py-2.5 text-xs text-[#1e3d2b] leading-relaxed">
                {t('gpsNoLocationMapHint')}
              </div>
            )}

            <SatelliteFieldMap
              fieldLocation={fieldLocation}
              livePosition={gps.liveCoords}
              photos={photos}
              currentObservation={currentObs}
              showDemoNdviOverlay={showDemoNdviOverlay && liveTileMode === 'none'}
              showPhotoMarkers={showPhotoMarkers}
              liveNdviTileUrl={liveGeeData?.ndviLayer.tileUrlTemplate ?? null}
              liveRgbTileUrl={liveGeeData?.rgbLayer.tileUrlTemplate ?? null}
              liveTileMode={liveTileMode}
              liveAoiBounds={liveGeeData?.aoiBounds ?? null}
              interactiveMove
              onMapClickLocation={(lat, lng) => void handleMapClickMove(lat, lng)}
              onSelectPhotoMarker={(photo) => setActivePhotoModal(photo)}
              selectedPhotoId={activePhotoModal?.id ?? null}
            />

            {/* Clear legend distinguishing real satellite vs farmer photos vs demo NDVI */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#33483c] pt-1">
              <span className="font-semibold text-[#0e281b]">{t('satMapLegendTitle')}:</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-[#2563eb] border-2 border-white shadow-sm" aria-hidden="true" />
                {t('satMapLegendField')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-3.5 rounded-md border-2 border-[#d97706] bg-[#0e281b]" aria-hidden="true" />
                {t('satMapLegendPhoto')}
              </span>
              {liveTileMode === 'ndvi' && hasLiveGeeNdviTile ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#14532d]">
                  <span className="h-3 w-6 rounded-sm bg-gradient-to-r from-[#dc2626] via-[#eab308] to-[#14532d] border border-white shadow-sm" aria-hidden="true" />
                  {t('geeLegendLiveNdvi')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm bg-[#22c55e]/60 border border-white shadow-sm" aria-hidden="true" />
                  {t('satMapLegendDemoNdvi')}
                </span>
              )}
            </div>

            <p className="rounded-lg bg-[#fffbeb] border border-[#fde68a] px-3.5 py-2.5 text-xs text-[#78350f] leading-relaxed">
              {t('satPhotoPinDisclosure')}
            </p>
          </div>

          {/* Right column: Live GEE NDVI + Real Sentinel-2 Pass Metadata + Weather + Photo Pins */}
          <div className="xl:col-span-4 space-y-5">
            {/* Live Google Earth Engine Sentinel-2 NDVI Panel */}
            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-[#0e281b]">
                      {t('geeTitle')}
                    </h3>
                    {liveGeeData ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#14532d] text-white text-[10px] font-semibold tracking-wide">
                        {t('geeLiveBadge')}
                      </span>
                    ) : geeStatus && !geeStatus.configured ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#fffbeb] border border-[#fde68a] text-[#92400e] text-[10px] font-semibold tracking-wide">
                        {t('geeNotConfiguredBadge')}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#5d7367] leading-relaxed">
                    {t('geeSub')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onRefreshGee(activeLat, activeLng, geeMaxCloud)}
                  disabled={geeLoading || activeLat === null || activeLng === null}
                  className="p-2 rounded-lg border border-[#c8d8cb] text-[#14532d] hover:bg-[#f1f6f2] disabled:opacity-50 shrink-0"
                  aria-label={t('geeRefreshBtn')}
                  title={t('geeRefreshBtn')}
                >
                  <RefreshCw className={`h-4 w-4 ${geeLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 text-[#41574b] font-medium">
                  <span>{t('geeMaxCloudFilterLabel')}</span>
                  <select
                    value={geeMaxCloud}
                    onChange={(e) => onChangeGeeMaxCloud(Number(e.target.value))}
                    className="rounded-md border border-[#c8d8cb] bg-white px-2 py-1 text-xs text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                  >
                    <option value={20}>≤ 20%</option>
                    <option value={35}>≤ 35%</option>
                    <option value={60}>≤ 60%</option>
                  </select>
                </label>
                <span className="font-mono text-[10px] text-[#5d7367]">(B8 - B4) / (B8 + B4)</span>
              </div>

              {activeCoords === null && (
                <p className="text-xs text-[#5d7367] bg-[#f7faf7] border border-[#e3ebe4] rounded-lg p-3 leading-relaxed">
                  {t('geeNeedLocation')}
                </p>
              )}

              {activeCoords !== null && geeLoading && (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-[#41574b]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#166534]" aria-hidden="true" />
                  <span>{t('geeLoading')}</span>
                </div>
              )}

              {activeCoords !== null && !geeLoading && liveGeeData && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-[#f0fdf4] border border-[#86efac] p-2.5">
                      <p className="text-[#166534]">{t('geeAvgNdviLabel')}</p>
                      <p className="font-mono text-xl font-bold text-[#0e281b] mt-0.5 tabular-nums">
                        {liveGeeData.avgNdvi !== null ? liveGeeData.avgNdvi.toFixed(3) : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <p className="text-[#5d7367]">{t('geeCloudLabel')}</p>
                      <p className="font-mono text-xl font-bold text-[#0e281b] mt-0.5 tabular-nums">
                        {liveGeeData.cloudCoverPercent !== null
                          ? `${liveGeeData.cloudCoverPercent}%`
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <p className="text-[#5d7367]">
                        {t('geeMinNdviLabel')} / {t('geeMaxNdviLabel')}
                      </p>
                      <p className="font-mono text-sm font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {liveGeeData.minNdvi !== null ? liveGeeData.minNdvi.toFixed(2) : '—'} –{' '}
                        {liveGeeData.maxNdvi !== null ? liveGeeData.maxNdvi.toFixed(2) : '—'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <p className="text-[#5d7367]">{t('geeValidPixelsLabel')}</p>
                      <p className="font-mono text-sm font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {liveGeeData.validPixelEstimate ?? '—'}
                      </p>
                    </div>
                  </div>

                  <div className="text-[11px] text-[#4f6559] space-y-1 border-t border-[#ebf1ec] pt-2.5">
                    <p>
                      <span className="font-medium text-[#0e281b]">{t('geeDateLabel')}:</span>{' '}
                      {formatLongDate(
                        liveGeeData.acquisitionDate.slice(0, 10),
                        liveGeeData.acquisitionDate.slice(0, 10),
                      )}{' '}
                      · {liveGeeData.platform}
                    </p>
                    <p className="font-mono truncate" title={liveGeeData.sceneId}>
                      <span className="font-sans font-medium text-[#0e281b]">{t('geeSceneLabel')}:</span>{' '}
                      {liveGeeData.sceneId}
                    </p>
                    <p>
                      <span className="font-medium text-[#0e281b]">{t('geeDatasetLabel')}:</span>{' '}
                      <span className="font-mono">{liveGeeData.dataset}</span>
                    </p>
                  </div>

                  {liveGeeData.isCloudy && (
                    <p className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-2.5 text-[11px] text-[#78350f]">
                      {t('geeCloudyWarning')}
                    </p>
                  )}
                  {!hasLiveGeeNdviTile && (
                    <p className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-2.5 text-[11px] text-[#78350f]">
                      {t('geeNoTileWarning')}
                    </p>
                  )}
                </div>
              )}

              {activeCoords !== null && !geeLoading && !liveGeeData && (
                <div
                  role="alert"
                  className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-3 text-xs text-[#78350f] space-y-2"
                >
                  {(() => {
                    const code =
                      geeResult?.errorCode ?? geeStatus?.validationErrorCode ?? 'GEE_NOT_CONFIGURED';
                    const missing =
                      geeResult?.missingVariables ?? geeStatus?.missingVariables ?? [];
                    if (code === 'GEE_NOT_CONFIGURED') {
                      return (
                        <>
                          <p className="font-semibold">{t('geeErrNotConfigured')}</p>
                          {missing.length > 0 && (
                            <p className="font-mono text-[11px] text-[#92400e]">
                              {missing.join(', ')}
                            </p>
                          )}
                          <p className="leading-relaxed">{t('geeErrNotConfiguredHint')}</p>
                        </>
                      );
                    }
                    if (code === 'GEE_INVALID_PROJECT_ID') return <p>{t('geeErrInvalidProjectId')}</p>;
                    if (code === 'GEE_INVALID_SERVICE_ACCOUNT') {
                      return <p>{t('geeErrInvalidServiceAccount')}</p>;
                    }
                    if (code === 'GEE_INVALID_PRIVATE_KEY') return <p>{t('geeErrInvalidPrivateKey')}</p>;
                    if (code === 'GEE_AUTH_FAILED') return <p>{t('geeErrAuthFailed')}</p>;
                    if (code === 'GEE_NO_IMAGES') return <p>{t('geeErrNoImages')}</p>;
                    if (code === 'GEE_CLOUDY_IMAGES') {
                      return (
                        <p>
                          {t('geeErrCloudyImages')}
                          {geeResult?.minCloudCoverFound !== null &&
                          geeResult?.minCloudCoverFound !== undefined
                            ? ` (${t('geeErrMinCloudFound')} ${geeResult.minCloudCoverFound}%)`
                            : ''}
                        </p>
                      );
                    }
                    if (code === 'GEE_TIMEOUT') return <p>{t('geeErrTimeout')}</p>;
                    return <p>{t('geeErrApiError')}</p>;
                  })()}
                  <button
                    type="button"
                    onClick={() => void onRefreshGee(activeLat, activeLng, geeMaxCloud)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#78350f] text-white text-[11px] font-semibold hover:bg-[#451a03] transition-colors"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>{t('geeRetryBtn')}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0e281b]">
                    {t('satScenesTitle')}
                  </h3>
                  <p className="text-xs text-[#5d7367] mt-0.5 leading-relaxed">
                    {t('satScenesSub')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadSentinelScenes()}
                  disabled={scenesLoading}
                  className="p-2 rounded-lg border border-[#c8d8cb] text-[#14532d] hover:bg-[#f1f6f2] disabled:opacity-50 shrink-0"
                  aria-label={t('satScenesRefreshBtn')}
                  title={t('satScenesRefreshBtn')}
                >
                  <RefreshCw className={`h-4 w-4 ${scenesLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                </button>
              </div>

              {scenesLoading && (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-[#41574b]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#166534]" aria-hidden="true" />
                  <span>{t('satScenesLoading')}</span>
                </div>
              )}

              {!scenesLoading && scenes.length === 0 && (
                <p className="text-xs text-[#5d7367] bg-[#f7faf7] border border-[#e3ebe4] rounded-lg p-3.5 leading-relaxed">
                  {t('satScenesEmpty')}
                </p>
              )}

              {!scenesLoading && scenes.length > 0 && (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {scenes.map((sc) => (
                    <div
                      key={sc.id}
                      className="rounded-xl border border-[#e1ebe2] bg-[#fafcfa] p-3 flex items-start gap-3"
                    >
                      {sc.thumbnailUrl ? (
                        <img
                          src={sc.thumbnailUrl}
                          alt={sc.id}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 rounded-lg object-cover border border-[#d6e2d8] shrink-0 bg-[#153a28]"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-lg bg-[#e8f2ea] flex items-center justify-center text-[#166534] shrink-0">
                          <Satellite className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <p className="font-semibold text-[#0e281b] truncate">
                          {formatLongDate(sc.acquisitionDate.slice(0, 10), sc.acquisitionDate.slice(0, 10))}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#4f6559]">
                          <span>{sc.platform}</span>
                          {sc.cloudCoverPercent !== null && (
                            <span className="inline-flex items-center gap-1">
                              <Cloud className="h-3 w-3" aria-hidden="true" />
                              {t('satSceneCloud')}: {sc.cloudCoverPercent}%
                            </span>
                          )}
                        </div>
                        {sc.sunElevation !== null && sc.sunElevation !== undefined && (
                          <p className="text-[11px] text-[#6d8276]">
                            {t('satSceneSun')}: {sc.sunElevation}°
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Local Field Weather Card (Open-Meteo live data for actual field coords) */}
            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0e281b]">
                    {t('weatherTitle')}
                  </h3>
                  <p className="text-xs text-[#5d7367] mt-0.5 leading-relaxed">
                    {t('weatherSub')}
                  </p>
                </div>
                {activeCoords && (
                  <button
                    type="button"
                    onClick={() => void loadWeather()}
                    disabled={weatherLoading}
                    className="p-2 rounded-lg border border-[#c8d8cb] text-[#14532d] hover:bg-[#f1f6f2] disabled:opacity-50 shrink-0"
                    aria-label={t('weatherTitle')}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>

              {!activeCoords && (
                <p className="text-xs text-[#5d7367] bg-[#f7faf7] border border-[#e3ebe4] rounded-lg p-3 leading-relaxed">
                  {t('regionalAdviceNoLoc')}
                </p>
              )}

              {activeCoords && weatherLoading && (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-[#41574b]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#166534]" aria-hidden="true" />
                  <span>{t('weatherLoading')}</span>
                </div>
              )}

              {activeCoords && !weatherLoading && !weather && (
                <p className="text-xs text-[#5d7367] bg-[#f7faf7] border border-[#e3ebe4] rounded-lg p-3 leading-relaxed">
                  {t('weatherUnavailable')}
                </p>
              )}

              {activeCoords && !weatherLoading && weather && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <div className="flex items-center gap-1.5 text-[#5d7367]">
                        <Thermometer className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                        <span>{t('weatherTempLabel')}</span>
                      </div>
                      <p className="font-mono text-base font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {weather.temperatureC}°C
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <div className="flex items-center gap-1.5 text-[#5d7367]">
                        <Droplets className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                        <span>{t('weatherHumidityLabel')}</span>
                      </div>
                      <p className="font-mono text-base font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {weather.humidityPercent}%
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <div className="flex items-center gap-1.5 text-[#5d7367]">
                        <Cloud className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                        <span>{t('weatherRain3DayLabel')}</span>
                      </div>
                      <p className="font-mono text-base font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {weather.forecast3DayRainMm} mm
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f6faf7] border border-[#e2ece4] p-2.5">
                      <div className="flex items-center gap-1.5 text-[#5d7367]">
                        <Wind className="h-3.5 w-3.5 text-[#0f766e]" aria-hidden="true" />
                        <span>{t('weatherWindLabel')}</span>
                      </div>
                      <p className="font-mono text-base font-semibold text-[#0e281b] mt-1 tabular-nums">
                        {weather.windSpeedKmh} km/h
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#6b7d72]">{t('weatherSourceNote')}</p>
                </div>
              )}
            </div>

            {/* Regional Field Note Card */}
            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-2">
              <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                {t('regionalAdviceTitle')}
              </h3>
              {!activeCoords ? (
                <p className="text-xs text-[#5d7367] leading-relaxed">
                  {t('regionalAdviceNoLoc')}
                </p>
              ) : (
                <div className="space-y-1.5 text-xs text-[#41574b] leading-relaxed">
                  <p className="font-medium text-[#14532d]">{fieldLocDisplay}</p>
                  <p>{t('regionalAdviceBody')}</p>
                </div>
              )}
            </div>

            {/* Linked Farmer Photo Observations Quick List */}
            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                  {t('satMapPhotosToggle')} ({photos.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectZone(selectedZoneId, 'photo-analysis')}
                  className="text-xs font-medium text-[#166534] hover:underline"
                >
                  {t('addPlotPhotoBtn')}
                </button>
              </div>
              {photos.length === 0 ? (
                <p className="text-xs text-[#5d7367] leading-relaxed">
                  {t('satNoPhotosOnMap')}
                </p>
              ) : (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {photos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePhotoModal(p)}
                      className="w-full flex items-center gap-3 p-2 rounded-lg border border-[#e3ebe4] hover:border-[#8bb394] hover:bg-[#f6faf7] text-left transition-colors"
                    >
                      <img
                        src={p.previewDataUrl}
                        alt={p.fileName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-md object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0e281b] truncate">
                          {p.analysis.likelyProblem || translatePlotName(p.zoneId, p.zoneLabel)}
                        </p>
                        <p className="text-[11px] text-[#5d7367] truncate">
                          {translatePlotName(p.zoneId, p.zoneLabel)} · {translateCropName(p.cropType)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRESERVED SAMPLE NDVI GRID (DEMO) */}
      {mapMode === 'demo-grid' && (
        <>
          {/* Controls Bar */}
          <div className="bg-white border border-[#dde5de] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-[#41574b]">
            <Calendar className="h-4 w-4 text-[#166534]" aria-hidden="true" />
            <span>{t('dateLabel')}</span>
            <select
              value={selectedDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="ml-1 rounded-lg border border-[#c8d8cb] bg-white px-3 py-2 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
            >
              {observations.map((obs) => (
                <option key={obs.date} value={obs.date}>
                  {formatLongDate(obs.date, obs.displayDate)} ({t('demoDataShort')})
                </option>
              ))}
            </select>
          </label>

          {compareMode && (
            <label className="flex items-center gap-2 text-xs font-medium text-[#41574b]">
              <span>{t('vsLabel')}</span>
              <select
                value={compareDate}
                onChange={(e) => onChangeCompareDate(e.target.value)}
                className="rounded-lg border border-[#c8d8cb] bg-white px-3 py-2 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              >
                {observations.map((obs) => (
                  <option key={obs.date} value={obs.date}>
                    {formatLongDate(obs.date, obs.displayDate)} ({t('demoDataShort')})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#f0f4f1] rounded-lg">
            {(
              [
                { id: 'overlay', label: t('layerOverlay') },
                { id: 'grid', label: t('layerGrid') },
                { id: 'aerial', label: t('layerField') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayerView(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  layerView === opt.id
                    ? 'bg-white text-[#0e281b] shadow-sm'
                    : 'text-[#4f6559] hover:text-[#0e281b]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleCompareMode(!compareMode)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              compareMode
                ? 'bg-[#0e281b] text-white border-[#0e281b]'
                : 'bg-white text-[#0e281b] border-[#c8d8cb] hover:bg-[#f1f6f2]'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{compareMode ? t('exitCompareBtn') : t('compareBtn')}</span>
          </button>
        </div>
      </div>

      {/* Main Map + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-[#dde5de] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0e281b]">
                {t('farmName')} — {formatLongDate(currentObs.date, currentObs.displayDate)}
              </h2>
              <p className="text-xs text-[#5d7367]">
                {compareMode
                  ? `${t('satHintCompare')} ${formatLongDate(baselineObs.date, baselineObs.displayDate)}`
                  : t('satHintClick')}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#4f6559] font-mono tabular-nums">
              <Layers className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
              <span>{t('satAvgLabel')} {summaryCounts.avg}</span>
              <span aria-hidden="true">·</span>
              <span>8×6 {t('cellsUnit')}</span>
            </div>
          </div>

          {/* Interactive Field Grid Map */}
          <div className="relative rounded-xl overflow-hidden border border-[#c8d8cb] bg-[#173524] aspect-[16/10]">
            {layerView !== 'grid' && !aerialError && (
              <img
                src={DEMO_FARM_ASSETS.aerialMap}
                alt={t('farmName')}
                referrerPolicy="no-referrer"
                onError={() => setAerialError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}

            {layerView !== 'aerial' && (
              <div
                className="relative z-10 grid grid-cols-8 grid-rows-6 w-full h-full p-2 sm:p-3 gap-1 sm:gap-1.5"
                role="grid"
                aria-label={t('pageSatelliteTitle')}
              >
                {currentObs.cells.map((cell) => {
                  const baseCell = baselineObs.cells.find((b) => b.id === cell.id);
                  const diff = baseCell ? Number((cell.ndvi - baseCell.ndvi).toFixed(2)) : 0;
                  const isSelected = cell.id === selectedCell.id;
                  const bgColor = compareMode ? deltaColor(diff) : getNdviColor(cell.ndvi);

                  return (
                    <button
                      key={cell.id}
                      type="button"
                      onClick={() => handleCellClick(cell)}
                      style={{
                        backgroundColor: bgColor,
                        opacity: layerView === 'overlay' ? 0.78 : 0.94,
                      }}
                      className={`group relative rounded-md flex flex-col items-center justify-center text-white transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isSelected ? 'ring-2 ring-white shadow-lg z-20' : 'ring-1 ring-black/15'
                      }`}
                      aria-label={`${t('cellLabel')} ${cell.id}, ${translatePlotName(cell.zoneId, cell.zoneLabel)}, ${cell.ndvi.toFixed(2)}`}
                    >
                      <span className="font-mono text-[10px] sm:text-xs font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] tabular-nums">
                        {compareMode ? `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}` : cell.ndvi.toFixed(2)}
                      </span>
                      <span className="hidden sm:block text-[9px] font-mono text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                        {cell.id}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {layerView === 'aerial' && (
              <div className="absolute bottom-3 left-3 bg-[#0a1f15]/80 text-white text-xs px-3 py-1.5 rounded-md">
                {t('satAerialOnlyNote')}
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-xs">
            {!compareMode ? (
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-medium text-[#0e281b]">{t('legendTitle')}</span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#15803d]" aria-hidden="true" />
                  {t('legendGreen')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#eab308]" aria-hidden="true" />
                  {t('legendYellow')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#dc2626]" aria-hidden="true" />
                  {t('legendRed')}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-medium text-[#0e281b]">
                  {t('compareLegendPrefix')} {formatShortDate(baselineObs.date, baselineObs.shortDate)}:
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#15803d]" aria-hidden="true" />
                  {t('compareGain')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#64748b]" aria-hidden="true" />
                  {t('compareStable')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#d97706]" aria-hidden="true" />
                  {t('compareMildDrop')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#33483c]">
                  <span className="h-3 w-3 rounded-sm bg-[#dc2626]" aria-hidden="true" />
                  {t('compareLargeDrop')}
                </span>
              </div>
            )}
            <span className="text-[#5d7367]">
              {summaryCounts.high} {t('satHighShort')} · {summaryCounts.mod} {t('satModShort')} · {summaryCounts.low} {t('satLowShort')}
            </span>
          </div>
        </div>

        {/* Selected Cell Inspector */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-[#5d7367] font-mono">
                  {t('cellLabel')} {selectedCell.id} · {t('demoDataShort')}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#0e281b] mt-0.5">
                  {translatePlotName(selectedCell.zoneId, selectedCell.zoneLabel)}
                </h3>
              </div>
              <span
                className="font-mono text-2xl font-semibold tabular-nums"
                style={{ color: getNdviColor(selectedCell.ndvi) }}
              >
                {selectedCell.ndvi.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs border-y border-[#eaf0eb] py-3">
              <div>
                <p className="text-[#5d7367]">{t('cellBandLabel')}</p>
                <p className="font-medium text-[#0e281b] mt-0.5">
                  {getLocalizedBand(selectedCell.ndvi)}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367]">{t('cellCropIrrigLabel')}</p>
                <p className="font-medium text-[#0e281b] mt-0.5">
                  {translateCropName(selectedZone.crop)} · {translateIrrigation(selectedZone.irrigationType)}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367]">
                  {t('vsLabel')} {formatShortDate(baselineObs.date, baselineObs.shortDate)}
                </p>
                <p className="font-mono font-medium tabular-nums mt-0.5 text-[#0e281b]">
                  {selectedDelta >= 0 ? '+' : ''}
                  {selectedDelta.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367]">{t('cellWeatherLabel')}</p>
                <p className="font-mono tabular-nums text-[#0e281b] mt-0.5">
                  {currentObs.rainfallMmRecent} mm · {currentObs.avgTempC}°C
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#41574b]">
              {translatePlotNote(selectedCell.zoneId, selectedCell.note)}
            </p>

            {/* Mini cell history chart */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#4f6559]">
                {t('cellLabel')} {selectedCell.id} — {t('cellTrendLabel')}
              </p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cellHistory} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6ede7" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#4f6559', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0.2, 0.9]}
                      tick={{ fill: '#4f6559', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#dde5de',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="ndvi"
                      name={t('chartAvgLabel')}
                      stroke="#14532d"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#14532d' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => onSelectZone(selectedCell.zoneId, 'combined')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0e281b] text-white text-xs font-medium hover:bg-[#1a4b32] transition-colors whitespace-nowrap"
              >
                <span>{t('openCombinedBtn')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectZone(selectedCell.zoneId, 'photo-analysis')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#c8d8cb] bg-white text-[#0e281b] text-xs font-medium hover:bg-[#f1f6f2] transition-colors whitespace-nowrap"
              >
                <span>{t('addPlotPhotoBtn')}</span>
              </button>
            </div>
            <AudioGuideButton
              id={`cell-read-${selectedCell.id}`}
              text={`${translatePlotName(selectedCell.zoneId, selectedCell.zoneLabel)}. ${getLocalizedBand(selectedCell.ndvi)}. ${selectedCell.ndvi.toFixed(2)}. ${translatePlotNote(selectedCell.zoneId, selectedCell.note)}`}
              speech={speech}
              label={t('listenResultsBtn')}
              size="sm"
            />
          </div>

          <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[#0e281b]">
              {t('futureSatTitle')}
            </h3>
            <p className="text-xs leading-relaxed text-[#4f6559]">
              {t('futureSatBody')}
            </p>
          </div>
        </div>
      </div>
        </>
      )}

      <PhotoObservationModal
        photo={activePhotoModal}
        zoneEvaluation={
          activePhotoModal
            ? evaluations.find((e) => e.zone.id === activePhotoModal.zoneId)
            : undefined
        }
        speech={speech}
        onClose={() => setActivePhotoModal(null)}
        onNavigateToAnalysis={(zoneId, page) => onSelectZone(zoneId, page)}
        onDeletePhoto={onDeletePhoto}
      />
    </div>
  );
}
