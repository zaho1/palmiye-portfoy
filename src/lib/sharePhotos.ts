// "Müşteriye gönder": ilan fotoğraflarını telefonun paylaşım menüsüne (WhatsApp vb.) dosya olarak verir.
// Fotoğraflar /api/img üzerinden alınır (başka sitedeki görsel doğrudan dosyaya çevrilemiyor),
// JPEG'e çevrilip küçültülür: WhatsApp webp'yi çıkartma gibi gönderebiliyor, büyük dosyalar da yavaş gidiyor.

export const MAX_SHARE_PHOTOS = 6;

const proxied = (url: string) => `/api/img?u=${encodeURIComponent(url)}`;

async function toJpeg(blob: Blob, name: string, maxSide = 1600, quality = 0.84): Promise<File> {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!out) throw new Error('jpeg');
  return new File([out], name, { type: 'image/jpeg' });
}

async function loadOne(url: string, name: string): Promise<File | null> {
  try {
    const src = url.startsWith('data:') ? url : proxied(url);
    const res = await fetch(src);
    if (!res.ok) return null;
    return await toJpeg(await res.blob(), name);
  } catch {
    return null;
  }
}

// Sırayla değil aynı anda yükler; her biri bittikçe onProgress çağrılır. Yüklenemeyenler atlanır.
export async function loadShareFiles(urls: string[], baseName: string, onProgress?: (done: number) => void): Promise<File[]> {
  let done = 0;
  const files = await Promise.all(
    urls.map(async (u, i) => {
      const f = await loadOne(u, `${baseName}-${i + 1}.jpg`);
      done++;
      onProgress?.(done);
      return f;
    }),
  );
  return files.filter((f): f is File => !!f);
}

// Telefon dosya paylaşımını destekliyor mu (iPhone Safari, Android Chrome evet; çoğu masaüstü hayır)
export function canShareFiles(files: File[]): boolean {
  try {
    return files.length > 0 && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch {
    return false;
  }
}

// Dosya paylaşımı olmayan cihazda (bilgisayar) fotoğrafları tek tek indirir
export function downloadFiles(files: File[]) {
  files.forEach((f, i) => {
    window.setTimeout(() => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, i * 300);
  });
}
