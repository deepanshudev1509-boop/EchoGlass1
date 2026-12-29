import { CATEGORY_COVERS } from '../config';
import type { CatalogSection, Playlist, SectionKey, Song } from '../types';

const makeSong = (
  id: string,
  title: string,
  artist: string,
  section: SectionKey,
  duration: number,
  plays: string
): Song => ({
  id,
  title,
  artist,
  section,
  duration,
  thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  fallbackCover: CATEGORY_COVERS[section],
  plays,
});

export const CATALOG_SECTIONS: CatalogSection[] = [
  {
    key: 'trending',
    title: 'Trending Now',
    subtitle: 'Most replayed tracks across India and worldwide',
    songs: [
      makeSong('eVli-tstM5E', 'Espresso', 'Sabrina Carpenter', 'trending', 175, '628M'),
      makeSong('W8a4sUabCUo', 'Tauba Tauba', 'Karan Aujla', 'trending', 207, '312M'),
      makeSong('BddP6PYo2gs', 'Kesariya', 'Arijit Singh', 'trending', 268, '540M'),
      makeSong('jWQx2f-CErU', 'Softly', 'Karan Aujla, Ikky', 'trending', 155, '248M'),
      makeSong('RLzC55ai0eo', 'Heeriye', 'Jasleen Royal, Arijit Singh', 'trending', 194, '415M'),
      makeSong('VPRjCeoBqrI', 'Die With A Smile', 'Lady Gaga, Bruno Mars', 'trending', 251, '489M'),
    ],
  },
  {
    key: 'bollywood',
    title: 'Bollywood Hits',
    subtitle: 'Modern anthems and timeless Hindi favorites',
    songs: [
      makeSong('Umqb9KENgmk', 'Tum Hi Ho', 'Arijit Singh', 'bollywood', 262, '710M'),
      makeSong('sK7riqg2mr4', 'Apna Bana Le', 'Arijit Singh, Sachin-Jigar', 'bollywood', 261, '390M'),
      makeSong('Jkj36B1C8aY', 'Chaleya', 'Arijit Singh, Shilpa Rao', 'bollywood', 200, '462M'),
      makeSong('k4yXQkG2s1E', 'Kala Chashma', 'Badshah, Neha Kakkar', 'bollywood', 187, '920M'),
      makeSong('0WtRNGubWGA', 'O Maahi', 'Arijit Singh, Pritam', 'bollywood', 233, '285M'),
      makeSong('gvyUuxdRdR4', 'Raataan Lambiyan', 'Jubin Nautiyal, Asees Kaur', 'bollywood', 230, '680M'),
    ],
  },
  {
    key: 'haryanvi',
    title: 'Haryanvi Hits',
    subtitle: 'High-energy Desi basslines and viral anthems',
    songs: [
      makeSong('w5VF_r5X9mU', '52 Gaj Ka Daman', 'Renuka Panwar', 'haryanvi', 192, '1.6B'),
      makeSong('9iIX4PBplAY', 'Bahu Kale Ki', 'Gajender Phogat, Anu Kadyan', 'haryanvi', 228, '540M'),
      makeSong('zWEOx7TSM6I', 'Dada Lakhmi', 'Masoom Sharma', 'haryanvi', 204, '195M'),
      makeSong('gO4q0b5A3gE', 'Teri Aakhya Ka Yo Kajal', 'DC Madana, Sapna Choudhary', 'haryanvi', 246, '490M'),
      makeSong('vK2xM9gN3Ls', 'Gypsy (Balam Thanedar)', 'GD Kaur', 'haryanvi', 178, '610M'),
      makeSong('C6jF8Q2b0mY', 'Loot Liya', 'Khasa Aala Chahar', 'haryanvi', 196, '142M'),
    ],
  },
  {
    key: 'punjabi',
    title: 'Punjabi Hits',
    subtitle: 'Fresh drops from Chandigarh to Toronto',
    songs: [
      makeSong('G0Hx6uN2AJE', '295', 'Sidhu Moose Wala', 'punjabi', 270, '590M'),
      makeSong('cl0a3i2wFcc', 'Excuses', 'AP Dhillon, Gurinder Gill', 'punjabi', 176, '430M'),
      makeSong('6d5SS0gS5bU', 'Brown Munde', 'AP Dhillon, Shinda Kahlon', 'punjabi', 267, '640M'),
      makeSong('hHuG7FIKgtc', 'Lover', 'Diljit Dosanjh', 'punjabi', 190, '215M'),
      makeSong('4tywp83zkmk', 'Cheques', 'Shubh', 'punjabi', 184, '295M'),
      makeSong('H3wL4b1z4rM', 'Obsessed', 'Riar Saab, Abhijay Sharma', 'punjabi', 191, '310M'),
    ],
  },
  {
    key: 'english',
    title: 'English Hits',
    subtitle: 'Global pop, late-night R&B, and chart leaders',
    songs: [
      makeSong('4NRXx6U8ABQ', 'Blinding Lights', 'The Weeknd', 'english', 200, '890M'),
      makeSong('H5v3kku4y6Q', 'As It Was', 'Harry Styles', 'english', 167, '780M'),
      makeSong('dT2owtxkU8k', 'Starboy', 'The Weeknd, Daft Punk', 'english', 230, '2.4B'),
      makeSong('JGwWNGJdvx8', 'Shape of You', 'Ed Sheeran', 'english', 233, '6.3B'),
      makeSong('fHI8X4OXluQ', 'Flowers', 'Miley Cyrus', 'english', 200, '840M'),
      makeSong('kPa7bsKwL-c', 'Cruel Summer', 'Taylor Swift', 'english', 178, '510M'),
    ],
  },
];

export const ALL_CATALOG_SONGS: Song[] = CATALOG_SECTIONS.flatMap((section) => section.songs);

export const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-night-drive',
    name: 'Late Night Drives',
    description: 'Smooth basslines and moody vocals after midnight.',
    songIds: ['4NRXx6U8ABQ', 'cl0a3i2wFcc', 'sK7riqg2mr4', 'jWQx2f-CErU'],
    createdAt: Date.now() - 86400000 * 6,
  },
  {
    id: 'pl-highway-bass',
    name: 'Highway Energy',
    description: 'High-tempo Haryanvi, Punjabi, and Bollywood favorites.',
    songIds: ['w5VF_r5X9mU', 'W8a4sUabCUo', 'G0Hx6uN2AJE', 'k4yXQkG2s1E'],
    createdAt: Date.now() - 86400000 * 2,
  },
];

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
