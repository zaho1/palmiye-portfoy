// Güncel döviz kuru: TCMB'nin günlük kur listesi (today.xml). Yabancı müşteriye giden metinde
// fiyatın yaklaşık USD/EUR karşılığı için kullanılır. 1 saat önbellekte tutulur.
const SOURCE = 'https://www.tcmb.gov.tr/kurlar/today.xml';

const pick = (xml, code) => {
  const block = (xml.match(new RegExp(`<Currency[^>]*CurrencyCode="${code}"[\\s\\S]*?</Currency>`)) || [])[0] || '';
  const v = (block.match(/<ForexSelling>([\d.]+)<\/ForexSelling>/) || [])[1];
  return v ? Number(v) : 0;
};

export default async function handler(req, res) {
  try {
    const r = await fetch(SOURCE, { headers: { 'User-Agent': 'palmiye-portfoy' } });
    if (!r.ok) return res.status(502).json({ error: 'Kur alınamadı' });
    const xml = await r.text();
    const USD = pick(xml, 'USD');
    const EUR = pick(xml, 'EUR');
    const date = (xml.match(/Tarih="([^"]+)"/) || [])[1] || '';
    if (!USD || !EUR) return res.status(502).json({ error: 'Kur okunamadı' });
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ USD, EUR, date, source: 'TCMB' });
  } catch {
    return res.status(502).json({ error: 'Kur alınamadı' });
  }
}
