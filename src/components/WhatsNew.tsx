import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

/**
 * Güncelleme notu: yeni bir sürümden sonra uygulamayı açan herkese bir kez gösterilir.
 * Yeni not için NOTE_KEY'i değiştirip maddeleri güncellemek yeter.
 * Uygulamayı ilk kez açan (tanıtımı henüz görmemiş) kişiye gösterilmez; ona tanıtım yeter.
 */

const NOTE_KEY = 'palmiye_yenilik_2026-12-01';
const ONBOARD_KEY = 'palmiye_onboarded_v1';

const TITLE = 'Yenilik: ilanlar artık siteyle otomatik eşitleniyor';
const POINTS: string[] = [
  'Her gün sabah 9 ve akşam 6 civarı palmiyeyatirim.com kontrol ediliyor. Siteye girilen yeni ilanlar uygulamaya kendiliğinden ekleniyor.',
  'Sitede fiyatı değişen ilanın fiyatı burada da güncelleniyor, eski fiyat da kaydediliyor.',
  'Siteden kaldırılan ilan "Pasif"e alınıyor. İlan hâlâ satıştaysa kendi ilanında tekrar Aktif yap; sistem bir daha dokunmaz.',
  'Siteye yeni katılan danışmanlar da listeye otomatik ekleniyor.',
  'İlk eşitlemede 9 yeni ilan eklendi, siteden kalkmış 3 ilan Pasif\'e alındı. Gece gelen çok sayıda bildirim bundan kaynaklandı. Bundan sonra her eşitlemede en fazla bir bildirim gelecek.',
  'Siteye girilmeyen ilanları eskisi gibi + ile eklemeye devam edin. Uygulamadan eklenen ilanlara eşitleme dokunmaz.',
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
          <p className="text-[13px] text-faint">Yeni sürüm · 1 Aralık</p>
          <button onClick={close} aria-label="Kapat" className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-muted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pb-2 overflow-y-auto">
          <span className="w-12 h-12 rounded-full bg-surface flex items-center justify-center"><RefreshCw className="w-6 h-6" /></span>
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
