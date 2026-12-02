// İlan fotoğrafı aracısı: "Müşteriye gönder"de fotoğraflar dosya olarak paylaşılabilsin diye
// fotoğrafı aynı adresten (palmiye-portfoy.vercel.app) verir. Yalnızca ilan fotoğraflarının
// bulunduğu adreslere izin verilir; başka hiçbir adrese istek atılmaz.
const ALLOWED_HOSTS = ['palmiyeyatirim.com', 'www.palmiyeyatirim.com', 'lh3.googleusercontent.com', 'drive.google.com'];
const MAX_BYTES = 15 * 1024 * 1024;

const allowed = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && ALLOWED_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
};

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).send('GET gerekli');
  const u = String(req.query.u || '');
  if (!allowed(u)) return res.status(400).send('İzin verilmeyen adres');
  try {
    const upstream = await fetch(u, { redirect: 'follow' });
    // Yönlendirme sonrası da izinli bir adreste (Google'ın görsel sunucuları dahil) olmalı
    const final = new URL(upstream.url);
    if (!allowed(upstream.url) && !final.hostname.endsWith('.googleusercontent.com')) return res.status(400).send('İzin verilmeyen adres');
    if (!upstream.ok) return res.status(502).send('Fotoğraf alınamadı');
    const type = upstream.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return res.status(415).send('Görsel değil');
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > MAX_BYTES) return res.status(413).send('Fotoğraf çok büyük');
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
    return res.status(200).send(buf);
  } catch {
    return res.status(502).send('Fotoğraf alınamadı');
  }
}
