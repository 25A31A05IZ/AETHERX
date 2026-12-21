import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveGpsCoords } from '../types/fieldvision';

export type GpsErrorCode =
  | 'permission_denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

interface UseLiveGpsResult {
  isSupported: boolean;
  locating: boolean;
  isWatching: boolean;
  liveCoords: LiveGpsCoords | null;
  errorCode: GpsErrorCode | null;
  clearError: () => void;
  requestCurrentPosition: () => Promise<LiveGpsCoords | null>;
  startWatching: (onUpdate?: (coords: LiveGpsCoords) => void) => boolean;
  stopWatching: () => void;
}

function mapGeoError(err: GeolocationPositionError): GpsErrorCode {
  if (err.code === err.PERMISSION_DENIED) return 'permission_denied';
  if (err.code === err.TIMEOUT) return 'timeout';
  return 'unavailable';
}

function formatPosition(pos: GeolocationPosition): LiveGpsCoords {
  return {
    latitude: Number(pos.coords.latitude.toFixed(6)),
    longitude: Number(pos.coords.longitude.toFixed(6)),
    accuracyMeters:
      typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : undefined,
    heading:
      typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
        ? pos.coords.heading
        : null,
    speed:
      typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
        ? pos.coords.speed
        : null,
    timestamp: new Date(pos.timestamp || Date.now()).toISOString(),
  };
}

/**
 * Manages real device GPS access (single-shot and continuous watchPosition).
 * Never caches stale coordinates on explicit requests and always clears the watch
 * when stopped or when the component unmounts.
 */
export function useLiveGps(): UseLiveGpsResult {
  const isSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

  const watchIdRef = useRef<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [isWatching, setIsWatching] = useState(false);
  const [liveCoords, setLiveCoords] = useState<LiveGpsCoords | null>(null);
  const [errorCode, setErrorCode] = useState<GpsErrorCode | null>(null);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsWatching(false);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const clearError = useCallback(() => setErrorCode(null), []);

  const requestCurrentPosition = useCallback((): Promise<LiveGpsCoords | null> => {
    setErrorCode(null);
    if (!isSupported) {
      setErrorCode('unsupported');
      return Promise.resolve(null);
    }

    setLocating(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = formatPosition(pos);
          setLiveCoords(coords);
          setLocating(false);
          setErrorCode(null);
          resolve(coords);
        },
        (err) => {
          setLocating(false);
          setErrorCode(mapGeoError(err));
          resolve(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        },
      );
    });
  }, [isSupported]);

  const startWatching = useCallback(
    (onUpdate?: (coords: LiveGpsCoords) => void): boolean => {
      setErrorCode(null);
      if (!isSupported) {
        setErrorCode('unsupported');
        return false;
      }

      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      try {
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            const coords = formatPosition(pos);
            setLiveCoords(coords);
            setErrorCode(null);
            onUpdate?.(coords);
          },
          (err) => {
            const mapped = mapGeoError(err);
            setErrorCode(mapped);
            if (mapped === 'permission_denied') {
              if (watchIdRef.current !== null) {
                navigator.geolocation.clearWatch(watchIdRef.current);
                watchIdRef.current = null;
              }
              setIsWatching(false);
            }
          },
          {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 5000,
          },
        );
        watchIdRef.current = id;
        setIsWatching(true);
        return true;
      } catch {
        setErrorCode('unavailable');
        setIsWatching(false);
        return false;
      }
    },
    [isSupported],
  );

  return {
    isSupported,
    locating,
    isWatching,
    liveCoords,
    errorCode,
    clearError,
    requestCurrentPosition,
    startWatching,
    stopWatching,
  };
}
