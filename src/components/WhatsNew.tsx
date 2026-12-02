import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';

/**
 * Güncelleme notu: yeni bir sürümden sonra uygulamayı açan herkese bir kez gösterilir.
 * Yeni not için NOTE_KEY'i değiştirip maddeleri güncellemek yeter.
 * Uygulamayı ilk kez açan (tanıtımı henüz görmemiş) kişiye gösterilmez; ona tanıtım yeter.
 */

const NOTE_KEY = 'palmiye_yenilik_2026-12-02c';
const ONBOARD_KEY = 'palmiye_onboarded_v1';

const TITLE = 'Yenilikler: yabancı dilde gönderim, döviz ve çevre bilgisi';
const POINTS: string[] = [
  'Müşteriye gönder\'de dil seçimi: Türkçe, English, العربية. Yabancı dildeki metin ilanın bilgilerinden hazırlanıyor, fotoğraflar yine birlikte gidiyor. Son seçtiğin dil hatırlanıyor.',
  'Yabancı dildeki metinde fiyatın yanında güncel TCMB kuruyla yaklaşık dolar ve euro karşılığı yazıyor; telefonun +90\'lı, WhatsApp linkiyle gidiyor.',
  'İlan sayfasında fiyatın altında güncel kurla dolar ve euro karşılığı görünüyor. Kur her gün TCMB\'den otomatik alınıyor.',
  'Yakın çevre: konumu işaretli ilanlarda denize, okula, markete, eczaneye ve hastaneye kuş uçuşu mesafe kendiliğinden hesaplanıyor. İlan sayfasında ve müşteriye giden metinde (3 dilde) görünüyor. Konumu olmayan ilanda "Konum"dan işaretlemen yeterli.',
  'İlan sayfasında "Gösterim planla": tarih ve saati seç, Google Takvim\'e ya da telefon takvimine ekle; 1 saat önce hatırlatıyor.',
  'Mal sahibi yetki belgesinin bitmesine 15 gün kala sabah bildiriminde hatırlatma geliyor; ilan sayfasında kaç gün kaldığı görünüyor.',
];

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return '1';
  }
};
const write = (key: string) => {
  try {
    localStorage.setItem(key, '1');
  } catch {
    /* önemsiz */
  }
};

export default function WhatsNew() {
  const [open, setOpen] = useState(() => {
    if (read(NOTE_KEY) === '1') return false;
    if (read(ONBOARD_KEY) !== '1') {
      write(NOTE_KEY);
      return false;
    }
    return true;
  });

  if (!open) return null;
  const close = () => {
    write(NOTE_KEY);
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 flex items-end sm:items-center justify-center no-print" role="dialog" aria-modal="true" aria-label="Yenilikler">
      <div className="w-full sm:max-w-[520px] bg-ground sm:rounded-2xl rounded-t-2xl shadow-xl max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-4">
          <p className="text-[13px] text-faint">Yeni sürüm · 2 Aralık</p>
          <button onClick={close} aria-label="Kapat" className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-muted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pb-2 overflow-y-auto">
          <span className="w-12 h-12 rounded-full bg-surface flex items-center justify-center"><Sparkles className="w-6 h-6" /></span>
          <h2 className="mt-3 text-xl font-semibold leading-7">{TITLE}</h2>
          <ul className="mt-3 space-y-2.5">
            {POINTS.map((t, k) => (
              <li key={k} className="flex gap-2.5 text-[15px] leading-6">
                <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center px-5 py-4 border-t border-rule mt-2" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          <span className="flex-1" />
          <button onClick={close} className="h-11 px-6 rounded-full bg-ink text-ground text-[15px] font-semibold">Tamam</button>
        </div>
      </div>
    </div>
  );
}
