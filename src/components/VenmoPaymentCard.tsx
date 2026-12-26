import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, QrCode, Smartphone } from 'lucide-react';
import type { VenmoPaymentConfig } from '../types';
import { formatCurrency } from '../utils/format';
import {
  buildVenmoAppUrl,
  buildVenmoUniversalUrl,
  buildVenmoWebPayUrl,
  formatVenmoMemo,
  generateQrDataUrl,
  isMobileDevice,
  normalizeVenmoHandle,
} from '../utils/venmo';

interface VenmoPaymentCardProps {
  payment: VenmoPaymentConfig;
  eventTitle: string;
  payerName?: string;
  childName?: string;
  studentGrade?: string;
  compact?: boolean;
}

export function VenmoPaymentCard({
  payment,
  eventTitle,
  payerName,
  childName,
  studentGrade,
  compact = false,
}: VenmoPaymentCardProps) {
  const [autoQrUrl, setAutoQrUrl] = useState<string>('');
  const [copiedHandle, setCopiedHandle] = useState(false);

  const isMobile = isMobileDevice();
  const normalizedHandle = normalizeVenmoHandle(payment.venmoHandle);
  const baseMemo = payment.memo?.trim() || eventTitle;
  const effectiveMemo = formatVenmoMemo(baseMemo, childName, payerName, studentGrade);
  const venmoAppUrl = buildVenmoAppUrl({
    handle: normalizedHandle,
    amount: payment.amount,
    note: effectiveMemo,
  });
  const venmoUniversalUrl = buildVenmoUniversalUrl(normalizedHandle);
  const venmoWebPayUrl = buildVenmoWebPayUrl({
    handle: normalizedHandle,
    amount: payment.amount,
    note: effectiveMemo,
  });

  useEffect(() => {
    let cancelled = false;
    if (payment.customQrDataUrl || !venmoUniversalUrl) {
      setAutoQrUrl('');
      return;
    }
    void generateQrDataUrl(venmoUniversalUrl)
      .then((url) => {
        if (!cancelled) setAutoQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setAutoQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [venmoUniversalUrl, payment.customQrDataUrl]);

  const qrImageSrc = payment.customQrDataUrl || autoQrUrl;

  const handleCopyHandle = async () => {
    if (!normalizedHandle) return;
    try {
      await navigator.clipboard.writeText(normalizedHandle);
      setCopiedHandle(true);
      setTimeout(() => setCopiedHandle(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!normalizedHandle) return null;

  return (
    <div
      className={`rounded-2xl border border-[#008CFF]/25 bg-[#F4F9FF] ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#008CFF] px-2.5 py-0.5 text-[11px] font-bold text-white">
              <Smartphone className="h-3 w-3" />
              Venmo Payment
            </span>
            {typeof payment.amount === 'number' && payment.amount > 0 && (
              <span className="rounded-full bg-brand-900 px-2.5 py-0.5 text-xs font-bold text-gold-300">
                {formatCurrency(payment.amount)}
              </span>
            )}
            {payment.amountNote && (
              <span className="text-xs font-semibold text-brand-900">
                {payment.amountNote}
              </span>
            )}
          </div>

          <div className="space-y-1 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-brand-900">
                {normalizedHandle}
              </span>
              {payment.recipientName && (
                <span className="text-slate-600">({payment.recipientName})</span>
              )}
              <button
                type="button"
                onClick={handleCopyHandle}
                className="inline-flex items-center gap-1 rounded-lg border border-[#008CFF]/30 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0070CC] transition hover:bg-[#E8F4FF]"
              >
                {copiedHandle ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>

            {effectiveMemo && (
              <p className="text-slate-600">
                <strong className="text-slate-800">Memo:</strong> {effectiveMemo}
              </p>
            )}

            {payment.last4Digits && (
              <p className="text-slate-600">
                <strong className="text-slate-800">Verification (last 4 digits):</strong>{' '}
                <span className="font-mono font-bold">{payment.last4Digits}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <a
              href={isMobile ? venmoAppUrl : venmoWebPayUrl}
              {...(isMobile ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#008CFF] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0074D4]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {typeof payment.amount === 'number' && payment.amount > 0
                ? `Pay ${formatCurrency(payment.amount)} on Venmo`
                : 'Open Venmo to Pay'}
            </a>
            {isMobile && (
              <a
                href={venmoUniversalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#0070CC] underline-offset-2 hover:underline"
              >
                Open in browser
              </a>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Please leave <strong>&ldquo;Turn on for purchases&rdquo;</strong> off so 100% goes to TCPC K5.
          </p>
        </div>

        {/* Scannable QR Code (Dynamic auto-generated or uploaded custom QR) */}
        <div className="flex shrink-0 flex-col items-center">
          <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-xl border border-[#D6CFC2] bg-white p-2 shadow-xs">
            {qrImageSrc ? (
              <img
                src={qrImageSrc}
                alt={`Venmo QR code for ${normalizedHandle}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-10 w-10 text-slate-300" />
            )}
          </div>
          <span className="mt-1.5 text-[10px] font-semibold text-slate-500">
            Scan with phone or Venmo
          </span>
        </div>
      </div>
    </div>
  );
}
