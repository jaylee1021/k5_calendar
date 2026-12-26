import QRCode from 'qrcode';
import type { FormField } from '../types';

/**
 * Safely finds the Child / Student Name answer from form responses to include in the Venmo memo.
 * - If memoFieldId === '__none__', returns '' (Parent Name only).
 * - If memoFieldId matches a specific question ID, returns that answer.
 * - Otherwise auto-detects a text/textarea question asking for a child/student/kid name.
 * Never throws if fields or values are missing.
 */
export function resolveChildNameForMemo(
  fields: FormField[] | undefined,
  values: Record<string, string | boolean> | undefined,
  memoFieldId?: string
): string {
  if (!fields || !values || memoFieldId === '__none__') return '';

  const readStringValue = (fieldId: string): string => {
    const raw = values[fieldId];
    return typeof raw === 'string' ? raw.trim() : '';
  };

  if (memoFieldId && memoFieldId.trim()) {
    return readStringValue(memoFieldId.trim());
  }

  // Auto-detect text/textarea fields asking for child/student/kid name
  const textFields = fields.filter((f) => f.type === 'text' || f.type === 'textarea');
  const explicitNameMatch = textFields.find((f) =>
    /(child|children|student|kid|자녀|아이|학생).*(name|이름)|(name|이름).*(child|children|student|kid|자녀|아이|학생)/i.test(
      f.label
    )
  );
  if (explicitNameMatch) {
    return readStringValue(explicitNameMatch.id);
  }

  // Fallback: label mentions child/student/kid and is NOT asking for grade, count, number, or age
  const fallbackMatch = textFields.find(
    (f) =>
      /(child|children|student|kid|자녀|아이|학생)/i.test(f.label) &&
      !/(grade|number|count|how many|age|학년|인원|몇\s*명)/i.test(f.label)
  );
  if (fallbackMatch) {
    return readStringValue(fallbackMatch.id);
  }

  return '';
}

/**
 * Safely finds the Student Grade answer from form responses to include in the Venmo memo.
 * Matches select/text fields whose label mentions "grade" or "학년".
 * Never throws if fields or values are missing.
 */
export function resolveStudentGradeForMemo(
  fields: FormField[] | undefined,
  values: Record<string, string | boolean> | undefined
): string {
  if (!fields || !values) return '';

  const gradeField = fields.find(
    (f) =>
      f.type !== 'checkbox' &&
      /(grade|학년)/i.test(f.label)
  );
  if (!gradeField) return '';

  const raw = values[gradeField.id];
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Formats the Venmo memo combining Event Memo + Child Name, Grade (Parent Name) gracefully.
 * e.g. "K5 VBS - Jay, 3rd Grade (Sarah Lee)"
 * Never errors if any or all of child name, grade, or parent name are missing.
 */
export function formatVenmoMemo(
  baseMemo?: string,
  childName?: string,
  parentName?: string,
  studentGrade?: string
): string {
  const base = (baseMemo ?? '').trim();
  const child = (childName ?? '').trim();
  const parent = (parentName ?? '').trim();
  const grade = (studentGrade ?? '').trim();

  const childAndGrade =
    child && grade ? `${child}, ${grade}` : child || grade;

  let personPart = '';
  if (childAndGrade && parent) {
    personPart =
      !grade && child && child.toLowerCase() === parent.toLowerCase()
        ? child
        : `${childAndGrade} (${parent})`;
  } else if (childAndGrade) {
    personPart = childAndGrade;
  } else if (parent) {
    personPart = parent;
  }

  if (base && personPart) return `${base} - ${personPart}`;
  return base || personPart;
}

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
 * Builds the native Venmo app deep link (`venmo://paycharge?...`) for iOS & Android.
 * Uses `%20` encoding (not `+`) so notes display cleanly inside the Venmo mobile app.
 */
export function buildVenmoAppUrl(opts: {
  handle: string;
  amount?: number;
  note?: string;
}): string {
  const username = stripVenmoAt(opts.handle);
  if (!username) return '';
  const parts: string[] = [
    'txn=pay',
    `recipients=${encodeURIComponent(username)}`,
  ];
  if (typeof opts.amount === 'number' && opts.amount > 0) {
    parts.push(`amount=${encodeURIComponent(opts.amount.toFixed(2))}`);
  }
  if (opts.note?.trim()) {
    parts.push(`note=${encodeURIComponent(opts.note.trim())}`);
  }
  return `venmo://paycharge?${parts.join('&')}`;
}

/**
 * Builds Venmo's official Universal Link (`https://venmo.com/u/<username>`),
 * which iPhone/Android cameras and Venmo's in-app scanner open directly in the Venmo app.
 */
export function buildVenmoUniversalUrl(handle: string): string {
  const username = stripVenmoAt(handle);
  if (!username) return '';
  return `https://venmo.com/u/${encodeURIComponent(username)}`;
}

/**
 * Builds Venmo's web payment URL for desktop browsers (or mobile fallback when app isn't installed).
 */
export function buildVenmoWebPayUrl(opts: {
  handle: string;
  amount?: number;
  note?: string;
}): string {
  const username = stripVenmoAt(opts.handle);
  if (!username) return '';
  const parts: string[] = [
    'audience=private',
    `recipients=${encodeURIComponent(`,${username}`)}`,
    'txn=pay',
  ];
  if (typeof opts.amount === 'number' && opts.amount > 0) {
    parts.push(`amount=${encodeURIComponent(opts.amount.toFixed(2))}`);
  }
  if (opts.note?.trim()) {
    parts.push(`note=${encodeURIComponent(opts.note.trim())}`);
  }
  return `https://account.venmo.com/pay?${parts.join('&')}`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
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
