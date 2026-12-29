import { Heart, Loader2, Palette, Pause, Play, Plus } from 'lucide-react';
import { CATALOG_SECTIONS, formatTime } from '../data/catalog';
import { MOOD_PLAYLISTS } from '../data/moods';
import type { CatalogSection, GreetingStyle, MoodPlaylist, SectionKey, Song } from '../types';
import { buildGreeting } from '../utils/greeting';
import { Artwork } from './Artwork';
import { GlassLogo } from './GlassLogo';

interface HomeScreenProps {
  sections?: CatalogSection[];
  isLoadingSections?: boolean;
  currentSong: Song | null;
  isPlaying: boolean;
  likedSongIds: string[];
  recentSongs: Song[];
  userName?: string;
  profilePhoto?: string | null;
  greetingStyle?: GreetingStyle;
  transitionClass?: string;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  onOpenSearchCategory: (query: string) => void;
  onOpenMood: (mood: MoodPlaylist) => void;
  onOpenCustomize: () => void;
}

export function HomeScreen({
  sections = CATALOG_SECTIONS,
  isLoadingSections = false,
  currentSong,
  isPlaying,
  likedSongIds,
  recentSongs,
  userName = '',
  profilePhoto = null,
  greetingStyle = 'classic',
  transitionClass = 'animate-fade-in',
  onPlaySong,
  onToggleLike,
  onOpenPlaylistPicker,
  onOpenSearchCategory,
  onOpenMood,
  onOpenCustomize,
}: HomeScreenProps) {
  const trending = sections[0] ?? CATALOG_SECTIONS[0];
  const featured = trending.songs[1] ?? trending.songs[0] ?? CATALOG_SECTIONS[0].songs[0];
  const isFeaturedActive = currentSong?.id === featured.id;
  const isFeaturedLiked = likedSongIds.includes(featured.id);

  // Jump Back In shows the user's top recent tracks, falling back to curated picks before first play
  const jumpBackInSongs =
    recentSongs.length > 0 ? recentSongs.slice(0, 6) : trending.songs.slice(0, 6);

  const greeting = buildGreeting(greetingStyle, userName);

  return (
    <div className={`${transitionClass} space-y-7 pb-4`}>
      {/* Compact brand header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div className="flex min-w-0 items-center gap-3">
          {profilePhoto ? (
            <img
              src={profilePhoto}
              alt="Profile"
              className="h-10 w-10 shrink-0 rounded-full border border-white/40 object-cover shadow-md"
              style={{ boxShadow: '0 0 14px -2px var(--logo-glow-color, var(--accent-color))' }}
            />
          ) : (
            <GlassLogo size={40} isPlaying={isPlaying} />
          )}
          <div className="min-w-0">
            <h1 className="font-display glass-text-primary truncate text-[21px] font-bold leading-tight tracking-tight">
              EchoGlass
            </h1>
            <p className="glass-text-muted truncate text-xs">{greeting}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isLoadingSections && (
            <Loader2
              className="h-4 w-4 animate-spin"
              style={{ color: 'var(--accent-color)' }}
              aria-label="Refreshing Home songs from YouTube"
            />
          )}
          <button
            type="button"
            onClick={onOpenCustomize}
            className="liquid-glass-button glass-text-primary flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
          >
            <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-color)' }} />
            <span>Customize</span>
          </button>
        </div>
      </header>

      {/* Recently Played horizontal row (shown at top when user has history) */}
      {recentSongs.length > 0 && (
        <section aria-label="Recently Played" className="space-y-3">
          <div className="flex items-end justify-between px-0.5">
            <div>
              <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                Recently Played
              </h2>
              <p className="glass-text-muted text-xs tabular-nums">
                {recentSongs.length} saved in history
              </p>
            </div>
          </div>

          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {recentSongs.slice(0, 12).map((song) => {
              const isActive = currentSong?.id === song.id;
              return (
                <button
                  key={`recent-${song.id}`}
                  type="button"
                  onClick={() => onPlaySong(song, recentSongs)}
                  className="liquid-glass group flex w-[112px] shrink-0 flex-col rounded-[22px] p-2 text-left transition-transform active:scale-95"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-[16px]">
                    <Artwork
                      src={song.thumbnail}
                      fallbackSrc={song.fallbackCover}
                      alt={song.title}
                      className="h-full w-full"
                    />
                    {isActive && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current text-white" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                        )}
                      </div>
                    )}
                  </div>
                  <p
                    className="mt-2 truncate px-0.5 text-xs font-semibold"
                    style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                  >
                    {song.title}
                  </p>
                  <p className="glass-text-muted truncate px-0.5 text-[11px]">{song.artist}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Jump Back In compact 2-column quick picks */}
      <section aria-label="Jump Back In" className="space-y-3">
        <div className="px-0.5">
          <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
            Jump Back In
          </h2>
          <p className="glass-text-muted text-xs">
            {recentSongs.length > 0 ? 'Pick up right where you left off' : 'Quick tracks to start listening'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {jumpBackInSongs.map((song) => {
            const isActive = currentSong?.id === song.id;
            return (
              <button
                key={`jump-${song.id}`}
                type="button"
                onClick={() => onPlaySong(song, jumpBackInSongs)}
                className="liquid-glass flex items-center gap-2.5 overflow-hidden rounded-[20px] p-1.5 pr-3 text-left transition-transform active:scale-[0.97]"
              >
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="h-12 w-12 shrink-0 rounded-[14px]"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-semibold leading-tight"
                    style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                  >
                    {song.title}
                  </p>
                  <p className="glass-text-muted mt-0.5 truncate text-[11px]">{song.artist}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured spotlight card */}
      <section aria-label="Featured song">
        <div className="liquid-glass relative overflow-hidden rounded-[30px] p-4">
          <button
            type="button"
            onClick={() => onPlaySong(featured, trending.songs)}
            className="group flex w-full items-center gap-4 text-left focus-visible:outline-none"
          >
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[22px] shadow-xl">
              <Artwork
                src={featured.thumbnail}
                fallbackSrc={featured.fallbackCover}
                alt={featured.title}
                className="h-full w-full"
                imgClassName="transition-transform duration-500 group-hover:scale-105"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-medium" style={{ color: 'var(--accent-color)' }}>
                Featured today
              </p>
              <h2 className="font-display glass-text-primary truncate text-xl font-bold leading-tight">
                {featured.title}
              </h2>
              <p className="glass-text-secondary mt-0.5 truncate text-sm">{featured.artist}</p>
              <p className="glass-text-muted mt-1.5 text-xs tabular-nums">
                {featured.plays} plays <span aria-hidden="true">·</span> {formatTime(featured.duration)}
              </p>
            </div>
          </button>

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlaySong(featured, trending.songs)}
              className="accent-button flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold"
            >
              {isFeaturedActive && isPlaying ? (
                <>
                  <Pause className="h-4 w-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play now</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onToggleLike(featured)}
              aria-label={isFeaturedLiked ? 'Unlike song' : 'Like song'}
              className="liquid-glass-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              <Heart
                className="h-[19px] w-[19px] transition-colors"
                style={{
                  color: isFeaturedLiked ? 'var(--accent-color)' : 'var(--text-primary)',
                  fill: isFeaturedLiked ? 'var(--accent-color)' : 'none',
                }}
              />
            </button>
            <button
              type="button"
              onClick={() => onOpenPlaylistPicker(featured)}
              aria-label="Add to playlist"
              className="liquid-glass-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full glass-text-primary"
            >
              <Plus className="h-[19px] w-[19px]" />
            </button>
          </div>
        </div>
      </section>

      {/* Mood Playlists section */}
      <section aria-label="Mood playlists" className="space-y-3">
        <div className="px-0.5">
          <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
            Moods
          </h2>
          <p className="glass-text-muted text-xs">Curated mixes for how you feel right now</p>
        </div>

        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {MOOD_PLAYLISTS.map((mood) => (
            <button
              key={mood.key}
              type="button"
              onClick={() => onOpenMood(mood)}
              className="group relative flex h-24 w-[132px] shrink-0 flex-col justify-end overflow-hidden rounded-[24px] border border-white/20 p-3.5 text-left shadow-lg transition-transform active:scale-95"
              style={{ background: mood.gradient }}
            >
              <img
                src={mood.cover}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 transition-transform duration-500 group-hover:scale-110"
              />
              <div className="relative z-10">
                <p className="font-display text-base font-bold leading-tight text-white">
                  {mood.title}
                </p>
                <p className="mt-0.5 text-[11px] text-white/75 tabular-nums">
                  {mood.songIds.length} songs
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Curated regional & global sections */}
      {sections.map((section) => {
        const quickQuery: Record<SectionKey, string> = {
          trending: 'Trending',
          bollywood: 'Bollywood',
          haryanvi: 'Haryanvi',
          punjabi: 'Punjabi',
          english: 'English',
        };

        return (
          <section key={section.key} aria-label={section.title} className="space-y-3">
            <div className="flex items-end justify-between gap-2 px-0.5">
              <div>
                <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                  {section.title}
                </h2>
                <p className="glass-text-muted text-xs">{section.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSearchCategory(quickQuery[section.key])}
                className="glass-text-secondary shrink-0 py-1 text-xs font-medium opacity-80 transition-opacity hover:opacity-100"
              >
                See all
              </button>
            </div>

            <div className="no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1">
              {section.songs.map((song) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div
                    key={song.id}
                    className="liquid-glass group flex w-[152px] shrink-0 flex-col rounded-[26px] p-2.5 transition-transform duration-200 active:scale-[0.97]"
                  >
                    <button
                      type="button"
                      onClick={() => onPlaySong(song, section.songs)}
                      className="text-left focus-visible:outline-none"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-[20px]">
                        <Artwork
                          src={song.thumbnail}
                          fallbackSrc={song.fallbackCover}
                          alt={song.title}
                          className="h-full w-full"
                          imgClassName="transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                        <span
                          className="absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-full shadow-lg backdrop-blur-md transition-transform duration-200 group-hover:scale-105"
                          style={{
                            backgroundColor: isActive ? 'var(--accent-color)' : 'rgba(15, 23, 42, 0.58)',
                            color: isActive ? '#061016' : '#ffffff',
                            border: '1px solid rgba(255,255,255,0.28)',
                          }}
                        >
                          {isActive && isPlaying ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          )}
                        </span>
                      </div>

                      <div className="mt-2.5 px-1 pb-0.5">
                        <p
                          className="truncate text-[13.5px] font-semibold leading-snug"
                          style={{
                            color: isActive ? 'var(--accent-color)' : 'var(--text-primary)',
                          }}
                        >
                          {song.title}
                        </p>
                        <p className="glass-text-secondary mt-0.5 truncate text-xs">
                          {song.artist}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
