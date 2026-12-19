import type { Book } from '../types/book';
import { DEVICE_READER } from '../services/readingShelf';

const shared = {
  user_id: DEVICE_READER, author: 'Kin Editions', upload_date: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z', deleted_at: null, cover_thumbnail_path: null,
};
export const readingSamples: Book[] = [
  { ...shared, id: 'kin-sample-quiet-hours', title: 'The Quiet Hours', format: 'epub',
    description: 'Three small essays about seeing a city before it wakes.',
    file_path: '/reading-room/quiet-hours.epub', file_size_bytes: 3588, page_count: 3, tags: ['Essays'] },
  { ...shared, id: 'kin-sample-field-guide', title: 'A Field Guide to Looking', format: 'pdf',
    description: 'A pocket field guide to noticing shape, light, and negative space.',
    file_path: '/reading-room/field-guide.pdf', file_size_bytes: 5382, page_count: 4, tags: ['Field notes'] },
];
