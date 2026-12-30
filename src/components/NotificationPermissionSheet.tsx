import { Bell } from 'lucide-react';

interface NotificationPermissionSheetProps {
  onAllow: () => void;
  onDismiss: () => void;
}

export function NotificationPermissionSheet({
  onAllow,
  onDismiss,
}: NotificationPermissionSheetProps) {
  return (
    <div
      className="fixed inset-x-4 bottom-[calc(max(16px,env(safe-area-inset-bottom))+82px)] z-[65] mx-auto max-w-[398px]"
      role="dialog"
      aria-label="Notification permission"
    >
      <div className="animate-sheet-up liquid-glass-strong space-y-3 rounded-[26px] border border-white/25 p-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: 'rgba(var(--accent-rgb), 0.2)',
              color: 'var(--accent-color)',
            }}
          >
            <Bell className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display glass-text-primary text-sm font-bold leading-snug">
              Enable Music Controls
            </p>
            <p className="glass-text-secondary mt-0.5 text-xs leading-relaxed">
              Allow notifications to control music from the lock screen
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="liquid-glass-button glass-text-primary h-10 flex-1 rounded-full text-xs font-semibold"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="accent-button h-10 flex-1 rounded-full text-xs font-semibold"
          >
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}
