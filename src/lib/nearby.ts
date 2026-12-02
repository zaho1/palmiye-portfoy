// İlanın çevresi: Sheet'teki "Çevre" sütunu ("deniz:400|okul:650|market:300|eczane:500|hastane:2100").
// Değerler kuş uçuşu metredir, OpenStreetMap'ten otomatik hesaplanır (bkz. api/cevre.js). "-" = yakında bir şey bulunamadı.
export type NearbyKey = 'deniz' | 'okul' | 'market' | 'eczane' | 'hastane';
export type Nearby = Partial<Record<NearbyKey, number>>;
type Lang = 'tr' | 'en' | 'ar';

const ORDER: NearbyKey[] = ['deniz', 'okul', 'market', 'eczane', 'hastane'];
const LABELS: Record<NearbyKey, Record<Lang, string>> = {
  deniz: { tr: 'Denize', en: 'Sea', ar: 'البحر' },
  okul: { tr: 'Okula', en: 'School', ar: 'مدرسة' },
  market: { tr: 'Markete', en: 'Supermarket', ar: 'سوبرماركت' },
  eczane: { tr: 'Eczaneye', en: 'Pharmacy', ar: 'صيدلية' },
  hastane: { tr: 'Hastaneye', en: 'Hospital', ar: 'مستشفى' },
};
const HEAD: Record<Lang, string> = {
  tr: 'Yakın çevre (kuş uçuşu)',
  en: 'Nearby (straight-line distance)',
  ar: 'المسافات القريبة (خط مستقيم)',
};

export function parseNearby(raw?: string): Nearby {
  const out: Nearby = {};
  String(raw || '')
    .split('|')
    .forEach((part) => {
      const [k, v] = part.split(':');
      const n = Number(v);
      if ((ORDER as string[]).includes(k) && n > 0) out[k as NearbyKey] = n;
    });
  return out;
}

function meters(m: number, lang: Lang): string {
  if (m < 1000) return lang === 'ar' ? `${m} م` : `${m} m`;
  const km = (Math.round(m / 100) / 10).toFixed(1);
  if (lang === 'tr') return `${km.replace('.', ',')} km`;
  return lang === 'ar' ? `${km} كم` : `${km} km`;
}

// "Denize 400 m · Okula 650 m · ..." (boşsa '')
export function nearbyParts(n: Nearby, lang: Lang): string[] {
  return ORDER.filter((k) => n[k]).map((k) => `${LABELS[k][lang]} ${meters(n[k] as number, lang)}`);
}

export function nearbyLine(raw: string | undefined, lang: Lang): string {
  const parts = nearbyParts(parseNearby(raw), lang);
  return parts.length ? `${HEAD[lang]}: ${parts.join(' · ')}` : '';
}
