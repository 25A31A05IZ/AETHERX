import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  AnalyzedPhotoRecord,
  FieldLocation,
  LiveGpsCoords,
  SatelliteObservation,
} from '../types/fieldvision';
import { getNdviColor } from '../data/demoData';

interface SatelliteFieldMapProps {
  fieldLocation: FieldLocation | null;
  livePosition?: LiveGpsCoords | null;
  photos: AnalyzedPhotoRecord[];
  currentObservation: SatelliteObservation;
  showDemoNdviOverlay?: boolean;
  showPhotoMarkers?: boolean;
  liveNdviTileUrl?: string | null;
  liveRgbTileUrl?: string | null;
  liveTileMode?: 'none' | 'ndvi' | 'rgb';
  liveAoiBounds?: { south: number; west: number; north: number; east: number } | null;
  interactiveMove?: boolean;
  heightClass?: string;
  onMapClickLocation?: (lat: number, lng: number) => void;
  onSelectPhotoMarker?: (photo: AnalyzedPhotoRecord) => void;
  selectedPhotoId?: string | null;
}

const GEE_TILE_URL_PREFIX = 'https://earthengine.googleapis.com/v1/projects/';

function isValidGeeTileUrl(url?: string | null): url is string {
  return Boolean(url && url.startsWith(GEE_TILE_URL_PREFIX) && url.includes('/tiles/{z}/{x}/{y}'));
}

const NEUTRAL_OVERVIEW_CENTER: [number, number] = [20.5937, 78.9629];
const NEUTRAL_OVERVIEW_ZOOM = 5;
const FIELD_FOCUS_ZOOM = 16;

function isSafeImageDataUrl(url: string): boolean {
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(url);
}

function resolvePhotoCoords(
  photo: AnalyzedPhotoRecord,
  fallbackCenter: [number, number] | null,
  index: number,
): [number, number] | null {
  if (
    photo.location &&
    Number.isFinite(photo.location.latitude) &&
    Number.isFinite(photo.location.longitude)
  ) {
    return [photo.location.latitude, photo.location.longitude];
  }
  if (!fallbackCenter) return null;
  const offsets: [number, number][] = [
    [0.0007, -0.0009],
    [-0.0007, 0.0009],
    [0.0008, 0.0008],
    [-0.0008, -0.0008],
    [0.0012, 0],
    [-0.0012, 0],
  ];
  const [dLat, dLng] = offsets[index % offsets.length];
  return [fallbackCenter[0] + dLat, fallbackCenter[1] + dLng];
}

function buildStatusBorderColor(condition: string): string {
  if (condition === 'healthy') return '#16a34a';
  if (condition === 'needs_inspection') return '#dc2626';
  return '#d97706';
}

export function SatelliteFieldMap({
  fieldLocation,
  livePosition = null,
  photos,
  currentObservation,
  showDemoNdviOverlay = true,
  showPhotoMarkers = true,
  liveNdviTileUrl = null,
  liveRgbTileUrl = null,
  liveTileMode = 'none',
  liveAoiBounds = null,
  interactiveMove = false,
  heightClass = 'h-[420px] sm:h-[480px]',
  onMapClickLocation,
  onSelectPhotoMarker,
  selectedPhotoId,
}: SatelliteFieldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const geeTileLayerRef = useRef<L.TileLayer | null>(null);
  const lastFocusedKeyRef = useRef<string | null>(null);

  // Initialize Leaflet map once at saved field location, live GPS, or neutral overview (no hardcoded city!)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = livePosition
      ? [livePosition.latitude, livePosition.longitude]
      : fieldLocation
        ? [fieldLocation.latitude, fieldLocation.longitude]
        : NEUTRAL_OVERVIEW_CENTER;
    const initialZoom = livePosition || fieldLocation ? FIELD_FOCUS_ZOOM : NEUTRAL_OVERVIEW_ZOOM;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    // High-resolution aerial/satellite imagery layer (Esri World Imagery)
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Imagery © Esri',
      },
    ).addTo(map);

    // Subtle reference labels layer on top (roads/town names)
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        opacity: 0.72,
      },
    ).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (livePosition) {
      lastFocusedKeyRef.current = `live:${livePosition.latitude.toFixed(5)},${livePosition.longitude.toFixed(5)}`;
    } else if (fieldLocation) {
      lastFocusedKeyRef.current = `field:${fieldLocation.latitude.toFixed(5)},${fieldLocation.longitude.toFixed(5)}`;
    }

    return () => {
      if (geeTileLayerRef.current) {
        geeTileLayerRef.current.remove();
        geeTileLayerRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // Intentionally initialize once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wire click-to-mark field location handler cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (ev: L.LeafletMouseEvent) => {
      if (interactiveMove && onMapClickLocation) {
        onMapClickLocation(
          Number(ev.latlng.lat.toFixed(6)),
          Number(ev.latlng.lng.toFixed(6)),
        );
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [interactiveMove, onMapClickLocation]);

  // Smoothly recenter map when actual live GPS or saved field coordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (livePosition) {
      const key = `live:${livePosition.latitude.toFixed(5)},${livePosition.longitude.toFixed(5)}`;
      if (lastFocusedKeyRef.current !== key) {
        lastFocusedKeyRef.current = key;
        const nextZoom = Math.max(map.getZoom(), FIELD_FOCUS_ZOOM);
        map.setView([livePosition.latitude, livePosition.longitude], nextZoom, {
          animate: true,
        });
      }
      return;
    }

    if (fieldLocation) {
      const key = `field:${fieldLocation.latitude.toFixed(5)},${fieldLocation.longitude.toFixed(5)}`;
      if (lastFocusedKeyRef.current !== key) {
        lastFocusedKeyRef.current = key;
        const nextZoom = map.getZoom() < 12 ? FIELD_FOCUS_ZOOM : map.getZoom();
        map.setView([fieldLocation.latitude, fieldLocation.longitude], nextZoom, {
          animate: true,
        });
      }
      return;
    }

    if (lastFocusedKeyRef.current !== 'overview') {
      lastFocusedKeyRef.current = 'overview';
      map.setView(NEUTRAL_OVERVIEW_CENTER, NEUTRAL_OVERVIEW_ZOOM, { animate: true });
    }
  }, [fieldLocation, livePosition]);

  // Sync live Google Earth Engine Sentinel-2 tile layer (NDVI or True-Color RGB)
  const activeGeeTileUrl =
    liveTileMode === 'ndvi' && isValidGeeTileUrl(liveNdviTileUrl)
      ? liveNdviTileUrl
      : liveTileMode === 'rgb' && isValidGeeTileUrl(liveRgbTileUrl)
        ? liveRgbTileUrl
        : null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geeTileLayerRef.current) {
      map.removeLayer(geeTileLayerRef.current);
      geeTileLayerRef.current = null;
    }

    if (activeGeeTileUrl) {
      const tileLayer = L.tileLayer(activeGeeTileUrl, {
        maxZoom: 19,
        opacity: liveTileMode === 'ndvi' ? 0.85 : 1.0,
        attribution: 'Sentinel-2 © Copernicus / Google Earth Engine',
      });
      tileLayer.addTo(map);
      geeTileLayerRef.current = tileLayer;
    }
  }, [activeGeeTileUrl, liveTileMode]);

  // Redraw field boundary, optional demo NDVI overlay, saved field marker, live GPS dot, and photo markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const fallbackCenter: [number, number] | null = fieldLocation
      ? [fieldLocation.latitude, fieldLocation.longitude]
      : livePosition
        ? [livePosition.latitude, livePosition.longitude]
        : null;

    // 1. Live Earth Engine AOI outline when available, otherwise illustrative field box + optional DEMO NDVI grid
    if (liveAoiBounds && activeGeeTileUrl) {
      L.rectangle(
        [
          [liveAoiBounds.south, liveAoiBounds.west],
          [liveAoiBounds.north, liveAoiBounds.east],
        ],
        {
          color: '#ffffff',
          weight: 2.5,
          dashArray: '6 4',
          fill: false,
          interactive: false,
        },
      ).addTo(group);
    }

    if (fieldLocation) {
      const centerLat = fieldLocation.latitude;
      const centerLng = fieldLocation.longitude;
      const halfH = 0.0016;
      const halfW = 0.0022;
      const south = centerLat - halfH;
      const north = centerLat + halfH;
      const west = centerLng - halfW;
      const east = centerLng + halfW;

      // Never draw the illustrative demo grid on top of real Sentinel-2 GEE raster pixels
      if (showDemoNdviOverlay && !activeGeeTileUrl) {
        const rows = 6;
        const cols = 8;
        const latStep = (north - south) / rows;
        const lngStep = (east - west) / cols;

        for (const cell of currentObservation.cells) {
          const cellNorth = north - cell.row * latStep;
          const cellSouth = cellNorth - latStep;
          const cellWest = west + cell.col * lngStep;
          const cellEast = cellWest + lngStep;
          L.rectangle(
            [
              [cellSouth, cellWest],
              [cellNorth, cellEast],
            ],
            {
              color: '#ffffff',
              weight: 0.7,
              fillColor: getNdviColor(cell.ndvi),
              fillOpacity: 0.42,
              interactive: false,
            },
          ).addTo(group);
        }
      }

      if (!activeGeeTileUrl) {
        // Field bounding outline
        L.rectangle(
          [
            [south, west],
            [north, east],
          ],
          {
            color: '#86efac',
            weight: 2.5,
            dashArray: '6 5',
            fill: false,
            interactive: false,
          },
        ).addTo(group);
      }

      // Saved field accuracy ring if saved from GPS
      if (
        fieldLocation.source === 'gps' &&
        fieldLocation.accuracyMeters &&
        fieldLocation.accuracyMeters > 0 &&
        fieldLocation.accuracyMeters <= 2500
      ) {
        L.circle([centerLat, centerLng], {
          radius: fieldLocation.accuracyMeters,
          color: '#16a34a',
          weight: 1.5,
          fillColor: '#22c55e',
          fillOpacity: 0.1,
          interactive: false,
        }).addTo(group);
      }

      // Saved Field Location Marker (green pin — pure DOM construction)
      const fieldMarkerEl = document.createElement('div');
      fieldMarkerEl.style.width = '24px';
      fieldMarkerEl.style.height = '24px';
      fieldMarkerEl.style.borderRadius = '9999px';
      fieldMarkerEl.style.background = '#14532d';
      fieldMarkerEl.style.border = '3px solid #ffffff';
      fieldMarkerEl.style.boxShadow = '0 2px 8px rgba(0,0,0,0.45)';
      fieldMarkerEl.setAttribute('aria-label', 'Saved Field Location');

      const fieldIcon = L.divIcon({
        className: '',
        html: fieldMarkerEl,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([centerLat, centerLng], {
        icon: fieldIcon,
        interactive: false,
        zIndexOffset: 300,
      }).addTo(group);
    }

    // 2. Live Device GPS Position Marker (distinct pulsing blue dot + accuracy circle)
    if (livePosition) {
      if (
        livePosition.accuracyMeters &&
        livePosition.accuracyMeters > 0 &&
        livePosition.accuracyMeters <= 5000
      ) {
        L.circle([livePosition.latitude, livePosition.longitude], {
          radius: livePosition.accuracyMeters,
          color: '#2563eb',
          weight: 1.5,
          fillColor: '#3b82f6',
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(group);
      }

      const liveWrap = document.createElement('div');
      liveWrap.style.position = 'relative';
      liveWrap.style.width = '22px';
      liveWrap.style.height = '22px';
      liveWrap.style.display = 'flex';
      liveWrap.style.alignItems = 'center';
      liveWrap.style.justifyContent = 'center';

      const pulse = document.createElement('span');
      pulse.className = 'animate-ping';
      pulse.style.position = 'absolute';
      pulse.style.inset = '0';
      pulse.style.borderRadius = '9999px';
      pulse.style.background = '#60a5fa';
      pulse.style.opacity = '0.7';

      const dot = document.createElement('span');
      dot.style.position = 'relative';
      dot.style.width = '16px';
      dot.style.height = '16px';
      dot.style.borderRadius = '9999px';
      dot.style.background = '#2563eb';
      dot.style.border = '3px solid #ffffff';
      dot.style.boxShadow = '0 2px 8px rgba(0,0,0,0.45)';

      liveWrap.appendChild(pulse);
      liveWrap.appendChild(dot);

      const liveIcon = L.divIcon({
        className: '',
        html: liveWrap,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker([livePosition.latitude, livePosition.longitude], {
        icon: liveIcon,
        interactive: false,
        zIndexOffset: 600,
      }).addTo(group);
    }

    // 3. Farmer-Uploaded Crop Photo Observation Markers (clearly distinct from satellite!)
    if (showPhotoMarkers) {
      photos.forEach((photo, idx) => {
        if (!isSafeImageDataUrl(photo.previewDataUrl)) return;
        const coords = resolvePhotoCoords(photo, fallbackCenter, idx);
        if (!coords) return;
        const isSelected = photo.id === selectedPhotoId;
        const borderColor = buildStatusBorderColor(photo.analysis.visualCondition);

        // Safe DOM construction so no user filename/text ever enters innerHTML
        const wrap = document.createElement('button');
        wrap.type = 'button';
        wrap.style.width = isSelected ? '54px' : '46px';
        wrap.style.height = isSelected ? '54px' : '46px';
        wrap.style.padding = '0';
        wrap.style.borderRadius = '12px';
        wrap.style.overflow = 'hidden';
        wrap.style.border = `3px solid ${borderColor}`;
        wrap.style.boxShadow = isSelected
          ? '0 0 0 3px #ffffff, 0 6px 16px rgba(0,0,0,0.5)'
          : '0 3px 10px rgba(0,0,0,0.45)';
        wrap.style.background = '#0e281b';
        wrap.style.cursor = 'pointer';
        wrap.style.display = 'flex';
        wrap.style.alignItems = 'center';
        wrap.style.justifyContent = 'center';

        const img = document.createElement('img');
        img.src = photo.previewDataUrl;
        img.alt = '';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'cover';
        img.referrerPolicy = 'no-referrer';
        wrap.appendChild(img);

        const markerIcon = L.divIcon({
          className: '',
          html: wrap,
          iconSize: isSelected ? [54, 54] : [46, 46],
          iconAnchor: isSelected ? [27, 27] : [23, 23],
        });

        const marker = L.marker(coords, {
          icon: markerIcon,
          zIndexOffset: isSelected ? 500 : 200,
        });

        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          onSelectPhotoMarker?.(photo);
        });
        marker.addTo(group);
      });
    }
  }, [
    fieldLocation,
    livePosition,
    photos,
    currentObservation,
    showDemoNdviOverlay,
    showPhotoMarkers,
    activeGeeTileUrl,
    liveAoiBounds,
    selectedPhotoId,
    onSelectPhotoMarker,
  ]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden border border-[#c8d8cb] bg-[#173524] z-0`}
      style={{ cursor: interactiveMove ? 'crosshair' : 'grab' }}
    />
  );
}
