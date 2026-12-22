import {
  DEMO_FARM,
  DEMO_SATELLITE_OBSERVATIONS,
} from '../data/demoData';
import type {
  FarmProfile,
  GeeConfigStatus,
  GeeNdviResponse,
  LocalWeatherData,
  SatelliteObservation,
  SatelliteServiceStatus,
  Sentinel2Scene,
} from '../types/fieldvision';

export interface Sentinel2SearchResponse {
  status: SatelliteServiceStatus;
  scenes: Sentinel2Scene[];
  queriedBbox: [number, number, number, number];
  isLiveMetadata: boolean;
  isLiveNdvi: boolean;
  errorCode?: string;
}

export interface ReverseGeocodeResult {
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  country?: string;
  displayName?: string;
}

export interface SatelliteDataProvider {
  readonly mode: 'demo' | 'earth-engine-sentinel2';
  readonly providerLabel: string;
  getFarmProfile(): Promise<FarmProfile>;
  listObservations(farmId: string): Promise<SatelliteObservation[]>;
}

export const demoSatelliteProvider: SatelliteDataProvider = {
  mode: 'demo',
  providerLabel: 'Demo Dataset (Illustrative Local Grid)',
  async getFarmProfile() {
    return DEMO_FARM;
  },
  async listObservations() {
    return DEMO_SATELLITE_OBSERVATIONS;
  },
};

export function getActiveSatelliteProvider(): SatelliteDataProvider {
  return demoSatelliteProvider;
}

export async function fetchSatelliteStatus(): Promise<SatelliteServiceStatus> {
  const res = await fetch('/api/satellite/config');
  if (!res.ok) {
    throw new Error('satellite_config_failed');
  }
  return (await res.json()) as SatelliteServiceStatus;
}

export async function searchSentinel2Scenes(
  latitude: number,
  longitude: number,
  limit = 6,
): Promise<Sentinel2SearchResponse> {
  const res = await fetch('/api/satellite/sentinel2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ latitude, longitude, limit }),
  });
  const data = (await res.json().catch(() => null)) as Sentinel2SearchResponse | null;
  if (!res.ok || !data) {
    throw new Error('sentinel2_query_failed');
  }
  return data;
}

export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number,
  languageCode: string,
): Promise<ReverseGeocodeResult> {
  const params = new URLSearchParams({
    lat: String(latitude),
    lng: String(longitude),
    lang: languageCode,
  });
  const res = await fetch(`/api/reverse-geocode?${params.toString()}`);
  if (!res.ok) {
    return {};
  }
  return (await res.json()) as ReverseGeocodeResult;
}

export async function fetchLocalWeather(
  latitude: number,
  longitude: number,
): Promise<LocalWeatherData | null> {
  const params = new URLSearchParams({
    lat: String(latitude),
    lng: String(longitude),
  });
  const res = await fetch(`/api/weather?${params.toString()}`);
  if (!res.ok) {
    return null;
  }
  return (await res.json()) as LocalWeatherData;
}

export async function fetchGeeStatus(): Promise<GeeConfigStatus> {
  const res = await fetch('/api/satellite/gee-status');
  if (!res.ok) {
    throw new Error('gee_status_failed');
  }
  return (await res.json()) as GeeConfigStatus;
}

export async function fetchGeeSentinel2Ndvi(
  latitude: number,
  longitude: number,
  options?: { daysBack?: number; maxCloudPercent?: number },
): Promise<GeeNdviResponse> {
  const res = await fetch('/api/satellite/gee-ndvi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      latitude,
      longitude,
      daysBack: options?.daysBack ?? 90,
      maxCloudPercent: options?.maxCloudPercent ?? 35,
    }),
  });
  const payload = (await res.json().catch(() => null)) as GeeNdviResponse | null;
  if (!payload) {
    return {
      ok: false,
      errorCode: 'GEE_API_ERROR',
      message: 'Unexpected response from satellite server endpoint.',
    };
  }
  return payload;
}
