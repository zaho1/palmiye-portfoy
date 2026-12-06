// Fiyat yazım hatası önerisi: "5500" yazılan satılık ilan için "5.500.000 TL mi?" (tek dokunuşla düzeltir, engellemez)
export function suggestPrice(raw: string, kiralik: boolean): number | null {
  const n = parseInt(String(raw || '').replace(/\D/g, ''), 10);
  if (!n) return null;
  if (kiralik) return n < 1000 ? n * 1000 : null; // 25 → 25.000
  if (n < 100) return n * 1_000_000; // 3 → 3.000.000
  if (n < 100_000) return n * 1000; // 5500 → 5.500.000
  return null;
}

export default function PriceFix({ value, kiralik, onFix, className = '' }: { value: string; kiralik: boolean; onFix: (digits: string) => void; className?: string }) {
  const s = suggestPrice(value, kiralik);
  if (!s) return null;
  return (
    <button
      type="button"
      onClick={() => onFix(String(s))}
      className={`block text-left text-[14px] text-warning underline underline-offset-2 min-h-9 ${className}`}
    >
      {s.toLocaleString('tr-TR')} TL mi demek istediniz? Düzelt
    </button>
  );
}
