import crypto from 'node:crypto';

export type GeeErrorCode =
  | 'GEE_NOT_CONFIGURED'
  | 'GEE_INVALID_PROJECT_ID'
  | 'GEE_INVALID_SERVICE_ACCOUNT'
  | 'GEE_INVALID_PRIVATE_KEY'
  | 'GEE_AUTH_FAILED'
  | 'GEE_NO_IMAGES'
  | 'GEE_CLOUDY_IMAGES'
  | 'GEE_API_ERROR'
  | 'GEE_TIMEOUT'
  | 'INVALID_COORDS';

export interface GeeConfigStatus {
  configured: boolean;
  hasProjectId: boolean;
  hasServiceAccountEmail: boolean;
  hasPrivateKey: boolean;
  missingVariables: string[];
  validationErrorCode?: GeeErrorCode;
}

export interface GeeNdviData {
  source: 'google-earth-engine';
  dataset: 'COPERNICUS/S2_SR_HARMONIZED';
  sceneId: string;
  platform: string;
  acquisitionDate: string;
  cloudCoverPercent: number | null;
  isCloudy: boolean;
  avgNdvi: number | null;
  minNdvi: number | null;
  maxNdvi: number | null;
  validPixelEstimate: number | null;
  aoiBounds: {
    south: number;
    west: number;
    north: number;
    east: number;
  };
  ndviLayer: {
    formula: string;
    bands: ['B8', 'B4'];
    min: number;
    max: number;
    palette: string[];
    tileUrlTemplate: string | null;
  };
  rgbLayer: {
    bands: ['B4', 'B3', 'B2'];
    tileUrlTemplate: string | null;
  };
  fetchedAt: string;
}

export interface GeeNdviQueryResult {
  ok: boolean;
  data?: GeeNdviData;
  errorCode?: GeeErrorCode;
  message?: string;
  missingVariables?: string[];
  minCloudCoverFound?: number | null;
  totalScenesInWindow?: number;
  searchedDays?: number;
  maxCloudPercent?: number;
}

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
}

interface ResultCacheEntry {
  expiresAtMs: number;
  result: GeeNdviQueryResult;
}

const GEE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GEE_SCOPE = 'https://www.googleapis.com/auth/earthengine.readonly';
const GEE_API_ORIGIN = 'https://earthengine.googleapis.com/v1';
const NDVI_PALETTE = ['#dc2626', '#f97316', '#eab308', '#84cc16', '#16a34a', '#14532d'];
const RESULT_CACHE_TTL_MS = 5 * 60 * 1000;

let tokenCache: TokenCache | null = null;
const ndviResultCache = new Map<string, ResultCacheEntry>();

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizePrivateKey(raw: string): string {
  return stripWrappingQuotes(raw).replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Inspects server-side GEE env secrets without ever returning or logging secret values.
 */
export function getGeeConfigStatus(): GeeConfigStatus {
  const projectId = stripWrappingQuotes(process.env.GEE_PROJECT_ID || '');
  const serviceAccountEmail = stripWrappingQuotes(process.env.GEE_SERVICE_ACCOUNT_EMAIL || '');
  const privateKey = normalizePrivateKey(process.env.GEE_PRIVATE_KEY || '');

  const missingVariables: string[] = [];
  if (!projectId) missingVariables.push('GEE_PROJECT_ID');
  if (!serviceAccountEmail) missingVariables.push('GEE_SERVICE_ACCOUNT_EMAIL');
  if (!privateKey) missingVariables.push('GEE_PRIVATE_KEY');

  if (missingVariables.length > 0) {
    return {
      configured: false,
      hasProjectId: Boolean(projectId),
      hasServiceAccountEmail: Boolean(serviceAccountEmail),
      hasPrivateKey: Boolean(privateKey),
      missingVariables,
      validationErrorCode: 'GEE_NOT_CONFIGURED',
    };
  }

  if (!/^[a-z][a-z0-9-]{4,62}$/i.test(projectId)) {
    return {
      configured: false,
      hasProjectId: true,
      hasServiceAccountEmail: true,
      hasPrivateKey: true,
      missingVariables: [],
      validationErrorCode: 'GEE_INVALID_PROJECT_ID',
    };
  }

  if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/i.test(serviceAccountEmail)) {
    return {
      configured: false,
      hasProjectId: true,
      hasServiceAccountEmail: true,
      hasPrivateKey: true,
      missingVariables: [],
      validationErrorCode: 'GEE_INVALID_SERVICE_ACCOUNT',
    };
  }

  const looksLikePem =
    (privateKey.startsWith('-----BEGIN PRIVATE KEY-----') &&
      privateKey.endsWith('-----END PRIVATE KEY-----')) ||
    (privateKey.startsWith('-----BEGIN RSA PRIVATE KEY-----') &&
      privateKey.endsWith('-----END RSA PRIVATE KEY-----'));

  if (!looksLikePem) {
    return {
      configured: false,
      hasProjectId: true,
      hasServiceAccountEmail: true,
      hasPrivateKey: true,
      missingVariables: [],
      validationErrorCode: 'GEE_INVALID_PRIVATE_KEY',
    };
  }

  return {
    configured: true,
    hasProjectId: true,
    hasServiceAccountEmail: true,
    hasPrivateKey: true,
    missingVariables: [],
  };
}

class GeeRequestError extends Error {
  code: GeeErrorCode;
  status: number;
  constructor(code: GeeErrorCode, message: string, status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GeeRequestError('GEE_TIMEOUT', 'Google Earth Engine request timed out.', 504);
    }
    throw new GeeRequestError(
      'GEE_API_ERROR',
      'Unable to reach Google Earth Engine servers.',
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function getGeeAccessToken(): Promise<{ accessToken: string; projectId: string }> {
  const status = getGeeConfigStatus();
  if (!status.configured) {
    throw new GeeRequestError(
      status.validationErrorCode || 'GEE_NOT_CONFIGURED',
      status.validationErrorCode === 'GEE_NOT_CONFIGURED'
        ? 'Google Earth Engine server secrets are not configured.'
        : 'Google Earth Engine server configuration format is invalid.',
      503,
    );
  }

  const projectId = stripWrappingQuotes(process.env.GEE_PROJECT_ID || '');
  const serviceAccountEmail = stripWrappingQuotes(process.env.GEE_SERVICE_ACCOUNT_EMAIL || '');
  const privateKey = normalizePrivateKey(process.env.GEE_PRIVATE_KEY || '');

  const nowMs = Date.now();
  if (tokenCache && tokenCache.expiresAtMs - 60_000 > nowMs) {
    return { accessToken: tokenCache.accessToken, projectId };
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64UrlEncode(
    JSON.stringify({
      iss: serviceAccountEmail,
      scope: GEE_SCOPE,
      aud: GEE_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );

  let signature: string;
  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${claims}`);
    signer.end();
    signature = base64UrlEncode(signer.sign(privateKey));
  } catch {
    throw new GeeRequestError(
      'GEE_INVALID_PRIVATE_KEY',
      'Could not sign authentication request with GEE_PRIVATE_KEY.',
      503,
    );
  }

  const assertion = `${header}.${claims}.${signature}`;
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const tokenRes = await fetchWithTimeout(
    GEE_TOKEN_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
    10_000,
  );

  const tokenJson = (await tokenRes.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  } | null;

  if (!tokenRes.ok || !tokenJson?.access_token) {
    const errTag = tokenJson?.error || `HTTP_${tokenRes.status}`;
    console.warn('[FieldVision GEE Auth] Token exchange failed:', errTag);
    throw new GeeRequestError(
      'GEE_AUTH_FAILED',
      'Google Earth Engine service account authentication failed. Verify project access, Earth Engine API enablement, and credentials.',
      401,
    );
  }

  const expiresInSec =
    typeof tokenJson.expires_in === 'number' && Number.isFinite(tokenJson.expires_in)
      ? tokenJson.expires_in
      : 3600;

  tokenCache = {
    accessToken: tokenJson.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
  };

  return { accessToken: tokenCache.accessToken, projectId };
}

type EeValue = Record<string, unknown>;

function fn(functionName: string, args: Record<string, EeValue>): EeValue {
  return {
    functionInvocationValue: {
      functionName,
      arguments: args,
    },
  };
}

function cval(value: unknown): EeValue {
  return { constantValue: value };
}

/**
 * Converts a nested EE expression tree into the official REST API v1 Expression graph:
 *   { result: "<rootId>", values: { "0": ValueNode, "1": ValueNode, ... } }
 */
function serializeExpression(root: EeValue): {
  result: string;
  values: Record<string, EeValue>;
} {
  const values: Record<string, EeValue> = {};
  let nextId = 0;

  const visit = (node: EeValue): string => {
    const id = String(nextId++);
    if (
      node.functionInvocationValue &&
      typeof node.functionInvocationValue === 'object' &&
      !Array.isArray(node.functionInvocationValue)
    ) {
      const fiv = node.functionInvocationValue as {
        functionName: string;
        arguments?: Record<string, EeValue>;
      };
      const mappedArgs: Record<string, { valueReference: string }> = {};
      const argEntries = Object.entries(fiv.arguments || {});
      for (const [argKey, argVal] of argEntries) {
        mappedArgs[argKey] = { valueReference: visit(argVal) };
      }
      values[id] = {
        functionInvocationValue: {
          functionName: fiv.functionName,
          arguments: mappedArgs,
        },
      };
    } else {
      values[id] = node;
    }
    return id;
  };

  const result = visit(root);
  return { result, values };
}

async function computeEeValue(
  projectId: string,
  accessToken: string,
  expression: EeValue,
): Promise<unknown> {
  const url = `${GEE_API_ORIGIN}/projects/${encodeURIComponent(projectId)}/value:compute`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expression: serializeExpression(expression) }),
    },
    18_000,
  );

  const payload = (await res.json().catch(() => null)) as {
    result?: unknown;
    error?: { code?: number; status?: string; message?: string };
  } | null;

  if (!res.ok) {
    const statusCode = res.status;
    const rawMsg =
      typeof payload?.error?.message === 'string'
        ? payload.error.message
            .replace(/[\w.-]+@[\w.-]+/g, '[redacted]')
            .replace(new RegExp(projectId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[project]')
            .slice(0, 260)
        : '';
    console.warn(
      '[FieldVision GEE Compute] Failed:',
      statusCode,
      payload?.error?.status || '',
      rawMsg,
    );
    if (statusCode === 401 || statusCode === 403) {
      throw new GeeRequestError(
        'GEE_AUTH_FAILED',
        `Google Earth Engine access denied (${payload?.error?.status || statusCode}): ${rawMsg || 'verify permissions'}`,
        statusCode,
      );
    }
    throw new GeeRequestError(
      'GEE_API_ERROR',
      rawMsg
        ? `Google Earth Engine API error (${statusCode}): ${rawMsg}`
        : 'Google Earth Engine could not compute Sentinel-2 data right now.',
      502,
    );
  }

  return payload?.result;
}

async function createEeMapTileUrl(
  projectId: string,
  accessToken: string,
  expression: EeValue,
): Promise<string | null> {
  try {
    const url = `${GEE_API_ORIGIN}/projects/${encodeURIComponent(projectId)}/maps`;
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          expression: serializeExpression(expression),
          fileFormat: 'PNG',
        }),
      },
      12_000,
    );

    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const msg =
        typeof errBody?.error?.message === 'string'
          ? errBody.error.message.replace(/[\w.-]+@[\w.-]+/g, '[redacted]').slice(0, 200)
          : '';
      console.warn('[FieldVision GEE Maps] Tile creation returned HTTP', res.status, msg);
      return null;
    }

    const payload = (await res.json().catch(() => null)) as { name?: string } | null;
    if (
      typeof payload?.name === 'string' &&
      /^projects\/[a-zA-Z0-9._-]+\/maps\/[a-zA-Z0-9._-]+$/.test(payload.name)
    ) {
      return `${GEE_API_ORIGIN}/${payload.name}/tiles/{z}/{x}/{y}`;
    }
    return null;
  } catch (err) {
    console.warn(
      '[FieldVision GEE Maps] Tile layer unavailable:',
      err instanceof Error ? err.message : 'unknown',
    );
    return null;
  }
}

function roundNum(val: unknown, digits = 3): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Number(val.toFixed(digits));
}

function buildAoiRectangle(lat: number, lng: number) {
  // ~350 m x 350 m square field AOI centered on farmer's GPS coordinates
  const halfLat = 0.0016;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const halfLng = 0.0016 / cosLat;

  const south = Number(Math.max(-90, lat - halfLat).toFixed(6));
  const north = Number(Math.min(90, lat + halfLat).toFixed(6));
  const west = Number(Math.max(-180, lng - halfLng).toFixed(6));
  const east = Number(Math.min(180, lng + halfLng).toFixed(6));

  const geometryExpr = fn('GeometryConstructors.Polygon', {
    coordinates: cval([
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ]),
    geodesic: cval(false),
    evenOdd: cval(true),
  });

  return {
    bounds: { south, west, north, east },
    geometryExpr,
  };
}

function buildSentinel2CollectionExpr(
  geometryExpr: EeValue,
  startIso: string,
  endIso: string,
  maxCloudPercent?: number,
): EeValue {
  let col = fn('ImageCollection.load', {
    id: cval('COPERNICUS/S2_SR_HARMONIZED'),
  });
  col = fn('Collection.filter', {
    collection: col,
    filter: fn('Filter.intersects', {
      leftField: cval('.geo'),
      rightValue: geometryExpr,
    }),
  });
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  col = fn('Collection.filter', {
    collection: col,
    filter: fn('Filter.greaterThanOrEquals', {
      leftField: cval('system:time_start'),
      rightValue: cval(startMs),
    }),
  });
  col = fn('Collection.filter', {
    collection: col,
    filter: fn('Filter.lessThan', {
      leftField: cval('system:time_start'),
      rightValue: cval(endMs),
    }),
  });
  if (typeof maxCloudPercent === 'number') {
    col = fn('Collection.filter', {
      collection: col,
      filter: fn('Filter.lessThan', {
        leftField: cval('CLOUDY_PIXEL_PERCENTAGE'),
        rightValue: cval(maxCloudPercent),
      }),
    });
  }
  return col;
}

/**
 * Fetches real Sentinel-2 L2A imagery via Google Earth Engine and calculates NDVI from B8 & B4.
 * Never fabricates satellite values when credentials are missing, invalid, or scenes are cloudy.
 */
export async function fetchGeeSentinel2Ndvi(
  latitude: number,
  longitude: number,
  options?: { daysBack?: number; maxCloudPercent?: number },
): Promise<GeeNdviQueryResult> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_COORDS',
      message: 'Invalid GPS coordinates provided.',
    };
  }

  const daysBack = Math.min(180, Math.max(14, Math.floor(options?.daysBack ?? 90)));
  const maxCloudPercent = Math.min(100, Math.max(5, Math.floor(options?.maxCloudPercent ?? 35)));

  const configStatus = getGeeConfigStatus();
  if (!configStatus.configured) {
    return {
      ok: false,
      errorCode: configStatus.validationErrorCode || 'GEE_NOT_CONFIGURED',
      missingVariables: configStatus.missingVariables,
      message:
        configStatus.validationErrorCode === 'GEE_NOT_CONFIGURED'
          ? 'Google Earth Engine credentials are not configured on the server.'
          : 'Google Earth Engine credential format is invalid on the server.',
    };
  }

  const cacheKey = `${latitude.toFixed(4)}:${longitude.toFixed(4)}:${daysBack}:${maxCloudPercent}`;
  const cached = ndviResultCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.result;
  }

  try {
    const { accessToken, projectId } = await getGeeAccessToken();
    const { bounds, geometryExpr } = buildAoiRectangle(latitude, longitude);
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const startIso = startDate.toISOString();
    const endIso = endDate.toISOString();

    // 1. Check total available scenes & lowest cloud cover in the date window
    const allScenesCol = buildSentinel2CollectionExpr(geometryExpr, startIso, endIso);
    const totalCountRaw = await computeEeValue(
      projectId,
      accessToken,
      fn('Collection.size', { collection: allScenesCol }),
    );
    const totalScenesInWindow = typeof totalCountRaw === 'number' ? totalCountRaw : 0;

    if (totalScenesInWindow === 0) {
      return {
        ok: false,
        errorCode: 'GEE_NO_IMAGES',
        totalScenesInWindow: 0,
        searchedDays: daysBack,
        maxCloudPercent,
        message: 'No Sentinel-2 images were found for this location in the selected date window.',
      };
    }

    // 2. Filter to scenes within the requested cloud cover threshold, most recent first
    const clearCol = buildSentinel2CollectionExpr(
      geometryExpr,
      startIso,
      endIso,
      maxCloudPercent,
    );

    const clearCountRaw = await computeEeValue(
      projectId,
      accessToken,
      fn('Collection.size', { collection: clearCol }),
    );
    const clearCount = typeof clearCountRaw === 'number' ? clearCountRaw : 0;

    if (clearCount === 0) {
      // Find the least cloudy scene so the user gets honest actionable context
      const leastCloudy = fn('Collection.first', {
        collection: fn('Collection.limit', {
          collection: allScenesCol,
          limit: cval(1),
          key: cval('CLOUDY_PIXEL_PERCENTAGE'),
          ascending: cval(true),
        }),
      });
      const minCloudRaw = await computeEeValue(
        projectId,
        accessToken,
        fn('Element.getNumber', {
          object: leastCloudy,
          property: cval('CLOUDY_PIXEL_PERCENTAGE'),
        }),
      );
      return {
        ok: false,
        errorCode: 'GEE_CLOUDY_IMAGES',
        totalScenesInWindow,
        minCloudCoverFound: roundNum(minCloudRaw, 1),
        searchedDays: daysBack,
        maxCloudPercent,
        message: 'Recent Sentinel-2 images for this field exceed the cloud cover limit.',
      };
    }

    // 3. Select the newest low-cloud Sentinel-2 L2A scene
    const imageExpr = fn('Collection.first', {
      collection: fn('Collection.limit', {
        collection: clearCol,
        limit: cval(1),
        key: cval('system:time_start'),
        ascending: cval(false),
      }),
    });

    // Compute NDVI directly from Sentinel-2 B8 (NIR) and B4 (Red)
    const rawNdviExpr = fn('Image.rename', {
      input: fn('Image.normalizedDifference', {
        input: imageExpr,
        bandNames: cval(['B8', 'B4']),
      }),
      names: cval(['NDVI']),
    });

    // Apply SCL mask to exclude clouds, cloud shadows, cirrus, and defective pixels
    const sclBand = fn('Image.select', {
      input: imageExpr,
      bandSelectors: cval(['SCL']),
    });
    const sclNeq = (val: number) =>
      fn('Image.neq', {
        image1: sclBand,
        image2: fn('Image.constant', { value: cval(val) }),
      });
    const validMask = fn('Image.and', {
      image1: fn('Image.and', {
        image1: sclNeq(3), // cloud shadow
        image2: sclNeq(8), // cloud medium prob
      }),
      image2: fn('Image.and', {
        image1: sclNeq(9), // cloud high prob
        image2: sclNeq(10), // thin cirrus
      }),
    });
    const maskedNdviExpr = fn('Image.updateMask', {
      image: rawNdviExpr,
      mask: validMask,
    });

    // Compute metadata + mean/min/max/count NDVI over the field AOI in parallel
    const [metaRaw, meanRaw, minMaxRaw, countRaw] = await Promise.all([
      computeEeValue(
        projectId,
        accessToken,
        fn('Element.toDictionary', {
          element: imageExpr,
          properties: cval([
            'system:index',
            'system:time_start',
            'CLOUDY_PIXEL_PERCENTAGE',
            'SPACECRAFT_NAME',
          ]),
        }),
      ),
      computeEeValue(
        projectId,
        accessToken,
        fn('Image.reduceRegion', {
          image: maskedNdviExpr,
          reducer: fn('Reducer.mean', {}),
          geometry: geometryExpr,
          scale: cval(10),
          bestEffort: cval(true),
          maxPixels: cval(1_000_000),
        }),
      ),
      computeEeValue(
        projectId,
        accessToken,
        fn('Image.reduceRegion', {
          image: maskedNdviExpr,
          reducer: fn('Reducer.minMax', {}),
          geometry: geometryExpr,
          scale: cval(10),
          bestEffort: cval(true),
          maxPixels: cval(1_000_000),
        }),
      ),
      computeEeValue(
        projectId,
        accessToken,
        fn('Image.reduceRegion', {
          image: maskedNdviExpr,
          reducer: fn('Reducer.count', {}),
          geometry: geometryExpr,
          scale: cval(10),
          bestEffort: cval(true),
          maxPixels: cval(1_000_000),
        }),
      ),
    ]);

    const meta = (metaRaw && typeof metaRaw === 'object' ? metaRaw : {}) as Record<string, unknown>;
    const meanObj = (meanRaw && typeof meanRaw === 'object' ? meanRaw : {}) as Record<string, unknown>;
    const minMaxObj = (minMaxRaw && typeof minMaxRaw === 'object' ? minMaxRaw : {}) as Record<
      string,
      unknown
    >;
    const countObj = (countRaw && typeof countRaw === 'object' ? countRaw : {}) as Record<
      string,
      unknown
    >;

    const avgNdvi = roundNum(meanObj.NDVI, 3);
    const minNdvi = roundNum(minMaxObj.NDVI_min, 3);
    const maxNdvi = roundNum(minMaxObj.NDVI_max, 3);
    const validPixelEstimate =
      typeof countObj.NDVI === 'number' && Number.isFinite(countObj.NDVI)
        ? Math.round(countObj.NDVI)
        : null;
    const cloudCoverPercent = roundNum(meta.CLOUDY_PIXEL_PERCENTAGE, 1);
    const timeStartMs =
      typeof meta['system:time_start'] === 'number' && Number.isFinite(meta['system:time_start'])
        ? meta['system:time_start']
        : Date.now();
    const acquisitionDate = new Date(timeStartMs).toISOString();
    const sceneId =
      typeof meta['system:index'] === 'string' ? meta['system:index'].slice(0, 120) : 'sentinel-2-l2a';
    const platform =
      typeof meta.SPACECRAFT_NAME === 'string' ? meta.SPACECRAFT_NAME.slice(0, 40) : 'Sentinel-2';

    // 4. Generate short-lived visual raster tile layers (no token exposed to browser)
    const clippedNdviVis = fn('Image.visualize', {
      image: fn('Image.clip', {
        input: maskedNdviExpr,
        geometry: geometryExpr,
      }),
      min: cval([0.0]),
      max: cval([0.85]),
      palette: cval(NDVI_PALETTE),
    });

    const rgbVis = fn('Image.visualize', {
      image: fn('Image.select', {
        input: fn('Image.clip', {
          input: imageExpr,
          geometry: geometryExpr,
        }),
        bandSelectors: cval(['B4', 'B3', 'B2']),
      }),
      min: cval([0]),
      max: cval([3000]),
      gamma: cval([1.2]),
    });

    const [ndviTileUrlTemplate, rgbTileUrlTemplate] = await Promise.all([
      createEeMapTileUrl(projectId, accessToken, clippedNdviVis),
      createEeMapTileUrl(projectId, accessToken, rgbVis),
    ]);

    const result: GeeNdviQueryResult = {
      ok: true,
      data: {
        source: 'google-earth-engine',
        dataset: 'COPERNICUS/S2_SR_HARMONIZED',
        sceneId,
        platform,
        acquisitionDate,
        cloudCoverPercent,
        isCloudy: cloudCoverPercent !== null ? cloudCoverPercent >= 25 : false,
        avgNdvi,
        minNdvi,
        maxNdvi,
        validPixelEstimate,
        aoiBounds: bounds,
        ndviLayer: {
          formula: '(B8 - B4) / (B8 + B4)',
          bands: ['B8', 'B4'],
          min: 0.0,
          max: 0.85,
          palette: NDVI_PALETTE,
          tileUrlTemplate: ndviTileUrlTemplate,
        },
        rgbLayer: {
          bands: ['B4', 'B3', 'B2'],
          tileUrlTemplate: rgbTileUrlTemplate,
        },
        fetchedAt: new Date().toISOString(),
      },
    };

    ndviResultCache.set(cacheKey, {
      expiresAtMs: Date.now() + RESULT_CACHE_TTL_MS,
      result,
    });

    return result;
  } catch (err) {
    if (err instanceof GeeRequestError) {
      return {
        ok: false,
        errorCode: err.code,
        message: err.message,
      };
    }
    console.warn('[FieldVision GEE Unexpected Error]', err instanceof Error ? err.message : 'unknown');
    return {
      ok: false,
      errorCode: 'GEE_API_ERROR',
      message: 'Google Earth Engine encountered an unexpected error.',
    };
  }
}
