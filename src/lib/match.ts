import type { CustomerRequest, Property } from '../types';
import { kindOf, parsePrice, parseSize } from './sheets';
import { foldTr, kindFromText } from './quickRequest';

const lower = (s: string) => s.toLocaleLowerCase('tr');

// Bir müşteri talebine uyan aktif ilanlar. Talepte boş bırakılan alan "fark etmez" demektir.
export function matchesRequest(p: Property, r: CustomerRequest): boolean {
  if (p.status !== 'Aktif' || r.status !== 'Açık') return false;
  if (r.deal && !lower(p.category).includes(lower(r.deal))) return false;
  // Cins boşsa nottan tahmin edilir ("altında dükkan olan satılık bina" → Bina)
  const kind = r.kind || kindFromText(r.note);
  if (kind && !kindMatches(p, kind)) return false;
  if (r.region && lower(p.region) !== lower(r.region)) return false;
  if (r.rooms && p.rooms && p.rooms.replace(/\s/g, '') !== r.rooms.replace(/\s/g, '')) return false;
  if (r.maxPrice && parsePrice(p.price) > r.maxPrice) return false;
  if (r.minSize && parseSize(p.size) < r.minSize) return false;
  return true;
}

// Bina: kategorisi Bina olanlar + başlığında "bina" geçenler ("binada daire" hariç)
function kindMatches(p: Property, kind: string): boolean {
  if (lower(kindOf(p.category)) === lower(kind)) return true;
  if (kind === 'Bina') return /\b(bina|binasi|apartman)\b/.test(foldTr(p.title)) && !/\bdaire/.test(foldTr(p.title));
  return false;
}

export const matchesFor = (r: CustomerRequest, properties: Property[]) => properties.filter((p) => matchesRequest(p, r));
export const requestsFor = (p: Property, requests: CustomerRequest[]) => requests.filter((r) => matchesRequest(p, r));
