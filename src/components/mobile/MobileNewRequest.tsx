import { useEffect, useMemo, useRef, useState } from 'react';
import { REGIONS, formatPrice, parseSize, type NewRequest } from '../../lib/sheets';
import { matchesFor } from '../../lib/match';
import { parseQuickRequest, quickSummary } from '../../lib/quickRequest';
import type { CustomerRequest, Property } from '../../types';
import { haptic, requestDraftStore } from '../../lib/personal';
import { Chip, MField, Segmented, btnBig } from './controls';
import { ChevronLeftIcon } from './icons';

interface Props {
  properties: Property[];
  defaultAgentName: string;
  ready: boolean;
  editing?: CustomerRequest; // doluysa "Talebi düzenle" ekranı
  onCreate: (r: NewRequest) => void;
  onDone: () => void;
}

const KINDS = ['Daire', 'Villa / Müstakil', 'Arsa', 'Tarla / Bahçe', 'Dükkan / İşyeri', 'Bina'];
const ROOMS = ['1+1', '2+1', '3+1', '4+1', '5+1'];
const LAND = ['Arsa', 'Tarla / Bahçe'];

const digits = (s: string) => s.replace(/[^0-9]/g, '');
const grouped = (s: string) => (s ? Number(s).toLocaleString('tr-TR') : '');

// Müşteri talebi: tek ekran, büyük alanlar, sayı alanlarında sayısal klavye
export default function MobileNewRequest({ properties, defaultAgentName, ready, editing, onCreate, onDone }: Props) {
  const makeForm = (): NewRequest => editing ? {
    customer: editing.customer ?? '',
    agentName: editing.agentName,
    deal: editing.deal || 'Satılık',
    kind: editing.kind,
    region: editing.region,
    rooms: editing.rooms,
    maxPrice: editing.maxPrice ? String(editing.maxPrice) : '',
    minSize: editing.minSize ? String(editing.minSize) : '',
    note: editing.note,
  } : ({
    customer: '',
    agentName: defaultAgentName,
    deal: 'Satılık',
    kind: '',
    region: '',
    rooms: '',
    maxPrice: '',
    minSize: '',
    note: '',
  });
  // Yarım kalan talep telefonda saklanır
  const [restored] = useState(() => {
    if (editing) return null;
    const d = requestDraftStore.get();
    return d && Date.now() - d.savedAt < 48 * 3_600_000 ? d : null;
  });
  const [form, setForm] = useState<NewRequest>(() => ({ ...makeForm(), ...(restored?.form as Partial<NewRequest> | undefined) }));
  const [showRestored, setShowRestored] = useState(true);
  const dirty = !!(form.customer || form.kind || form.region || form.rooms || form.maxPrice || form.minSize || form.note.trim());
  useEffect(() => {
    if (editing) return;
    const t = window.setTimeout(() => {
      if (dirty) requestDraftStore.set({ savedAt: Date.now(), form: { ...form } });
      else requestDraftStore.clear();
    }, 500);
    return () => window.clearTimeout(t);
  }, [dirty, form, editing]);
  const [editAgent, setEditAgent] = useState(false);
  const [error, setError] = useState('');
  const patch = (change: Partial<NewRequest>) => {
    setError('');
    setForm((f) => ({ ...f, ...change }));
  };
  const isLand = LAND.includes(form.kind);

  // Hızlı yaz: serbest metin/WhatsApp mesajı yazıldıkça alanlar kendiliğinden dolar.
  // Yalnızca metinde bulunan alanlar değişir; danışman aşağıdan düzeltebilir.
  const [quick, setQuick] = useState('');
  const autoNote = useRef('');
  useEffect(() => {
    if (!quick.trim()) return;
    const t = window.setTimeout(() => {
      const q = parseQuickRequest(quick);
      setError('');
      setForm((f) => {
        const next = { ...f };
        if (q.customer) next.customer = q.customer;
        if (q.deal) next.deal = q.deal;
        if (q.kind) next.kind = q.kind;
        if (q.region) next.region = q.region;
        if (LAND.includes(next.kind)) next.rooms = '';
        else if (q.rooms) next.rooms = q.rooms;
        if (q.maxPrice) next.maxPrice = q.maxPrice;
        if (q.minSize) next.minSize = q.minSize;
        if (!f.note.trim() || f.note === autoNote.current) {
          next.note = q.note;
          autoNote.current = q.note;
        }
        return next;
      });
    }, 300);
    return () => window.clearTimeout(t);
  }, [quick]);
  const understood = useMemo(() => (quick.trim() ? quickSummary(parseQuickRequest(quick)) : []), [quick]);
  const pasteQuick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setQuick(t.trim());
    } catch {
      /* izin verilmedi: kutuya uzun basıp yapıştırabilir */
    }
  };

  // Formdaki talebe şu an uyan ilan sayısı: kaydetmeden önce görülür
  const preview = useMemo(
    () =>
      matchesFor(
        {
          id: '',
          createdAt: null,
          status: 'Açık',
          agentName: '',
          deal: form.deal,
          kind: form.kind,
          region: form.region,
          rooms: isLand ? '' : form.rooms,
          maxPrice: parseInt(digits(form.maxPrice) || '0', 10),
          minSize: parseSize(form.minSize),
          note: '',
        },
        properties,
      ).length,
    [form, isLand, properties],
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kind && !form.region && !form.rooms && !form.maxPrice && !form.minSize && !form.note.trim()) {
      setError('En az bir ölçüt seçin: cins, bölge, bütçe gibi.');
      return;
    }
    if (!editing) requestDraftStore.clear();
    haptic(20);
    onCreate({ ...form, rooms: isLand ? '' : form.rooms });
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="m-page-bar">
      <header className="m-top sticky top-0 z-30 bg-ground border-b border-rule h-14 px-2 flex items-center gap-1">
        <a href="#/talepler" aria-label="Geri" className="w-11 h-11 rounded-full flex items-center justify-center active:bg-surface">
          <ChevronLeftIcon className="w-6 h-6" />
        </a>
        <h1 className="text-lg font-semibold">{editing ? 'Talebi düzenle' : 'Yeni talep'}</h1>
      </header>

      <div className="px-4 pt-5 space-y-6">
        {restored && showRestored && dirty && (
          <div role="status" className="rounded-xl bg-surface px-4 py-3 text-[14px] flex items-center gap-3">
            <p className="flex-1 min-w-0 text-muted">Yarım kalan talebin geri geldi.</p>
            <button
              type="button"
              onClick={() => {
                requestDraftStore.clear();
                setForm(makeForm());
                setShowRestored(false);
              }}
              className="min-h-11 px-3 -mr-2 text-ink underline underline-offset-2 shrink-0"
            >
              Sıfırla
            </button>
          </div>
        )}
        <div className="rounded-2xl bg-surface p-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <label htmlFor="mr-quick" className="text-[15px] font-medium">Hızlı yaz</label>
            <button type="button" onClick={pasteQuick} className="min-h-11 px-3 -mr-2 text-[15px] underline underline-offset-2">Yapıştır</button>
          </div>
          <textarea
            id="mr-quick"
            rows={3}
            enterKeyHint="done"
            placeholder="Örn. Ahmet Bey, Çiftlikköy'de 3+1 satılık daire, 5 milyona kadar, en az 120 m²"
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            className="field-lg py-3 leading-6"
          />
          <p className="text-[13px] mt-1.5 text-faint" aria-live="polite">
            {understood.length ? (
              <>Anladığım: <span className="text-ink">{understood.join(' · ')}</span>. Gerekirse aşağıdan düzelt.</>
            ) : (
              'Müşterinin mesajını yapıştır ya da klavyedeki mikrofonla söyle; aşağıdaki alanlar kendiliğinden dolar.'
            )}
          </p>
        </div>

        <MField label="Müşteri (ad veya takma ad)" htmlFor="mr-customer">
          <input id="mr-customer" autoComplete="off" enterKeyHint="next" placeholder="Örn. Ahmet Bey, Çiftlikköy'lü" value={form.customer ?? ''} onChange={(e) => patch({ customer: e.target.value })} className="field-lg" />
        </MField>

        <MField label="İşlem">
          <Segmented label="Satılık veya kiralık" value={form.deal} options={['Satılık', 'Kiralık']} onChange={(v) => patch({ deal: v })} />
        </MField>

        <MField label="Cins">
          <div className="flex flex-wrap gap-2">
            <Chip on={form.kind === ''} onClick={() => patch({ kind: '' })}>Fark etmez</Chip>
            {KINDS.map((k) => (
              <Chip key={k} on={form.kind === k} onClick={() => patch(LAND.includes(k) ? { kind: k, rooms: '' } : { kind: k })}>{k}</Chip>
            ))}
          </div>
        </MField>

        <MField label="Bölge">
          <div className="flex flex-wrap gap-2">
            <Chip on={form.region === ''} onClick={() => patch({ region: '' })}>Fark etmez</Chip>
            {REGIONS.map((r) => <Chip key={r} on={form.region === r} onClick={() => patch({ region: r })}>{r}</Chip>)}
          </div>
        </MField>

        {!isLand && (
          <MField label="Oda sayısı">
            <div className="flex flex-wrap gap-2">
              <Chip on={form.rooms === ''} onClick={() => patch({ rooms: '' })}>Fark etmez</Chip>
              {ROOMS.map((r) => <Chip key={r} on={form.rooms === r} onClick={() => patch({ rooms: r })}>{r}</Chip>)}
            </div>
          </MField>
        )}

        <div className="grid grid-cols-2 gap-3">
          <MField label={form.deal === 'Kiralık' ? 'En çok kira (₺)' : 'En çok fiyat (₺)'} htmlFor="mr-max">
            <input
              id="mr-max"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              placeholder="2.500.000"
              value={grouped(digits(form.maxPrice))}
              onChange={(e) => patch({ maxPrice: digits(e.target.value) })}
              className="field-lg num"
            />
          </MField>
          <MField label="En az m²" htmlFor="mr-size">
            <input id="mr-size" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="100" value={form.minSize} onChange={(e) => patch({ minSize: digits(e.target.value) })} className="field-lg num" />
          </MField>
        </div>
        {form.maxPrice && <p className="-mt-4 text-[13px] text-faint num">Bütçe: {formatPrice(form.maxPrice)}</p>}

        <MField label="Not" htmlFor="mr-note">
          <textarea id="mr-note" rows={3} placeholder="Örn. Okula yakın, bahçeli olsun" value={form.note} onChange={(e) => patch({ note: e.target.value })} className="field-lg py-3 leading-6" />
          <p className="text-[13px] text-faint mt-1.5">Müşterinin telefon numarasını yazmayın; görüşme notlarını talep kartından eklersiniz.</p>
        </MField>

        {!editing && <div>
          {editAgent ? (
            <MField label="Talebi alan danışman" htmlFor="mr-agent">
              <input id="mr-agent" value={form.agentName} onChange={(e) => patch({ agentName: e.target.value })} className="field-lg" />
            </MField>
          ) : (
            <p className="text-[15px] text-muted">
              Talebi alan: <span className="text-ink font-medium">{form.agentName}</span>{' '}
              <button type="button" onClick={() => setEditAgent(true)} className="min-h-11 px-2 underline underline-offset-2">değiştir</button>
            </p>
          )}
        </div>}
      </div>

      <div className="m-bar">
        {error ? (
          <p role="alert" className="text-[14px] text-negative mb-2">{error}</p>
        ) : (
          <p className="text-[14px] text-muted mb-2 num">Şu an <b className="text-ink">{preview}</b> ilan uyuyor</p>
        )}
        <button type="submit" disabled={!ready} className={`${btnBig} w-full`}>{editing ? 'Değişiklikleri kaydet' : 'Talebi kaydet'}</button>
        {!ready && <p className="text-[13px] text-warning mt-2">Talepler şu an kaydedilemiyor. İnternet bağlantınızı kontrol edip yenileyin.</p>}
      </div>
    </form>
  );
}
