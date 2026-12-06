import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';

/**
 * Güncelleme notu: yeni bir sürümden sonra uygulamayı açan herkese bir kez gösterilir.
 * Yeni not için NOTE_KEY'i değiştirip maddeleri güncellemek yeter.
 * Uygulamayı ilk kez açan (tanıtımı henüz görmemiş) kişiye gösterilmez; ona tanıtım yeter.
 */

const NOTE_KEY = 'palmiye_yenilik_2026-12-06';
const ONBOARD_KEY = 'palmiye_onboarded_v1';

const TITLE = 'Yenilikler: talep düzenleme ve daha sade bildirimler';
const POINTS: string[] = [
  'Talebi artık düzenleyebilirsin: talep kartında "Düzenle"ye bas, değiştir, kaydet. Silip yeniden açmana gerek yok.',
  'Talebi yalnızca açan danışman (ve yöneticiler) kapatabilir ya da geri açabilir. Yanlışlıkla kapattığın talebi "Kapanan talepler"den "Yeniden aç" ile geri getirebilirsin.',
  'Görüşme notunu herkes her talebe yazabilir.',
  'Kapanan talepler listesinde kendi kapanan taleplerinin hepsini ve ofiste en son kapanan 3 talebi görürsün.',
  'Talep cinslerine "Bina" eklendi. Cinsi boş bırakıp notta "satılık bina" yazarsan da uygulama anlıyor; artık bina arayan müşteriye daireler uymuyor.',
  'Fiyatı yanlışlıkla eksik yazarsan (5500 gibi) altında "5.500.000 TL mi demek istediniz?" çıkar, tek dokunuşla düzelir.',
  'Bildirimler sadeleşti: "Yeni Müşteri Talebi – İlbey Faruk Nergiz: Satılık bina, Merkez, 2 ilan uyuyor" gibi tek satır.',
  'Siteden gelen ilanlar sitede durduğu sürece "teyit bekliyor" uyarısı vermez.',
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
          <p className="text-[13px] text-faint">Yeni sürüm · 6 Aralık</p>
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
