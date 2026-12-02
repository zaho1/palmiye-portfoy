// Çevre bilgisi: verilen konuma en yakın deniz kıyısı, okul, market, eczane ve hastane (kuş uçuşu, metre).
// Veri OpenStreetMap'ten (Overpass API). Sonuç 30 gün önbellekte tutulur; aynı konum tekrar sorulmaz.
// Apps Script ilan başına bir kez çağırır ve sonucu Sheet'teki "Çevre" sütununa yazar.
// Sıra önemli: bulut sunucusundan en güvenilir yanıt verenler başta (Aralık 2026 testine göre)
const SERVERS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const UA = 'PalmiyePortfoy/1.0 (+https://palmiye-portfoy.vercel.app; real estate listing nearby info)'; // başlıkta yalnızca ASCII olabilir

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Noktanın bir doğru parçasına uzaklığı (kısa mesafede düz kabul)
function segDist(p, a, b) {
  const k = Math.cos(rad(p.lat));
  const ax = (a.lng - p.lng) * k, ay = a.lat - p.lat;
  const bx = (b.lng - p.lng) * k, by = b.lat - p.lat;
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y) * (Math.PI / 180) * R;
}

async function overpass(query, only) {
  const tried = [];
  for (const url of only !== undefined && SERVERS[only] ? [SERVERS[only]] : SERVERS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, Accept: '*/*', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      if (r.ok) return await r.json();
      tried.push(`${url.split('/')[2]} ${r.status} ${(await r.text()).slice(0, 120).replace(/\s+/g, ' ')}`);
    } catch (e) {
      tried.push(`${url.split('/')[2]} ${e.name} ${(e.cause && (e.cause.code || e.cause.message)) || ''}`.trim());
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(tried.join(' | ') || 'Overpass yanıt vermedi');
}

export default async function handler(req, res) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  // Yalnızca Türkiye civarı (yanlış/boş konumla gereksiz sorgu atılmasın)
  if (!(lat > 35 && lat < 43 && lng > 25 && lng < 45)) return res.status(400).json({ error: 'Geçersiz konum' });
  const at = `${lat},${lng}`;
  const q = `[out:json][timeout:25];
(
  nwr(around:3000,${at})[amenity~"^(school|kindergarten)$"];
  nwr(around:2500,${at})[shop~"^(supermarket|convenience)$"];
  nwr(around:2500,${at})[amenity=pharmacy];
  nwr(around:8000,${at})[amenity=hospital];
)->.a;
.a out center tags;
way(around:4000,${at})[natural=coastline];
out geom;`;
  try {
    const data = await overpass(q, req.query.s !== undefined ? Number(req.query.s) : undefined);
    const p = { lat, lng };
    const best = {};
    const keep = (key, m) => {
      if (!(key in best) || m < best[key]) best[key] = m;
    };
    for (const e of data.elements || []) {
      const t = e.tags || {};
      if (t.natural === 'coastline' && Array.isArray(e.geometry)) {
        const g = e.geometry.map((n) => ({ lat: n.lat, lng: n.lon }));
        for (let i = 1; i < g.length; i++) keep('deniz', segDist(p, g[i - 1], g[i]));
        continue;
      }
      const c = e.type === 'node' ? { lat: e.lat, lng: e.lon } : e.center ? { lat: e.center.lat, lng: e.center.lon } : null;
      if (!c) continue;
      const m = dist(p, c);
      if (t.amenity === 'school' || t.amenity === 'kindergarten') keep('okul', m);
      else if (t.shop === 'supermarket' || t.shop === 'convenience') keep('market', m);
      else if (t.amenity === 'pharmacy') keep('eczane', m);
      else if (t.amenity === 'hospital') keep('hastane', m);
    }
    // 50 m'ye yuvarlanır (konum zaten birkaç on metre hassas)
    const out = {};
    for (const k of ['deniz', 'okul', 'market', 'eczane', 'hastane']) if (k in best) out[k] = Math.max(50, Math.round(best[k] / 50) * 50);
    const raw = Object.keys(out).map((k) => `${k}:${out[k]}`).join('|');
    res.setHeader('Cache-Control', 'public, s-maxage=2592000, max-age=86400');
    return res.status(200).json({ ...out, raw });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}
