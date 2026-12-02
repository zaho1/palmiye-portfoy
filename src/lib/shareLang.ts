// Müşteriye gönderilen metnin İngilizce ve Arapça hâli (yabancı müşteriler için).
// Metin ilanın yapılandırılmış alanlarından kurulur (cins, oda, m², bölge, özellikler, fiyat);
// danışmanın Türkçe yazdığı başlık ve açıklama çevrilmez. Ada/parsel ve ofis içi bilgiler hiç girmez.
import type { Property } from '../types';
import { formatPhone, isRent, kindOf, parsePrice, parseSize } from './sheets';
import { nearbyLine } from './nearby';

export type ShareLang = 'tr' | 'en' | 'ar';
export const SHARE_LANGS: { id: ShareLang; label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
  { id: 'ar', label: 'العربية' },
];

export interface Rates {
  USD: number;
  EUR: number;
  date: string;
}

type Dict = Record<string, { en: string; ar: string }>;

const KINDS: Dict = {
  Daire: { en: 'Apartment', ar: 'شقة' },
  'Villa / Müstakil': { en: 'Villa / Detached house', ar: 'فيلا / منزل مستقل' },
  Arsa: { en: 'Land plot', ar: 'قطعة أرض' },
  'Tarla / Bahçe': { en: 'Farmland', ar: 'أرض زراعية' },
  'Dükkan / İşyeri': { en: 'Shop / Commercial property', ar: 'محل / عقار تجاري' },
  Bina: { en: 'Building', ar: 'مبنى' },
};

const FEATURES: Dict = {
  'Eşyalı': { en: 'Furnished', ar: 'مفروشة' },
  'Site içinde': { en: 'In a gated complex', ar: 'ضمن مجمع سكني' },
  Otopark: { en: 'Parking', ar: 'موقف سيارات' },
  'Asansör': { en: 'Elevator', ar: 'مصعد' },
  'Bahçeli': { en: 'Garden', ar: 'حديقة' },
  'Deniz manzaralı': { en: 'Sea view', ar: 'إطلالة على البحر' },
  Havuzlu: { en: 'Swimming pool', ar: 'مسبح' },
  'Krediye uygun': { en: 'Eligible for mortgage', ar: 'مناسب للتمويل العقاري' },
  'Takasa uygun': { en: 'Open to exchange', ar: 'قابل للمبادلة' },
  Takas: { en: 'Open to exchange', ar: 'قابل للمبادلة' },
  'Sıfır bina': { en: 'Brand-new building', ar: 'بناء جديد' },
  Balkon: { en: 'Balcony', ar: 'شرفة' },
};

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

function heatingOf(h: string): { en: string; ar: string } | null {
  const f = fold(h);
  if (!f || f === 'yok') return null;
  if (f.includes('yerden')) return { en: 'Underfloor heating', ar: 'تدفئة أرضية' };
  if (f.includes('kombi') || f.includes('doğalgaz')) return { en: 'Natural gas combi boiler', ar: 'تدفئة بالغاز الطبيعي (كومبي)' };
  if (f.includes('merkezi')) return { en: 'Central heating', ar: 'تدفئة مركزية' };
  if (f.includes('klima')) return { en: 'Air conditioning', ar: 'تكييف' };
  if (f.includes('soba')) return { en: 'Stove heating', ar: 'تدفئة بالمدفأة' };
  return null;
}

// Yalova ilçe adları (Arapça okunuşuyla)
const REGION_AR: Record<string, string> = {
  Merkez: 'مركز يالوفا',
  'Çiftlikköy': 'تشيفتليك كوي',
  'Altınova': 'ألتين أوفا',
  'Çınarcık': 'تشينارجك',
  Termal: 'ترمال',
  Armutlu: 'أرمتلو',
};

function place(p: Property, lang: 'en' | 'ar'): string {
  const region = p.region && p.region !== 'Belirtilmemiş' ? p.region : '';
  if (lang === 'ar') {
    const r = region ? REGION_AR[region] ?? region : '';
    return [p.neighborhood, r && r !== 'مركز يالوفا' ? r : '', 'يالوفا'].filter(Boolean).join('، ');
  }
  return [p.neighborhood, region && region !== 'Merkez' ? region : '', 'Yalova'].filter(Boolean).join(', ');
}

// +90 ile uluslararası numara; yurt dışındaki müşteri doğrudan arayabilsin
function intlPhone(phone: string): string {
  const d = phone.replace(/[^0-9]/g, '').replace(/^90/, '').replace(/^0/, '');
  if (d.length !== 10) return formatPhone(phone);
  return `+90 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}
const waDigits = (phone: string) => {
  const d = phone.replace(/[^0-9]/g, '').replace(/^90/, '').replace(/^0/, '');
  return d.length === 10 ? `90${d}` : '';
};

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const roundTo = (n: number) => (n >= 100_000 ? Math.round(n / 1000) * 1000 : n >= 10_000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10);

function priceLine(p: Property, lang: 'en' | 'ar', rates?: Rates | null): string {
  const tl = parsePrice(p.price);
  if (!tl) return lang === 'ar' ? 'السعر: عند الطلب' : 'Price: on request';
  const rent = isRent(p);
  const fx = rates && rates.USD > 0 && rates.EUR > 0 ? ` (≈ ${fmt(roundTo(tl / rates.USD))} USD / ${fmt(roundTo(tl / rates.EUR))} EUR)` : '';
  if (lang === 'ar') return `السعر: ${fmt(tl)} ليرة تركية${rent ? ' شهرياً' : ''}${fx}`;
  return `Price: ${fmt(tl)} TRY${rent ? ' per month' : ''}${fx}`;
}

export function foreignShareText(p: Property, lang: 'en' | 'ar', rates?: Rates | null, withContact = true): string {
  const kind = KINDS[kindOf(p.category)];
  const rent = isRent(p);
  const size = parseSize(p.size);
  const age = String(p.buildingAge || '').trim();
  const heat = heatingOf(p.heating || '');
  const feats = Array.from(new Set(p.features.map((f: string) => FEATURES[f.trim()]).filter((x): x is { en: string; ar: string } => !!x).map((x) => x[lang])));
  const phone = p.agentPhone ? intlPhone(p.agentPhone) : '';
  const wa = p.agentPhone ? waDigits(p.agentPhone) : '';
  const maps = p.lat !== undefined && p.lng !== undefined ? `https://maps.google.com/?q=${p.lat},${p.lng}` : '';

  if (lang === 'ar') {
    const title = [kind?.ar ?? 'عقار', p.rooms, rent ? 'للإيجار' : 'للبيع', 'في', place(p, 'ar')].filter(Boolean).join(' ');
    const ageText = /^\d+$/.test(age) ? (age === '0' ? 'بناء جديد' : `عمر البناء: ${age} ${Number(age) >= 3 && Number(age) <= 10 ? 'سنوات' : 'سنة'}`) : '';
    return [
      title,
      [size ? `المساحة: ${fmt(size)} م²` : '', p.rooms ? `الغرف: ${p.rooms}` : '', ageText].filter(Boolean).join(' · '),
      heat ? `التدفئة: ${heat.ar}` : '',
      feats.length ? `المميزات: ${feats.join('، ')}` : '',
      nearbyLine(p.nearby, 'ar'),
      priceLine(p, 'ar', rates),
      '',
      withContact ? `للتواصل: ${p.agentName}${phone ? ` · ${phone}` : ''}` : '',
      withContact && wa ? `واتساب: https://wa.me/${wa}` : '',
      maps ? `الموقع: ${maps}` : '',
      p.siteUrl ? `صور وتفاصيل إضافية (باللغة التركية): ${p.siteUrl}` : '',
    ]
      .filter((l, i) => l !== '' || i === 6)
      .join('\n');
  }

  const title = `${[p.rooms, kind?.en ?? 'Property'].filter(Boolean).join(' ')} ${rent ? 'for rent' : 'for sale'} in ${place(p, 'en')}`;
  const ageText = /^\d+$/.test(age) ? (age === '0' ? 'New building' : `Building age: ${age} years`) : '';
  return [
    title,
    [size ? `Area: ${fmt(size)} m²` : '', p.rooms ? `Rooms: ${p.rooms}` : '', ageText].filter(Boolean).join(' · '),
    heat ? `Heating: ${heat.en}` : '',
    feats.length ? `Features: ${feats.join(', ')}` : '',
    nearbyLine(p.nearby, 'en'),
    priceLine(p, 'en', rates),
    '',
    withContact ? `Contact: ${p.agentName}${phone ? ` · ${phone}` : ''}` : '',
    withContact && wa ? `WhatsApp: https://wa.me/${wa}` : '',
    maps ? `Location: ${maps}` : '',
    p.siteUrl ? `More photos and details (in Turkish): ${p.siteUrl}` : '',
  ]
    .filter((l, i) => l !== '' || i === 6)
    .join('\n');
}

export const FOREIGN_SIGNATURE: Record<'en' | 'ar', string> = {
  en: 'Palmiye Yatırım · Real estate in Yalova, Türkiye',
  ar: 'Palmiye Yatırım · عقارات في يالوفا، تركيا',
};
export const FOREIGN_HEADER: Record<'en' | 'ar', string> = {
  en: 'Palmiye Yatırım · Properties selected for you',
  ar: 'Palmiye Yatırım · عقارات مختارة لك',
};

// Güncel TCMB kuru (/api/kur). Alınamazsa null; metin döviz karşılığı olmadan gider.
// Uygulama günlerce açık kalabildiği için 30 dakikadan eski kur yeniden alınır (TCMB kuru iş günleri güncellenir).
let ratesCache: Promise<Rates | null> | null = null;
let ratesAt = 0;
export function loadRates(): Promise<Rates | null> {
  if (ratesCache && Date.now() - ratesAt > 30 * 60_000) ratesCache = null;
  if (!ratesCache) {
    ratesAt = Date.now();
    ratesCache = fetch('/api/kur')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && j.USD > 0 && j.EUR > 0 ? (j as Rates) : null))
      .catch(() => null)
      .then((x) => {
        if (!x) ratesCache = null; // bir sonraki açılışta tekrar denensin
        return x;
      });
  }
  return ratesCache;
}
