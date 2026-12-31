import type { AppIconPackId } from '../types';

export interface AppIconPack {
  id: AppIconPackId;
  name: string;
  image: string;
  glowColor: string;
}

export const APP_ICON_PACKS: AppIconPack[] = [
  { id: 'classic-blue', name: 'Classic Blue Glass', image: '/app-icons/classic-blue.png', glowColor: '#2563eb' },
  { id: 'neon-gaming', name: 'Neon Gaming', image: '/app-icons/neon-gaming.png', glowColor: '#c026d3' },
  { id: 'golden-royal', name: 'Golden Royal', image: '/app-icons/golden-royal.png', glowColor: '#f59e0b' },
  { id: 'pink-dream', name: 'Pink Dream', image: '/app-icons/pink-dream.png', glowColor: '#ec4899' },
  { id: 'purple-galaxy', name: 'Purple Galaxy', image: '/app-icons/purple-galaxy.png', glowColor: '#a855f7' },
  { id: 'green-forest', name: 'Green Forest', image: '/app-icons/green-forest.png', glowColor: '#22c55e' },
  { id: 'red-fire', name: 'Red Fire', image: '/app-icons/red-fire.png', glowColor: '#ef4444' },
  { id: 'orange-sunset', name: 'Orange Sunset', image: '/app-icons/orange-sunset.png', glowColor: '#f97316' },
  { id: 'cyan-ice', name: 'Cyan Ice', image: '/app-icons/cyan-ice.png', glowColor: '#06b6d4' },
  { id: 'black-amoled', name: 'Black AMOLED', image: '/app-icons/black-amoled.png', glowColor: '#64748b' },
  { id: 'white-minimal', name: 'White Minimal', image: '/app-icons/white-minimal.png', glowColor: '#e2e8f0' },
  { id: 'rainbow-party', name: 'Rainbow Party', image: '/app-icons/rainbow-party.png', glowColor: '#f472b6' },
  { id: 'music-note', name: 'Music Note', image: '/app-icons/music-note.png', glowColor: '#3b82f6' },
  { id: 'headphone', name: 'Headphone', image: '/app-icons/headphone.png', glowColor: '#38bdf8' },
  { id: 'vinyl-disc', name: 'Vinyl Disc', image: '/app-icons/vinyl-disc.png', glowColor: '#60a5fa' },
  { id: 'cassette', name: 'Cassette', image: '/app-icons/cassette.png', glowColor: '#818cf8' },
  { id: 'guitar', name: 'Guitar', image: '/app-icons/guitar.png', glowColor: '#38bdf8' },
  { id: 'mic', name: 'Mic', image: '/app-icons/mic.png', glowColor: '#8b5cf6' },
  { id: 'dj-disc', name: 'DJ Disc', image: '/app-icons/dj-disc.png', glowColor: '#a855f7' },
  { id: 'heart-music', name: 'Heart Music', image: '/app-icons/heart-music.png', glowColor: '#f43f5e' },
  { id: 'star-glow', name: 'Star Glow', image: '/app-icons/star-glow.png', glowColor: '#60a5fa' },
  { id: 'crown-royal', name: 'Crown Royal', image: '/app-icons/crown-royal.png', glowColor: '#fbbf24' },
  { id: 'diamond', name: 'Diamond', image: '/app-icons/diamond.png', glowColor: '#67e8f9' },
  { id: 'flame', name: 'Flame', image: '/app-icons/flame.png', glowColor: '#fb923c' },
  { id: 'my-photo', name: 'My Photo', image: '/app-icons/my-photo.png', glowColor: '#8b5cf6' },
];

export function getAppIconPack(id: AppIconPackId): AppIconPack {
  return APP_ICON_PACKS.find((p) => p.id === id) ?? APP_ICON_PACKS[0];
}

export function resolveActiveAppIconUrl(
  packId: AppIconPackId,
  customAppIcon?: string | null
): string {
  if (packId === 'my-photo' && customAppIcon) {
    return customAppIcon;
  }
  return getAppIconPack(packId).image;
}
