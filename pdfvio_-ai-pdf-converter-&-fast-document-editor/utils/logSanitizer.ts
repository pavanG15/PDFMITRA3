/**
 * Utility for sanitizing and formatting file and scan payload logs.
 * Prevents full Base64 strings from dumping into the browser console
 * while preserving essential debugging metadata (filename, MIME type, size in KB).
 */

export interface PayloadMetadataSummary {
  fileName?: string;
  mimeType: string;
  sizeKb: string;
  itemCount?: number;
}

/**
 * Parses any incoming payload (data URI, content URI, File/Blob, or JSON array)
 * and returns a concise, human-readable metadata string without raw Base64 data.
 */
export function formatPayloadMetadata(payload: any): string {
  if (payload === null || payload === undefined) {
    return '[Payload: empty]';
  }

  // Handle Blob / File
  if (typeof Blob !== 'undefined' && payload instanceof Blob) {
    const fileName = (payload as File).name || 'document';
    const mimeType = payload.type || 'application/octet-stream';
    const sizeKb = (payload.size / 1024).toFixed(1);
    return `[File: name="${fileName}", MIME="${mimeType}", size=${sizeKb} KB]`;
  }

  // Handle Array of items
  if (Array.isArray(payload)) {
    const count = payload.length;
    let totalEstimatedBytes = 0;
    const mimeTypes = new Set<string>();

    payload.forEach((item) => {
      if (typeof item === 'string') {
        if (item.startsWith('data:')) {
          const match = item.match(/^data:([^;]+);base64,(.*)$/);
          if (match) {
            mimeTypes.add(match[1]);
            totalEstimatedBytes += Math.round((match[2].length * 3) / 4);
          }
        } else {
          totalEstimatedBytes += item.length;
          const ext = item.split('.').pop()?.toLowerCase();
          if (ext === 'pdf') mimeTypes.add('application/pdf');
          else if (ext === 'jpg' || ext === 'jpeg') mimeTypes.add('image/jpeg');
          else if (ext === 'png') mimeTypes.add('image/png');
        }
      }
    });

    const totalKb = (totalEstimatedBytes / 1024).toFixed(1);
    const mimeStr = mimeTypes.size > 0 ? Array.from(mimeTypes).join(', ') : 'unknown';
    return `[Batch: count=${count}, MIME="${mimeStr}", totalSize=${totalKb} KB]`;
  }

  // Handle String payloads
  if (typeof payload === 'string') {
    const trimmed = payload.trim();

    // Check for JSON-stringified array or object
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return formatPayloadMetadata(parsed);
        } else if (parsed && typeof parsed === 'object') {
          const keys = Object.keys(parsed);
          const uri = parsed.uri || parsed.path || parsed.url || parsed.file;
          const mime = parsed.mimeType || parsed.type || (uri?.endsWith('.pdf') ? 'application/pdf' : 'unknown');
          const sizeKb = parsed.size ? (Number(parsed.size) / 1024).toFixed(1) : 'unknown';
          return `[Object: keys=[${keys.join(', ')}], URI="${uri || 'none'}", MIME="${mime}", size=${sizeKb} KB]`;
        }
      } catch {
        // Fall through to standard string handling
      }
    }

    // Check for data: URI
    if (trimmed.startsWith('data:')) {
      const match = trimmed.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Len = match[2].length;
        const estimatedBytes = Math.round((base64Len * 3) / 4);
        const sizeKb = (estimatedBytes / 1024).toFixed(1);
        const ext = mimeType.split('/')[1] || 'bin';
        return `[DataURI: name="scan_payload.${ext}", MIME="${mimeType}", size=${sizeKb} KB]`;
      }
      return `[DataURI: length=${trimmed.length} chars]`;
    }

    // Check for Android content:// or file:// URI
    if (trimmed.startsWith('content://') || trimmed.startsWith('file://') || trimmed.startsWith('/')) {
      const parts = trimmed.split('/');
      const fileName = parts[parts.length - 1] || 'unknown_file';
      const ext = fileName.split('.').pop()?.toLowerCase();
      let mimeType = 'application/octet-stream';
      if (ext === 'pdf') mimeType = 'application/pdf';
      else if (ext === 'jpg' || ext === 'jpeg') mimeType = 'image/jpeg';
      else if (ext === 'png') mimeType = 'image/png';

      return `[URI: name="${fileName}", MIME="${mimeType}", path="${trimmed}"]`;
    }

    return `[TextPayload: length=${trimmed.length} chars]`;
  }

  // Fallback for objects
  if (typeof payload === 'object') {
    return `[ObjectPayload: keys=[${Object.keys(payload).join(', ')}]]`;
  }

  return `[Payload: type=${typeof payload}]`;
}

/**
 * Safely logs a label and sanitized file metadata to console.log without dumping raw Base64.
 */
export function logSanitizedPayload(label: string, payload: any): void {
  console.log(`${label}:`, formatPayloadMetadata(payload));
}
