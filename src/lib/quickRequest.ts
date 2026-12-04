// Hızlı talep: danışmanın yazdığı ya da WhatsApp'tan yapıştırdığı serbest metinden talep alanlarını çıkarır.
// Örn. "Ahmet Bey, Çiftlikköy'de 3+1 satılık daire, 5 milyona kadar, en az 120 m2"
// Yalnızca metinde bulunan alanlar döner; bulunamayan alan formda olduğu gibi kalır.

export interface QuickRequest {
  customer?: string;
  deal?: 'Satılık' | 'Kiralık';
  kind?: string;
  region?: string;
  rooms?: string;
  maxPrice?: string;
  minSize?: string;
  // Telefon numaraları çıkarılmış metin (not alanına yazılır)
  note: string;
}

// Türkçe büyük/küçük harf ve aksan farkını yok sayar: "ÇİFTLİKKÖY" = "ciftlikkoy"
export const foldTr = (s: string) =>
  s
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a');

const PHONE = /(?:\+?90[\s-]?)?\(?0?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g;

// Bölge adları ve o bölgeye bağlı bilinen mahalle/köy adları (katlanmış yazımla)
const REGION_WORDS: [string, string[]][] = [
  ['Çiftlikköy', ['ciftlikkoy', 'ciftlik koy', 'taskopru', 'siteler', 'mehmet akif', 'kabakli', 'burhaniye']],
  ['Altınova', ['altinova', 'kaytazdere', 'tavsanli', 'hersek', 'subasi', 'cavusciftligi', 'ayazma', 'tersaneler', 'karadere']],
  ['Çınarcık', ['cinarcik', 'koru', 'tesvikiye', 'esenkoy', 'kocadere', 'caliça', 'calica']],
  ['Termal', ['termal', 'gokcedere', 'yenimahalle termal']],
  ['Armutlu', ['armutlu', 'fistikli']],
  [
    'Merkez',
    ['yalova merkez', 'merkezde', 'merkeze', 'merkez', 'kadikoy', 'bahcelievler', 'samanli', 'ilyaskoy', 'gaziosmanpasa', 'gop', 'kazimiye',
      'dere mah', 'adnan menderes', 'ismetpasa', 'mustafa kemal', 'm.k.pasa', 'mk pasa', 'kirazli', 'ozden', 'sugoren', 'bagarasi', 'rustempasa', 'safran', 'paşakent', 'pasakent'],
  ],
];

// Sıra önemli: "altında dükkanı olan bina" binadır, "altında dükkan olan daire" dairedir, "apartman dairesi" dairedir
const KIND_RULES: [string, RegExp][] = [
  ['Bina', /\b(bina|binasi|komple apartman|butun apartman|apartman binasi)\b|\bapartman\b(?!.*\bdaire)/],
  ['Daire', /\b(daire|apartman|rezidans|residence|stud?yo)\b/],
  ['Dükkan / İşyeri', /\b(dukkan|isyeri|is yeri|magaza|ofis|depo|imalathane|hangar|plaza)\b/],
  ['Villa / Müstakil', /\b(villa|mustakil|dubleks|tripleks|yazlik|ciftlik evi|bahceli ev)\b/],
  ['Arsa', /\b(arsa|parsel|imarli)\b/],
  ['Tarla / Bahçe', /\b(tarla|zeytinlik|arazi|bag|meyve bahcesi)\b/],
];

// "5", "5,5", "4.500.000" → sayı
function num(s: string): number {
  const t = s.trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t.replace(',', '.'));
}

// Metindeki para tutarları (TL). m², oda ve telefon sayıları hariç.
function moneyValues(f: string): number[] {
  const out: number[] = [];
  // "4 milyon 500 bin", "4 milyon 500", "4,5 milyon", "4.5m", "4mn"
  // Tek başına "m" yalnızca bitişik yazılırsa milyon sayılır ("5m"); "denize 50 m" metredir
  const mil = /(\d+(?:[.,]\d+)?)(\s*(?:milyon|mn|mio)|m(?![a-z²2]))\s*(?:(\d{1,3})\s*(?:bin)?(?![a-z\d.,]))?/g;
  let m: RegExpExecArray | null;
  const used: [number, number][] = [];
  while ((m = mil.exec(f))) {
    if (m[2] === 'm' && num(m[1]) >= 100) continue;
    const v = num(m[1]) * 1_000_000 + (m[3] ? Number(m[3]) * 1000 : 0);
    if (v > 0) out.push(v);
    used.push([m.index, m.index + m[0].length]);
  }
  const free = (i: number) => !used.some(([a, b]) => i >= a && i < b);
  // "750 bin", "25 bin", "25k"
  const bin = /(\d+(?:[.,]\d+)?)\s*(?:bin|k)(?![a-z])/g;
  while ((m = bin.exec(f))) {
    if (!free(m.index)) continue;
    out.push(Math.round(num(m[1]) * 1000));
    used.push([m.index, m.index + m[0].length]);
  }
  // "4.500.000", "2500000 tl", "25.000 tl"
  const plain = /(\d{1,3}(?:\.\d{3})+|\d{4,})\s*(tl|₺|lira)?/g;
  while ((m = plain.exec(f))) {
    if (!free(m.index)) continue;
    const after = f.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (/^\s*(m2|m²|metre|mt|donum)/.test(after)) continue;
    const v = num(m[1]);
    if (v >= 1000) out.push(v);
  }
  return out;
}

// Serbest metinden yalnızca cins (talepte cins boşsa nottan tahmin için)
export function kindFromText(text: string): string {
  const f = ' ' + foldTr(text || '').replace(/[’'`]/g, ' ').replace(/\s+/g, ' ').replace(/bahce kati/g, 'daire') + ' ';
  for (const [kind, re] of KIND_RULES) if (re.test(f)) return kind;
  return '';
}

export function parseQuickRequest(text: string): QuickRequest {
  const note = text.replace(PHONE, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 400);
  const f = ' ' + foldTr(text.replace(PHONE, ' ')).replace(/[’'`]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const out: QuickRequest = { note };

  // İşlem
  if (/\b(kiralik|kira|kiraya|kiralamak|kiracı|kiraci)\b/.test(f)) out.deal = 'Kiralık';
  else if (/\b(satilik|satin al|almak|alici|alacak|yatirimlik)\b/.test(f)) out.deal = 'Satılık';

  // Cins: "bahçeli daire", "bahçe katı" daire sayılır
  const kf = f.replace(/bahce kati/g, 'daire');
  for (const [kind, re] of KIND_RULES) {
    if (re.test(kf)) {
      out.kind = kind;
      break;
    }
  }

  // Bölge: önce bölge adları, sonra mahalleler (ilk eşleşen)
  let best: { region: string; at: number } | null = null;
  for (const [region, words] of REGION_WORDS) {
    for (const w of words) {
      const re = new RegExp(`(^|[^a-z])${foldTr(w).replace(/[.]/g, '\\.')}(?![a-z]|i\\b)`);
      const hit = re.exec(f);
      if (hit && (!best || hit.index < best.at)) best = { region, at: hit.index };
    }
  }
  if (best) out.region = best.region;

  // Oda: "3+1", "3 + 1", "4+2", "3 oda"
  const r = f.match(/(\d)\s*\+\s*(\d)/) || f.match(/\b(\d)\s*(?:oda|odali)\b/);
  if (r) {
    const n = Number(r[1]);
    if (n >= 1 && n <= 9) out.rooms = n >= 5 ? '5+1' : `${n}+1`;
  }

  // En az m²: "120 m2", "120m²", "en az 100 metrekare", "2 dönüm"
  const sizes: number[] = [];
  const sre = /(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(m2|m²|metrekare|metre kare|mt2|metre|donum)\b/g;
  let s: RegExpExecArray | null;
  while ((s = sre.exec(f))) {
    const v = num(s[1]) * (s[2] === 'donum' ? 1000 : 1);
    if (v >= 10) sizes.push(Math.round(v));
  }
  if (sizes.length) out.minSize = String(Math.min(...sizes));

  // Bütçe: bulunan en büyük tutar ("3-4 milyon" → 4 milyon)
  const ranged = f.replace(/(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\s*(milyon|mn|bin)/g, '$2 $3');
  const money = moneyValues(ranged);
  if (money.length) out.maxPrice = String(Math.max(...money));

  // Müşteri: "Ahmet Bey", "Ayşe Hanım", "Mehmet abi"
  const c = text.match(/\b([A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+)?)\s+(Bey|Hanım|Hanim|bey|hanım|hanim|Abi|abi|Abla|abla)\b/);
  if (c) out.customer = `${c[1]} ${c[2].charAt(0).toLocaleUpperCase('tr')}${c[2].slice(1).replace('hanim', 'hanım')}`;

  return out;
}

// Ekranda "anladığım" satırı için kısa özet
export function quickSummary(q: QuickRequest): string[] {
  const money = q.maxPrice ? Number(q.maxPrice) : 0;
  return [
    q.customer,
    q.deal,
    q.kind,
    q.region,
    q.rooms,
    money ? `en çok ${money.toLocaleString('tr-TR')} TL` : '',
    q.minSize ? `en az ${Number(q.minSize).toLocaleString('tr-TR')} m²` : '',
  ].filter(Boolean) as string[];
}
