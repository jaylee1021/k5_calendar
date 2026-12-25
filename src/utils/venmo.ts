import QRCode from 'qrcode';

/**
 * Normalizes a Venmo handle to always start with "@" and strip whitespace/URL prefixes.
 * e.g. "TCPCk5", "@TCPCk5", "https://venmo.com/u/TCPCk5" -> "@TCPCk5"
 */
export function normalizeVenmoHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withoutUrl = trimmed
    .replace(/^https?:\/\/(www\.)?venmo\.com\/(u\/)?/i, '')
    .split(/[/?#]/)[0]
    .replace(/^@+/, '')
    .trim();
  return withoutUrl ? `@${withoutUrl}` : '';
}

/**
 * Returns the raw Venmo username without leading "@".
 */
export function stripVenmoAt(handle: string): string {
  return normalizeVenmoHandle(handle).replace(/^@/, '');
}

/**
 * Builds a universal Venmo payment link that works on both mobile (opens Venmo app)
 * and desktop browsers, pre-filling recipient, optional amount, and optional memo.
 */
export function buildVenmoPayUrl(opts: {
  handle: string;
  amount?: number;
  note?: string;
}): string {
  const username = stripVenmoAt(opts.handle);
  if (!username) return '';
  const params = new URLSearchParams();
  params.set('txn', 'pay');
  if (typeof opts.amount === 'number' && opts.amount > 0) {
    params.set('amount', opts.amount.toFixed(2));
  }
  if (opts.note?.trim()) {
    params.set('note', opts.note.trim());
  }
  return `https://venmo.com/${encodeURIComponent(username)}?${params.toString()}`;
}

/**
 * Generates a crisp PNG Data URL QR code dynamically in the browser.
 */
export async function generateQrDataUrl(text: string): Promise<string> {
  if (!text) return '';
  return QRCode.toDataURL(text, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#062245', // brand-900 navy
      light: '#ffffff',
    },
  });
}

/**
 * Compresses a user-uploaded QR code image file client-side to a compact PNG/JPEG data URL
 * so it can be stored cleanly in D1 without bloating the database.
 */
export function compressUploadedQrFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please upload an image file (PNG, JPG, or WebP).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image is too large (max 5 MB).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read uploaded file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process image in this browser.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        // Use WebP when supported, else PNG/JPEG; keep size compact
        const webp = canvas.toDataURL('image/webp', 0.85);
        const result = webp.startsWith('data:image/webp')
          ? webp
          : canvas.toDataURL('image/jpeg', 0.85);
        if (result.length > 180_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(result);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
