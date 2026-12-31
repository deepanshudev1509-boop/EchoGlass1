import { Check, ImagePlus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { APP_ICON_PACKS, getAppIconPack } from '../data/appIcons';
import { applyNativeAppIcon } from '../services/nativeMedia';
import type { AppIconPackId } from '../types';

interface AppIconPackPickerProps {
  activePackId: AppIconPackId;
  customAppIcon: string | null;
  onApply: (packId: AppIconPackId, customPhotoDataUrl: string | null) => void;
}

/** Crops any gallery image to a crisp 256×256 round PNG data URL for the My Photo pack. */
function cropImageToRoundPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo'));
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        ctx.restore();

        // Subtle glass rim around the round photo
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 4;
        ctx.stroke();

        resolve(canvas.toDataURL('image/png'));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function AppIconPackPicker({
  activePackId,
  customAppIcon,
  onApply,
}: AppIconPackPickerProps) {
  const [selectedId, setSelectedId] = useState<AppIconPackId>(activePackId);
  const [draftCustomPhoto, setDraftCustomPhoto] = useState<string | null>(customAppIcon);
  const [appliedToast, setAppliedToast] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedId(activePackId);
  }, [activePackId]);

  useEffect(() => {
    setDraftCustomPhoto(customAppIcon);
  }, [customAppIcon]);

  const previewPack = getAppIconPack(selectedId);
  const previewSrc =
    selectedId === 'my-photo' && draftCustomPhoto ? draftCustomPhoto : previewPack.image;

  const isAlreadyApplied =
    selectedId === activePackId &&
    (selectedId !== 'my-photo' || draftCustomPhoto === customAppIcon);

  const handleSelectPack = (id: AppIconPackId) => {
    setSelectedId(id);
    setPhotoError(null);
    setAppliedToast(null);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a photo file.');
      return;
    }
    try {
      const roundPng = await cropImageToRoundPng(file);
      setDraftCustomPhoto(roundPng);
      setSelectedId('my-photo');
      setAppliedToast(null);
    } catch {
      setPhotoError('Could not load that photo. Try another image.');
    }
    e.target.value = '';
  };

  const handleApply = () => {
    if (selectedId === 'my-photo' && !draftCustomPhoto) {
      fileInputRef.current?.click();
      return;
    }
    onApply(selectedId, selectedId === 'my-photo' ? draftCustomPhoto : customAppIcon);
    applyNativeAppIcon(selectedId, selectedId === 'my-photo' ? draftCustomPhoto : null);
    setAppliedToast(`${previewPack.name} applied!`);
    window.setTimeout(() => setAppliedToast(null), 3200);
  };

  return (
    <section className="liquid-glass space-y-4 p-4" aria-label="App Icon">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display glass-text-primary text-[16px] font-bold">
            App Icon
          </h2>
          <p className="glass-text-muted text-xs">
            25 liquid glass icon packs for your phone home screen
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[10.5px] font-semibold text-white/85">
          <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-color)' }} />
          <span>25 Packs</span>
        </span>
      </div>

      {/* Big Preview at top */}
      <div className="liquid-glass-subtle flex flex-col items-center gap-3 rounded-[26px] p-5 text-center">
        <div
          className="relative h-28 w-28 overflow-hidden rounded-full border-2 border-white/40 transition-all duration-300"
          style={{
            boxShadow: `0 0 34px -4px ${previewPack.glowColor}, 0 12px 28px rgba(0,0,0,0.45)`,
          }}
        >
          <img
            src={previewSrc}
            alt={previewPack.name}
            className="h-full w-full rounded-full object-cover"
          />
        </div>

        <div>
          <p className="font-display glass-text-primary text-base font-bold leading-tight">
            {previewPack.name}
          </p>
          <p className="glass-text-muted mt-0.5 text-[11px]">
            {activePackId === selectedId && isAlreadyApplied
              ? 'Currently active icon'
              : 'Tap Apply Icon to use this pack'}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePickPhoto}
          className="hidden"
        />

        <div className="flex w-full max-w-[260px] flex-col gap-2">
          {selectedId === 'my-photo' && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary flex h-11 w-full items-center justify-center gap-2 rounded-full text-xs font-semibold"
            >
              <ImagePlus className="h-4 w-4" style={{ color: 'var(--accent-color)' }} />
              <span>{draftCustomPhoto ? 'Change Gallery Photo' : 'Pick Photo from Gallery'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleApply}
            className="accent-button flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition-transform active:scale-95"
          >
            {isAlreadyApplied && selectedId !== 'my-photo' ? (
              <>
                <Check className="h-4 w-4" />
                <span>Applied</span>
              </>
            ) : (
              <span>Apply Icon</span>
            )}
          </button>
        </div>

        {photoError && <p className="text-xs text-rose-400">{photoError}</p>}
        {appliedToast && (
          <p className="text-xs font-semibold" style={{ color: '#34d399' }}>
            {appliedToast}
          </p>
        )}

        <p className="glass-text-muted text-[11px] leading-snug">
          Icon may take a few seconds to change on home screen.
        </p>
      </div>

      {/* 25 Round Icon Packs Grid */}
      <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
        {APP_ICON_PACKS.map((pack) => {
          const isSelected = selectedId === pack.id;
          const isActive = activePackId === pack.id;
          const src = pack.id === 'my-photo' && draftCustomPhoto ? draftCustomPhoto : pack.image;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => handleSelectPack(pack.id)}
              aria-label={pack.name}
              aria-pressed={isSelected}
              className="flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-center transition-transform active:scale-90"
              style={{
                background: isSelected ? 'rgba(var(--accent-rgb), 0.16)' : 'transparent',
              }}
            >
              <div className="relative">
                <div
                  className="h-14 w-14 overflow-hidden rounded-full border-2 transition-all duration-200"
                  style={{
                    borderColor: isSelected ? pack.glowColor : 'rgba(255,255,255,0.22)',
                    boxShadow: isSelected
                      ? `0 0 16px ${pack.glowColor}`
                      : '0 4px 10px rgba(0,0,0,0.35)',
                  }}
                >
                  <img
                    src={src}
                    alt={pack.name}
                    className="h-full w-full rounded-full object-cover"
                    loading="lazy"
                  />
                </div>
                {isActive && (
                  <span
                    className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-black/40 bg-emerald-400 text-slate-950 shadow-md"
                    aria-label="Active icon"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </div>
              <span className="glass-text-primary line-clamp-2 text-[10px] font-semibold leading-tight">
                {pack.name.replace(' Glass', '')}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
