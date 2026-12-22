export const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB raw input allowed; resized before upload
export const MAX_UPLOAD_BASE64_BYTES = 11 * 1024 * 1024; // Matches server ~8 MB binary limit
const COMPRESS_THRESHOLD_BYTES = 450 * 1024; // Auto-compress images over 450 KB
const MAX_DIMENSION_PX = 1440;
const READ_TIMEOUT_MS = 12000;
const DECODE_TIMEOUT_MS = 8000;

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export const ACCEPTED_IMAGE_MIMES = new Set<string>([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface PreparedCropImage {
  fileName: string;
  mimeType: AllowedImageMime;
  fileSizeBytes: number;
  originalSizeBytes: number;
  dataUrl: string;
  width: number;
  height: number;
  wasCompressed: boolean;
}

export class ImagePrepError extends Error {
  code: 'INVALID_TYPE' | 'EMPTY_FILE' | 'TOO_LARGE' | 'READ_FAILED' | 'TIMEOUT';
  constructor(
    code: 'INVALID_TYPE' | 'EMPTY_FILE' | 'TOO_LARGE' | 'READ_FAILED' | 'TIMEOUT',
    message?: string,
  ) {
    super(message ?? code);
    this.code = code;
  }
}

export function resolveImageMime(file: File): AllowedImageMime | null {
  const mime = (file.type || '').toLowerCase().trim();
  if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (mime === 'image/png' || mime === 'image/x-png') return 'image/png';
  if (mime === 'image/webp' || mime === 'image/x-webp') return 'image/webp';

  const name = (file.name || '').toLowerCase();
  if (/\.(jpe?g)$/.test(name)) return 'image/jpeg';
  if (/\.png$/.test(name)) return 'image/png';
  if (/\.webp$/.test(name)) return 'image/webp';
  return null;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.floor((base64Len * 3) / 4);
}

export function readBlobAsDataUrlWithTimeout(
  blob: Blob,
  timeoutMs = READ_TIMEOUT_MS,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        reader.abort();
      } catch {
        // Ignore abort errors
      }
      reject(new ImagePrepError('TIMEOUT', 'Timed out while reading image file.'));
    }, timeoutMs);

    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cb();
    };

    reader.onload = () => {
      finish(() => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          resolve(reader.result);
        } else {
          reject(new ImagePrepError('READ_FAILED', 'Invalid image data URL.'));
        }
      });
    };

    reader.onerror = () => {
      finish(() => reject(new ImagePrepError('READ_FAILED', 'Could not read image file.')));
    };

    reader.onabort = () => {
      finish(() => reject(new ImagePrepError('READ_FAILED', 'Reading image was aborted.')));
    };

    try {
      reader.readAsDataURL(blob);
    } catch {
      finish(() => reject(new ImagePrepError('READ_FAILED', 'Failed to start reading file.')));
    }
  });
}

function loadImageWithTimeout(
  src: string,
  timeoutMs = DECODE_TIMEOUT_MS,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      reject(new ImagePrepError('TIMEOUT', 'Image decoding timed out.'));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new ImagePrepError('READ_FAILED', 'Decoded image has empty dimensions.'));
        return;
      }
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new ImagePrepError('READ_FAILED', 'Could not decode image file.'));
    };

    img.src = src;
  });
}

function normalizeDataUrlMime(dataUrl: string, mimeType: AllowedImageMime): string {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl;
  const payload = dataUrl.slice(commaIdx + 1);
  return `data:${mimeType};base64,${payload}`;
}

/**
 * Validates, decodes, and safely compresses/resizes JPG, JPEG, PNG, and WEBP photos
 * so previews appear immediately and uploads never hang or overflow browser storage.
 */
export async function prepareCropImageForUpload(file: File): Promise<PreparedCropImage> {
  const resolvedMime = resolveImageMime(file);
  if (!resolvedMime) {
    throw new ImagePrepError('INVALID_TYPE', 'Unsupported file type.');
  }

  if (file.size <= 0) {
    throw new ImagePrepError('EMPTY_FILE', 'Selected file is empty.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new ImagePrepError('TOO_LARGE', 'File exceeds maximum 20 MB size.');
  }

  const rawDataUrl = await readBlobAsDataUrlWithTimeout(file, READ_TIMEOUT_MS);
  const safeRawDataUrl = normalizeDataUrlMime(rawDataUrl, resolvedMime);

  // Decode image to verify it is not corrupted or a renamed non-image file
  const img = await loadImageWithTimeout(safeRawDataUrl, DECODE_TIMEOUT_MS);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;

  const needsResize = origW > MAX_DIMENSION_PX || origH > MAX_DIMENSION_PX;
  const needsCompress = file.size > COMPRESS_THRESHOLD_BYTES;

  if (!needsResize && !needsCompress) {
    const cleanBase64Len = safeRawDataUrl.length - safeRawDataUrl.indexOf(',') - 1;
    if (cleanBase64Len > MAX_UPLOAD_BASE64_BYTES) {
      throw new ImagePrepError('TOO_LARGE', 'Image data exceeds upload limit.');
    }
    return {
      fileName: file.name,
      mimeType: resolvedMime,
      fileSizeBytes: file.size,
      originalSizeBytes: file.size,
      dataUrl: safeRawDataUrl,
      width: origW,
      height: origH,
      wasCompressed: false,
    };
  }

  const scale = needsResize
    ? Math.min(1, MAX_DIMENSION_PX / Math.max(origW, origH))
    : 1;
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new ImagePrepError('READ_FAILED', 'Canvas context unavailable.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer keeping WEBP when source is WEBP, otherwise JPEG for compact photos
    const targetMime: AllowedImageMime =
      resolvedMime === 'image/webp' ? 'image/webp' : 'image/jpeg';

    let compressedUrl = canvas.toDataURL(targetMime, 0.82);
    // Fallback if browser doesn't support encoding WEBP on canvas
    if (targetMime === 'image/webp' && !compressedUrl.startsWith('data:image/webp')) {
      compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
    }

    let finalMime: AllowedImageMime = compressedUrl.startsWith('data:image/webp')
      ? 'image/webp'
      : 'image/jpeg';

    // Step down quality if still larger than ~1.5 MB
    if (estimateDataUrlBytes(compressedUrl) > 1.5 * 1024 * 1024) {
      const retryUrl = canvas.toDataURL('image/jpeg', 0.68);
      if (retryUrl.startsWith('data:image/jpeg')) {
        compressedUrl = retryUrl;
        finalMime = 'image/jpeg';
      }
    }

    const compressedBytes = estimateDataUrlBytes(compressedUrl);
    const useOriginal =
      !needsResize &&
      compressedBytes >= file.size &&
      safeRawDataUrl.length - safeRawDataUrl.indexOf(',') - 1 <= MAX_UPLOAD_BASE64_BYTES;

    const finalUrl = useOriginal ? safeRawDataUrl : compressedUrl;
    const finalMimeUsed = useOriginal ? resolvedMime : finalMime;
    const finalSize = useOriginal ? file.size : compressedBytes;
    const finalBase64Len = finalUrl.length - finalUrl.indexOf(',') - 1;

    if (finalBase64Len > MAX_UPLOAD_BASE64_BYTES) {
      throw new ImagePrepError('TOO_LARGE', 'Image remains too large after compression.');
    }

    return {
      fileName: file.name,
      mimeType: finalMimeUsed,
      fileSizeBytes: finalSize,
      originalSizeBytes: file.size,
      dataUrl: finalUrl,
      width: useOriginal ? origW : targetW,
      height: useOriginal ? origH : targetH,
      wasCompressed: !useOriginal,
    };
  } catch (err) {
    if (err instanceof ImagePrepError) throw err;
    // If canvas compression fails unexpectedly, safely use the validated raw image if within limit
    const rawBase64Len = safeRawDataUrl.length - safeRawDataUrl.indexOf(',') - 1;
    if (rawBase64Len <= MAX_UPLOAD_BASE64_BYTES) {
      return {
        fileName: file.name,
        mimeType: resolvedMime,
        fileSizeBytes: file.size,
        originalSizeBytes: file.size,
        dataUrl: safeRawDataUrl,
        width: origW,
        height: origH,
        wasCompressed: false,
      };
    }
    throw new ImagePrepError('TOO_LARGE', 'Image could not be resized within upload limit.');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
