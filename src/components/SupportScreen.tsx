import { ArrowLeft, ExternalLink, Heart, QrCode } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEVELOPER_QR_IMAGE_URL, DEVELOPER_UPI_ID } from '../config';

interface SupportScreenProps {
  onClose: () => void;
}

const PRESET_AMOUNTS = [20, 50, 100, 200] as const;

function sanitizeUpiId(raw: string): string {
  return raw.trim().replace(/[^\w.@+-]/g, '');
}

function buildUpiLink(upiId: string, amount: number): string {
  const safeId = sanitizeUpiId(upiId);
  const safeAmount =
    Number.isFinite(amount) && amount > 0
      ? Number.isInteger(amount)
        ? String(amount)
        : amount.toFixed(2)
      : '50';
  return `upi://pay?pa=${safeId}&pn=EchoGlass&am=${safeAmount}&cu=INR&tn=Support%20EchoGlass`;
}

export function SupportScreen({ onClose }: SupportScreenProps) {
  const [selectedAmount, setSelectedAmount] = useState<number>(50);
  const [customInput, setCustomInput] = useState<string>('');
  const [showThankYou, setShowThankYou] = useState(false);
  const pendingUpiReturnRef = useRef(false);
  const didLeaveAppRef = useRef(false);

  const upiId = sanitizeUpiId(DEVELOPER_UPI_ID);

  const activeAmount = useMemo(() => {
    const trimmed = customInput.trim();
    if (!trimmed) return selectedAmount;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(100000, Math.round(parsed * 100) / 100);
  }, [customInput, selectedAmount]);

  // Show "Thank you for your support!" only after leaving to UPI app and returning
  useEffect(() => {
    const handleLeave = () => {
      if (pendingUpiReturnRef.current) {
        didLeaveAppRef.current = true;
      }
    };

    const handleReturn = () => {
      if (document.visibilityState === 'hidden') return;
      if (pendingUpiReturnRef.current && didLeaveAppRef.current) {
        pendingUpiReturnRef.current = false;
        didLeaveAppRef.current = false;
        setShowThankYou(true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleLeave();
      } else {
        handleReturn();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleLeave);
    window.addEventListener('focus', handleReturn);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleLeave);
      window.removeEventListener('focus', handleReturn);
    };
  }, []);

  const openUpiApp = (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const link = buildUpiLink(upiId, amount);
    pendingUpiReturnRef.current = true;
    didLeaveAppRef.current = false;
    setShowThankYou(false);

    const anchor = document.createElement('a');
    anchor.href = link;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const isCustomActive = customInput.trim().length > 0;
  const isAmountValid = activeAmount > 0;

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="liquid-glass-button glass-text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display glass-text-primary truncate text-[22px] font-bold tracking-tight">
            Support the Developer
          </h1>
          <p className="glass-text-muted text-xs">Voluntary support · Always free</p>
        </div>
      </header>

      {/* Friendly message card */}
      <section className="liquid-glass-strong space-y-3 rounded-[30px] p-5 text-center">
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
          style={{
            background: 'rgba(var(--accent-rgb), 0.18)',
            color: 'var(--accent-color)',
            boxShadow: '0 0 24px -4px rgba(var(--accent-rgb), 0.5)',
          }}
        >
          <Heart className="h-7 w-7 fill-current" />
        </div>
        <p className="glass-text-primary text-sm leading-relaxed">
          EchoGlass is free for everyone. If you enjoy the app, you can support the developer with
          any amount you like. Thank you!
        </p>
      </section>

      {/* Return confirmation banner (never claims payment verification) */}
      {showThankYou && (
        <div
          role="status"
          className="liquid-glass flex items-center justify-center gap-2 rounded-[24px] border px-4 py-3 text-sm font-semibold"
          style={{
            borderColor: 'rgba(var(--accent-rgb), 0.5)',
            color: 'var(--accent-color)',
          }}
        >
          <Heart className="h-4 w-4 fill-current" />
          <span>Thank you for your support!</span>
        </div>
      )}

      {/* Amount selector & custom input */}
      <section className="liquid-glass space-y-4 rounded-[28px] p-4" aria-label="Choose amount">
        <div>
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Choose an amount
          </h2>
          <p className="glass-text-muted text-xs">
            Enter an amount and tap Support to open your payment app
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          {PRESET_AMOUNTS.map((amount) => {
            const active = !isCustomActive && selectedAmount === amount;
            return (
              <button
                key={amount}
                type="button"
                onClick={() => {
                  setCustomInput('');
                  setSelectedAmount(amount);
                }}
                className="flex h-12 items-center justify-center rounded-2xl border text-sm font-bold tabular-nums transition-transform active:scale-95"
                style={{
                  background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.08)',
                  color: active ? '#061016' : 'var(--text-primary)',
                  borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.18)',
                }}
              >
                ₹{amount}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="custom-support-amount"
            className="glass-text-secondary block text-xs font-medium"
          >
            Custom Amount (INR)
          </label>
          <div className="relative flex items-center">
            <span className="glass-text-secondary pointer-events-none absolute left-4 text-sm font-bold">
              ₹
            </span>
            <input
              id="custom-support-amount"
              type="number"
              inputMode="decimal"
              min={1}
              max={100000}
              step="any"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Enter any amount"
              className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl py-3 pr-4 pl-8 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-white/30"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!isAmountValid}
          onClick={() => openUpiApp(activeAmount)}
          className="accent-button flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold disabled:opacity-45"
        >
          <ExternalLink className="h-4 w-4" />
          <span className="tabular-nums">
            {isAmountValid ? `Support with ₹${activeAmount}` : 'Enter a valid amount'}
          </span>
        </button>
      </section>

      {/* Uploaded QR code */}
      <section
        className="liquid-glass flex flex-col items-center gap-3 rounded-[28px] p-5 text-center"
        aria-label="Payment QR Code"
      >
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4" style={{ color: 'var(--accent-color)' }} />
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Scan with any UPI app
          </h2>
        </div>

        <div className="overflow-hidden rounded-[24px] bg-white p-2 shadow-xl">
          <img
            src={DEVELOPER_QR_IMAGE_URL}
            alt="UPI payment QR code"
            className="h-56 w-56 rounded-2xl object-contain"
          />
        </div>
      </section>
    </div>
  );
}
