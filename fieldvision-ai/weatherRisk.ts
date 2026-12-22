import type { LocalWeatherData } from '../types/fieldvision';

export type WeatherRiskLevel = 'high' | 'moderate' | 'low';

export interface WeatherCropRisk {
  id: string;
  level: WeatherRiskLevel;
  titleKey: string;
  detailKey: string;
  metricValue: string;
}

/**
 * Maps WMO Open-Meteo weather code to a translation key for condition text.
 */
export function getWeatherCodeKey(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'wmoUnknown';
  if (code === 0) return 'wmoClear';
  if (code === 1 || code === 2) return 'wmoPartlyCloudy';
  if (code === 3) return 'wmoOvercast';
  if (code === 45 || code === 48) return 'wmoFog';
  if (code >= 51 && code <= 57) return 'wmoDrizzle';
  if (code >= 61 && code <= 67) return 'wmoRain';
  if (code >= 71 && code <= 77) return 'wmoSnow';
  if (code >= 80 && code <= 82) return 'wmoShowers';
  if (code >= 95) return 'wmoThunderstorm';
  return 'wmoPartlyCloudy';
}

export interface WeatherUnitLabels {
  humiditySuffix?: string;
  rain3dSuffix?: string;
  windSuffix?: string;
}

/**
 * Derives rule-based crop risk alerts strictly from real Open-Meteo weather metrics.
 */
export function computeWeatherCropRisks(
  weather: LocalWeatherData | null,
  units?: WeatherUnitLabels,
): WeatherCropRisk[] {
  if (!weather) return [];
  const risks: WeatherCropRisk[] = [];

  const rhUnit = units?.humiditySuffix ?? '% RH';
  const rain3dUnit = units?.rain3dSuffix ?? 'mm / 3d';
  const windUnit = units?.windSuffix ?? 'km/h';

  const humidity = weather.humidityPercent;
  const temp = weather.temperatureC;
  const rain3d = weather.forecast3DayRainMm;
  const wind = weather.windSpeedKmh;

  if (humidity !== null && temp !== null && humidity >= 80 && temp >= 20 && temp <= 32) {
    risks.push({
      id: 'fungal-humidity',
      level: 'high',
      titleKey: 'riskFungalTitle',
      detailKey: 'riskFungalDetail',
      metricValue: `${Math.round(humidity)}${rhUnit.startsWith('%') ? '' : ' '}${rhUnit}`,
    });
  } else if (humidity !== null && humidity >= 72) {
    risks.push({
      id: 'elevated-moisture',
      level: 'moderate',
      titleKey: 'riskMoistureTitle',
      detailKey: 'riskMoistureDetail',
      metricValue: `${Math.round(humidity)}${rhUnit.startsWith('%') ? '' : ' '}${rhUnit}`,
    });
  }

  if (rain3d !== null && rain3d >= 25) {
    risks.push({
      id: 'heavy-rain',
      level: 'high',
      titleKey: 'riskRainHighTitle',
      detailKey: 'riskRainHighDetail',
      metricValue: `${rain3d.toFixed(1)} ${rain3dUnit}`,
    });
  } else if (rain3d !== null && rain3d >= 10) {
    risks.push({
      id: 'rain-washoff',
      level: 'moderate',
      titleKey: 'riskRainModTitle',
      detailKey: 'riskRainModDetail',
      metricValue: `${rain3d.toFixed(1)} ${rain3dUnit}`,
    });
  }

  if (temp !== null && temp >= 36) {
    risks.push({
      id: 'heat-stress',
      level: 'high',
      titleKey: 'riskHeatTitle',
      detailKey: 'riskHeatDetail',
      metricValue: `${Math.round(temp)}°C`,
    });
  }

  if (wind !== null && wind >= 25) {
    risks.push({
      id: 'wind-spray',
      level: 'moderate',
      titleKey: 'riskWindTitle',
      detailKey: 'riskWindDetail',
      metricValue: `${Math.round(wind)} ${windUnit}`,
    });
  }

  if (risks.length === 0) {
    risks.push({
      id: 'favorable-window',
      level: 'low',
      titleKey: 'riskLowTitle',
      detailKey: 'riskLowDetail',
      metricValue:
        humidity !== null && temp !== null
          ? `${Math.round(temp)}°C · ${Math.round(humidity)}${rhUnit.startsWith('%') ? '' : ' '}${rhUnit}`
          : '—',
    });
  }

  return risks;
}
