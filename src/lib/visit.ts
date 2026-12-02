// Gösterim randevusu: Google Takvim bağlantısı ve telefon takvimi (.ics) dosyası.
// Türkiye saati yıl boyu UTC+3 (yaz saati yok), bu yüzden UTC'ye çevirmek için 3 saat çıkarmak yeterli.
import type { Property } from '../types';
import { formatPrice } from './sheets';

export interface Visit {
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
  minutes: number;
  customer: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

function utcStamp(date: string, time: string, addMinutes = 0): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h - 3, mi + addMinutes));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`;
}

export function visitTitle(p: Property, v: Visit) {
  return `Gösterim: ${p.id}${v.customer.trim() ? ` · ${v.customer.trim()}` : ''}`;
}

function visitDetails(p: Property) {
  return [
    p.title,
    `${p.category} · ${formatPrice(p.price)}`,
    `Danışman: ${p.agentName}`,
    `${window.location.origin}/#/ilan/${encodeURIComponent(p.id)}`,
  ].join('\n');
}

function visitLocation(p: Property) {
  if (p.lat !== undefined && p.lng !== undefined) return `${p.lat},${p.lng}`;
  return [p.neighborhood, p.region !== 'Belirtilmemiş' ? p.region : '', 'Yalova'].filter(Boolean).join(', ');
}

export function googleCalendarUrl(p: Property, v: Visit) {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: visitTitle(p, v),
    dates: `${utcStamp(v.date, v.time)}/${utcStamp(v.date, v.time, v.minutes)}`,
    details: visitDetails(p),
    location: visitLocation(p),
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

// iPhone/Android takvimine eklenecek dosya; 1 saat önce hatırlatma içerir
export function downloadIcs(p: Property, v: Visit) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Palmiye Portfoy//TR',
    'BEGIN:VEVENT',
    `UID:${p.id}-${v.date}-${v.time.replace(':', '')}@palmiye-portfoy`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${utcStamp(v.date, v.time)}`,
    `DTEND:${utcStamp(v.date, v.time, v.minutes)}`,
    `SUMMARY:${icsText(visitTitle(p, v))}`,
    `DESCRIPTION:${icsText(visitDetails(p))}`,
    `LOCATION:${icsText(visitLocation(p))}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT60M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(visitTitle(p, v))}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gosterim-${p.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Varsayılan: yarın 11:00, 1 saat
export function defaultVisit(): Visit {
  const t = new Date(Date.now() + 86_400_000);
  return { date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`, time: '11:00', minutes: 60, customer: '' };
}

// "2026-12-17" → kaç gün kaldı (bugün 0, geçmişse negatif)
export function daysUntil(iso: string): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/) || iso.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (!m) return null;
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const target = Date.UTC(Number(y), Number(mo) - 1, Number(d));
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}
