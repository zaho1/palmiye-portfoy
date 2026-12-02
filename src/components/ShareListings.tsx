import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ImageOff, MessageCircle, Share2, X } from 'lucide-react';
import type { Property } from '../types';
import { customerShareText } from '../lib/sheets';
import { MAX_SHARE_PHOTOS, canShareFiles, downloadFiles, loadShareFiles } from '../lib/sharePhotos';
import { FOREIGN_HEADER, FOREIGN_SIGNATURE, SHARE_LANGS, foreignShareText, loadRates, type Rates, type ShareLang } from '../lib/shareLang';

interface Props {
  items: Property[];
  signature: string;
  onClose: () => void;
  onShared?: () => void;
}

// Tek ilan: o ilanın fotoğrafları. Birden çok ilan: her ilanın kapak fotoğrafı.
function photosOf(items: Property[]): string[] {
  if (items.length === 1) return (items[0].images ?? []).slice(0, MAX_SHARE_PHOTOS);
  return items.map((p) => p.images?.[0]).filter((u): u is string => !!u).slice(0, MAX_SHARE_PHOTOS);
}

export function shareTextFor(items: Property[], signature: string, lang: ShareLang = 'tr', rates?: Rates | null): string {
  if (lang !== 'tr') {
    if (items.length === 1) return `${foreignShareText(items[0], lang, rates)}\n${FOREIGN_SIGNATURE[lang]}`;
    return [FOREIGN_HEADER[lang], ...items.map((p, i) => `${i + 1}) ${foreignShareText(p, lang, rates).trim()}`), FOREIGN_SIGNATURE[lang]].join('\n\n— — —\n\n');
  }
  if (items.length === 1) return customerShareText(items[0], signature);
  return [
    'Palmiye Yatırım · Size uygun ilanlar',
    ...items.map((p, i) => `${i + 1}) ${customerShareText(p, '').trim()}`),
    signature,
  ]
    .filter(Boolean)
    .join('\n\n— — —\n\n');
}

// "Müşteriye gönder": fotoğraflar arka planda hazırlanır, tek dokunuşla metinle birlikte WhatsApp'a gider.
// Ada/parsel, mal sahibi ve ofis içi bilgiler metne hiç girmez (customerShareText).
export default function ShareListings({ items, signature, onClose, onShared }: Props) {
  const urls = useMemo(() => photosOf(items), [items]);
  // Dil: son seçilen hatırlanır (yabancı müşterisi çok olan danışman her seferinde seçmesin)
  const [lang, setLang] = useState<ShareLang>(() => {
    try {
      const v = localStorage.getItem('palmiye_share_lang');
      return v === 'en' || v === 'ar' ? v : 'tr';
    } catch {
      return 'tr';
    }
  });
  const chooseLang = (l: ShareLang) => {
    setLang(l);
    try {
      localStorage.setItem('palmiye_share_lang', l);
    } catch {
      /* önemsiz */
    }
  };
  const [rates, setRates] = useState<Rates | null>(null);
  useEffect(() => {
    if (lang === 'tr' || rates) return;
    let live = true;
    loadRates().then((r) => live && setRates(r));
    return () => {
      live = false;
    };
  }, [lang, rates]);
  const text = useMemo(() => shareTextFor(items, signature, lang, rates), [items, signature, lang, rates]);
  const baseName = items.length === 1 ? `palmiye-${items[0].id}` : 'palmiye-ilanlar';
  const [files, setFiles] = useState<File[] | null>(urls.length ? null : []);
  const [progress, setProgress] = useState(0);
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!urls.length) return;
    let live = true;
    loadShareFiles(urls, baseName, (n) => live && setProgress(n)).then((f) => live && setFiles(f));
    return () => {
      live = false;
    };
  }, [urls, baseName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const chosen = (files ?? []).filter((_, i) => !skip.has(i));
  const fileShare = files !== null && canShareFiles(chosen);
  const loading = files === null;

  const copyText = () => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => undefined,
    );
  };

  const sharePhotos = async () => {
    // Metin panoya da kopyalanır: bazı telefonlarda WhatsApp fotoğrafla gelen metni düşürüyor
    navigator.clipboard?.writeText(text).catch(() => undefined);
    try {
      await navigator.share({ files: chosen, text });
      onShared?.();
      onClose();
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setNote('Paylaşım açılamadı. Tekrar deneyin ya da "Sadece metin"i kullanın.');
    }
  };

  const shareText = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
        onShared?.();
        onClose();
      } catch {
        /* paylaşım menüsü kapatıldı */
      }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      onShared?.();
    }
  };

  const toggle = (i: number) =>
    setSkip((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const btn = 'min-h-12 px-5 rounded-full text-base flex items-center justify-center gap-2 active:opacity-80 disabled:opacity-50';

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Müşteriye gönder"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[520px] max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface shadow-[0_-12px_28px_rgba(0,0,0,.35)]"
      >
        <div className="h-14 shrink-0 flex items-center justify-between pl-4 pr-2 border-b border-rule">
          <h2 className="text-lg font-semibold">Müşteriye gönder{items.length > 1 ? ` (${items.length} ilan)` : ''}</h2>
          <button onClick={onClose} aria-label="Kapat" className="w-11 h-11 flex items-center justify-center rounded-full text-muted active:bg-active">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-2 space-y-4">
          <div>
            <div className="flex h-11 rounded-xl bg-ground p-1" role="group" aria-label="Metin dili">
              {SHARE_LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => chooseLang(l.id)}
                  aria-pressed={lang === l.id}
                  className={`flex-1 rounded-lg text-[15px] transition-colors ${lang === l.id ? 'bg-raised text-ink font-medium' : 'text-muted'}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            {lang !== 'tr' && (
              <p className="text-[13px] text-faint mt-1.5">
                Metin ilanın bilgilerinden {lang === 'en' ? 'İngilizce' : 'Arapça'} hazırlanır; telefon +90'lı, fiyatın yanında
                {rates ? ` güncel TCMB kuruyla (${rates.date}) yaklaşık dolar/euro karşılığı` : ' (kur alınabilirse) dolar/euro karşılığı'} yazar. Türkçe açıklama çevrilmez.
              </p>
            )}
          </div>
          {urls.length > 0 ? (
            <div>
              <p className="text-[14px] text-muted mb-2" aria-live="polite">
                {loading
                  ? `Fotoğraflar hazırlanıyor… ${progress}/${urls.length}`
                  : files && files.length
                    ? `${chosen.length} fotoğraf gidecek. Göndermek istemediğine dokun.`
                    : 'Fotoğraflar alınamadı; metin yine gönderilebilir.'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {urls.map((u, i) => {
                  const off = skip.has(i);
                  return (
                    <button
                      key={u + i}
                      type="button"
                      onClick={() => toggle(i)}
                      aria-pressed={!off}
                      aria-label={`${i + 1}. fotoğraf ${off ? 'gönderilmeyecek' : 'gönderilecek'}`}
                      className={`relative aspect-square rounded-xl overflow-hidden bg-raised ${off ? 'opacity-35' : ''}`}
                    >
                      <img src={u} alt="" loading="lazy" className="w-full h-full object-cover" />
                      <span className={`absolute right-1.5 top-1.5 w-6 h-6 rounded-full flex items-center justify-center ${off ? 'bg-black/50 text-white' : 'bg-ink text-ground'}`}>
                        {off ? <X className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-[14px] text-muted flex items-center gap-2"><ImageOff className="w-4 h-4" /> Bu ilanda fotoğraf yok; yalnızca metin gider.</p>
          )}

          <details className="rounded-xl bg-raised px-3 py-2">
            <summary className="text-[14px] text-muted min-h-9 flex items-center cursor-pointer">Gidecek metni gör</summary>
            <pre dir="auto" className="mt-2 whitespace-pre-wrap font-sans text-[14px] text-ink leading-6">{text}</pre>
          </details>
          <p className="text-[13px] text-faint">Ada/parsel, mal sahibi ve ofis içi notlar hiçbir dilde metne girmez.</p>
          {note && <p role="alert" className="text-[14px] text-negative">{note}</p>}
        </div>

        <div className="shrink-0 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] border-t border-rule space-y-2">
          {urls.length > 0 && (fileShare || loading) ? (
            <button onClick={sharePhotos} disabled={loading || !chosen.length} className={`${btn} w-full bg-ink text-ground font-semibold`}>
              <Share2 className="w-5 h-5" /> {loading ? 'Fotoğraflar hazırlanıyor…' : `Fotoğraflarla gönder (${chosen.length})`}
            </button>
          ) : urls.length > 0 && files && files.length > 0 ? (
            <button onClick={() => downloadFiles(chosen)} disabled={!chosen.length} className={`${btn} w-full bg-ink text-ground font-semibold`}>
              <Download className="w-5 h-5" /> Fotoğrafları indir ({chosen.length})
            </button>
          ) : null}
          <div className="flex gap-2">
            <button onClick={shareText} className={`${btn} flex-1 border border-control`}>
              <MessageCircle className="w-5 h-5" /> Sadece metin
            </button>
            <button onClick={copyText} className={`${btn} flex-1 border border-control`}>
              {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />} {copied ? 'Kopyalandı' : 'Metni kopyala'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
