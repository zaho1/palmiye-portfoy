// ============================================================================
//  SİTE SENKRONU  ·  palmiyeyatirim.com  →  "İlanlar" + "Danışmanlar"
// ----------------------------------------------------------------------------
//  10 dakikada bir siteye bakar (gece 23:00-07:00 arası saatte bir):
//   • Her çalıştırmada kategori sayfalarını okur, siteye yeni girilen ilanı hemen ekler (hafif tarama)
//   • Saatte bir tüm ilan sayfalarını okur: fiyat değişikliği, siteden kalkan ilan, yeni danışman (tam tarama)
//  Tam taramada yaptıkları:
//   • Sitede olup Sheet'te olmayan ilanları ekler (Aktif, yeni İlan No ile)
//   • Sitede fiyatı değişen ilanın fiyatını günceller (eski fiyat "Eski Fiyat"a)
//   • Siteden kalkan ilanı Pasif yapar (Durum hücresine not düşer);
//     ilan siteye geri gelirse tekrar Aktif yapar
//   • Sitede olup "Danışmanlar"da olmayan danışmanı davet koduyla ekler
//   • Yaptığı her şeyi "Hareketler" sayfasına yazar
//  Dokunmadığı şeyler:
//   • Uygulamadan eklenen (Site Linki boş) ilanlar
//   • "Silindi" ve "Satıldı" durumundaki ilanlar
//   • Danışmanın uygulamada düzenlediği başlık, açıklama vb. (yalnızca boş alanları doldurur)
//   • Siteden kaldırılınca Pasif olan ilanı danışman tekrar Aktif yaparsa, bir daha Pasif'e çekmez
//
//  KURULUM (bir kez): Apps Script'te bu dosyayı ekleyin, kaydedin,
//  üstteki listeden "siteSenkronKur" seçip Çalıştır'a basın.
//  Elle çalıştırma (tam tarama): siteSenkronTam  ·  Yazmadan deneme: siteSenkronDene  ·  Durdurma: siteSenkronDurdur
//
//  Bu dosya kendi başına çalışır (diğer dosyadaki fonksiyonlara ihtiyaç duymaz);
//  bildirim fonksiyonları varsa onları kullanır, yoksa bildirimsiz devam eder.
// ============================================================================

var SNK_ROOT = 'https://palmiyeyatirim.com';
var SNK_TZ = 'Europe/Istanbul';
var SNK_EVERY_MIN = 10;        // zamanlayıcı aralığı (dakika)
var SNK_FULL_EVERY_MIN = 55;   // tam tarama en az bu kadar dakikada bir
var SNK_NIGHT = [23, 7];       // bu saatler arasında yalnızca saatte bir (tam) tarama
var SNK_WHO = 'site senkronu';
var SNK_NOTE_OFF = 'Siteden kalktı, otomatik Pasif yapıldı';
var SNK_NOTE_KEEP = 'Siteden kalktı ama danışman Aktif tuttu';
var SNK_CATEGORIES = [
  ['/tr/satilik-ilanlar/emlak', 'Satılık', 'emlak'],
  ['/tr/satilik-ilanlar/is-yeri', 'Satılık', 'isyeri'],
  ['/tr/satilik-ilanlar/arsa', 'Satılık', 'arsa'],
  ['/tr/satilik-ilanlar/tarla', 'Satılık', 'arsa'],
  ['/tr/satilik-ilanlar/dukkan-ve-magaza', 'Satılık', 'isyeri'],
  ['/tr/satilik-ilanlar/imalathane', 'Satılık', 'isyeri'],
  ['/tr/satilik-ilanlar/ofis', 'Satılık', 'isyeri'],
  ['/tr/kiralik-ilanlar/emlak', 'Kiralık', 'emlak'],
  ['/tr/kiralik-ilanlar/is-yeri', 'Kiralık', 'isyeri'],
  ['/tr/kiralik-ilanlar/arsa', 'Kiralık', 'arsa'],
  ['/tr/kiralik-ilanlar/tarla', 'Kiralık', 'arsa'],
  ['/tr/kiralik-ilanlar/dukkan-ve-magaza', 'Kiralık', 'isyeri'],
  ['/tr/kiralik-ilanlar/imalathane', 'Kiralık', 'isyeri'],
  ['/tr/kiralik-ilanlar/ofis', 'Kiralık', 'isyeri'],
];
// Siteden kalkan ilanlar yalnızca site sağlıklı okunduysa Pasif yapılır:
// tüm kategori sayfaları açılmalı ve ilan sayısı son başarılı okumanın %80'inden az olmamalı.
var SNK_MIN_COUNT = 20;
var SNK_MIN_RATIO = 0.8;

// ---------- Dışarıdan çağrılanlar ----------

// Zamanlayıcının çağırdığı: gerekiyorsa tam, değilse hafif tarama
function siteSenkron() {
  // Çevre bilgisi eksik en çok 2 ilanı doldur (yeni ilan 10 dakika içinde tamamlanır; eksik yoksa hiçbir şey yapmaz)
  try { if (typeof cevreDoldur_ === 'function') cevreDoldur_(2, 45000); } catch (e) { /* senkronu etkilemesin */ }
  var props = PropertiesService.getScriptProperties();
  var last = Number(props.getProperty('SNK_LAST_FULL_MS') || 0);
  var mins = (Date.now() - last) / 60000;
  var hour = Number(Utilities.formatDate(new Date(), SNK_TZ, 'H'));
  var night = hour >= SNK_NIGHT[0] || hour < SNK_NIGHT[1];
  if (mins >= SNK_FULL_EVERY_MIN) return siteSenkronTam();
  if (night) return 'Gece: tam tarama saatini bekliyor.';
  var r = snkRun_(false, 'light');
  if (r.lines.length) r.lines.forEach(function (l) { Logger.log(l); });
  return r.summary;
}

// Tam tarama (fiyatlar, siteden kalkanlar, danışmanlar dahil)
function siteSenkronTam() {
  var r = snkRun_(false, 'full');
  Logger.log(r.summary);
  r.lines.forEach(function (l) { Logger.log(l); });
  return r.summary;
}

function siteSenkronDene() {
  var r = snkRun_(true, 'full');
  Logger.log('DENEME (hiçbir şey yazılmadı): ' + r.summary);
  r.lines.forEach(function (l) { Logger.log(l); });
  return r.summary;
}

function siteSenkronKur() {
  siteSenkronDurdur();
  ScriptApp.newTrigger('siteSenkron').timeBased().everyMinutes(SNK_EVERY_MIN).create();
  var msg = 'Site senkronu kuruldu: ' + SNK_EVERY_MIN + ' dakikada bir (tam tarama saatte bir). İlk tam senkron şimdi çalışıyor… ';
  return msg + siteSenkronTam();
}

function siteSenkronDurdur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'siteSenkron') ScriptApp.deleteTrigger(t);
  });
  return 'Site senkronu zamanlayıcıları kaldırıldı.';
}

// ---------- Ana akış ----------

function snkRun_(dry, mode) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(mode === 'light' ? 5000 : 30000)) return { summary: 'Başka bir senkron çalışıyor, atlandı.', lines: [] };
  try {
    return snkRunLocked_(dry, mode === 'light');
  } finally {
    lock.releaseLock();
  }
}

function snkRunLocked_(dry, light) {
  var props = PropertiesService.getScriptProperties();
  var lines = [];
  var stats = { added: 0, price: 0, off: 0, on: 0, filled: 0, advisors: 0, linked: 0 };
  var drops = [];

  // 1) Sitedeki ilanlar ve danışmanlar (hafif taramada yalnızca kategori sayfaları)
  var site = snkCollect_(light);
  var keys = Object.keys(site.listings);
  if (!keys.length) {
    var fail = 'Site okunamadı (' + site.errors.join(', ') + '), hiçbir şey değişmedi.';
    // Hafif taramada geçici hata sessiz geçilir; tam taramada Hareketler'e yazılır
    if (!dry && !light) snkLog_('Site senkronu başarısız', '', fail);
    return { summary: fail, lines: lines };
  }
  var lastCount = Number(props.getProperty('SNK_LAST_COUNT') || 0);
  var healthy = !light && !site.errors.length && keys.length >= SNK_MIN_COUNT && keys.length >= Math.floor(lastCount * SNK_MIN_RATIO);

  // İlan detay sayfaları (fiyat, danışman, yeni ilanların bilgileri).
  // Hafif taramada yalnızca Sheet'te henüz olmayan ilanlarınki okunur.
  var fetchKeys = keys;
  if (light) {
    var known = snkKnownKeys_();
    fetchKeys = keys.filter(function (k) { return !known[k]; });
    if (!fetchKeys.length) return { summary: 'Hafif tarama: sitede ' + keys.length + ' ilan, yeni ilan yok.', lines: lines };
  }
  var details = snkFetchAll_(fetchKeys);
  fetchKeys.forEach(function (k) {
    var html = details[k];
    if (html) site.listings[k].data = snkParseListing_(html, k, site.listings[k].deal, site.listings[k].group);
  });

  // 2) Danışmanlar
  var advSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Danışmanlar');
  var advisors = snkAdvisors_(advSh);
  var people = {};
  site.members.forEach(function (m) { if (m.email) people[m.email] = m; });
  keys.forEach(function (k) {
    var d = site.listings[k].data;
    if (d && d._sellerEmail && !people[d._sellerEmail]) people[d._sellerEmail] = { name: d._sellerName, email: d._sellerEmail, phone: d._sellerTel };
  });
  var newAdvisors = [];
  Object.keys(people).forEach(function (email) {
    var p = people[email];
    if (!p.name || advisors.byEmail[email] || advisors.byName[snkFold_(p.name)]) return;
    var rec = { email: email, name: snkNiceName_(p.name), phone: snkPhone_(p.phone), invite: snkInvite_() };
    newAdvisors.push(rec);
    advisors.byEmail[email] = rec;
    advisors.byName[snkFold_(rec.name)] = rec;
    lines.push('Yeni danışman: ' + rec.name + ' <' + email + '> davet kodu ' + rec.invite);
  });
  if (newAdvisors.length && !dry) {
    var advMap = snkHeaderMap_(advSh);
    var width = advSh.getLastColumn();
    var block = newAdvisors.map(function (a) {
      var row = [];
      for (var i = 0; i < width; i++) row.push('');
      var put = function (h, v) { if (advMap[h]) row[advMap[h] - 1] = v; };
      put('E-posta', a.email); put('Ad Soyad', a.name); put('Telefon', a.phone);
      put('Rol', 'Danışman'); put('Aktif', 'Evet'); put('Davet Kodu', a.invite);
      return row;
    });
    var start = advSh.getLastRow() + 1;
    advSh.getRange(start, 1, block.length, width).setNumberFormat('@').setValues(block);
    try { CacheService.getScriptCache().remove('advisors'); } catch (e) { /* önemsiz */ }
    newAdvisors.forEach(function (a) { snkLog_('Danışman eklendi (siteden)', a.name, a.email + ' · davet kodu ' + a.invite); });
  }
  stats.advisors = newAdvisors.length;

  // 3) İlanlar
  var sh = snkListingSheet_();
  var map = snkHeaderMap_(sh);
  ['Site Linki', 'Durum', 'Fiyat', 'Eski Fiyat', 'Son Güncelleme', 'Eklenme Tarihi', 'İlan No'].forEach(function (h) {
    if (!map[h]) {
      var c = sh.getLastColumn() + 1;
      if (!dry) sh.getRange(1, c).setValue(h);
      map[h] = c;
    }
  });
  var lastRow = sh.getLastRow();
  var width = Math.max(sh.getLastColumn(), map['İlan No']);
  var values = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, width).getDisplayValues() : [];
  var notes = lastRow > 1 ? sh.getRange(2, map['Durum'], lastRow - 1, 1).getNotes() : [];
  var cell = function (r, h) { return map[h] ? String(values[r][map[h] - 1] || '').trim() : ''; };
  var writes = []; // [satır, başlık, değer]
  var setCell = function (r, h, v) { if (map[h]) { writes.push([r + 2, map[h], v]); values[r][map[h] - 1] = v; } };
  var noteWrites = [];

  var byKey = {};
  var byTitle = {};
  var maxNo = 100;
  values.forEach(function (row, r) {
    var link = cell(r, 'Site Linki');
    if (link) byKey[snkKey_(link)] = r;
    else if (cell(r, 'İlan Başlığı') && cell(r, 'Durum') !== 'Silindi') byTitle[snkFold_(cell(r, 'İlan Başlığı')).replace(/[^a-z0-9]/g, '')] = r;
    var n = parseInt(cell(r, 'İlan No').replace(/\D/g, ''), 10);
    if (n > maxNo) maxNo = n;
  });

  var now = snkNow_();
  var newRows = [];
  keys.forEach(function (k) {
    var d = site.listings[k].data;
    if (!d || !d['İlan Başlığı']) return;
    var sitePrice = snkDigits_(d['Fiyat']);
    var priceKey = 'SNK_P:' + k.split('/').pop().slice(0, 200);
    var r = byKey[k];

    // Uygulamadan elle eklenmiş aynı ilan: yeni satır açma, Site Linki'ni bağla
    if (r === undefined) {
      var tk = snkFold_(d['İlan Başlığı']).replace(/[^a-z0-9]/g, '');
      if (byTitle[tk] !== undefined) {
        r = byTitle[tk];
        byKey[k] = r;
        delete byTitle[tk];
        setCell(r, 'Site Linki', SNK_ROOT + k);
        stats.linked++;
        lines.push('Siteyle eşleştirildi: ' + d['İlan Başlığı']);
      }
    }

    if (r !== undefined) {
      var status = cell(r, 'Durum');
      var note = String(notes[r] && notes[r][0] || '');
      if (status === 'Silindi' || status === 'Satıldı') { if (sitePrice && !dry) props.setProperty(priceKey, sitePrice); return; }
      var changed = false;

      // Siteye geri gelen ilan
      if (status === 'Pasif' && note.indexOf(SNK_NOTE_OFF) === 0) {
        setCell(r, 'Durum', 'Aktif');
        noteWrites.push([r + 2, '']);
        stats.on++;
        changed = true;
        lines.push('Tekrar Aktif (siteye geri geldi): ' + cell(r, 'İlan Başlığı'));
        if (!dry) snkLog_('Durum: Aktif (siteye geri geldi)', cell(r, 'İlan Başlığı'), '');
      } else if (note.indexOf(SNK_NOTE_KEEP) === 0) {
        noteWrites.push([r + 2, '']);
      }

      // Fiyat: yalnızca sitede fiyat değiştiyse (uygulamada elle girilen fiyatı ezmemek için)
      var sheetPrice = snkDigits_(cell(r, 'Fiyat'));
      var lastSite = props.getProperty(priceKey);
      if (sitePrice && !sheetPrice) {
        setCell(r, 'Fiyat', d['Fiyat']);
        changed = true;
        stats.price++;
        lines.push('Fiyat eklendi: ' + cell(r, 'İlan Başlığı') + ' → ' + d['Fiyat']);
        if (!dry) snkLog_('Fiyat eklendi (site)', cell(r, 'İlan Başlığı'), d['Fiyat']);
      } else if (sitePrice && lastSite && lastSite !== sitePrice && sheetPrice !== sitePrice) {
        var old = cell(r, 'Fiyat');
        setCell(r, 'Eski Fiyat', old);
        setCell(r, 'Fiyat', d['Fiyat']);
        changed = true;
        stats.price++;
        if (parseInt(sitePrice, 10) < parseInt(snkDigits_(old) || '0', 10)) drops.push(r);
        lines.push('Fiyat değişti: ' + cell(r, 'İlan Başlığı') + ' ' + old + ' → ' + d['Fiyat']);
        if (!dry) snkLog_('Fiyat değişti (site)', cell(r, 'İlan Başlığı'), old + ' → ' + d['Fiyat']);
      }
      if (sitePrice && !dry) props.setProperty(priceKey, sitePrice);

      // Boş kalmış alanları siteden doldur
      var fill = {};
      ['Görsel URL', 'm²', 'Oda Sayısı', 'Bina Yaşı', 'Isınma'].forEach(function (h) {
        if (!cell(r, h) && d[h]) fill[h] = d[h];
      });
      var owner = cell(r, 'Danışman Bilgileri');
      var siteOwner = snkOwnerName_(d, advisors);
      if (siteOwner && (!owner || owner === 'Palmiye Yatırım')) {
        fill['Danışman Bilgileri'] = siteOwner;
        if (d['Danışmanın Telefon Numarası']) fill['Danışmanın Telefon Numarası'] = d['Danışmanın Telefon Numarası'];
      }
      if (Object.keys(fill).length) {
        Object.keys(fill).forEach(function (h) { setCell(r, h, fill[h]); });
        changed = true;
        stats.filled++;
        lines.push('Boş alanlar dolduruldu (' + Object.keys(fill).join(', ') + '): ' + cell(r, 'İlan Başlığı'));
      }
      if (changed) setCell(r, 'Son Güncelleme', now);
      return;
    }

    // Yeni ilan
    var obj = {};
    Object.keys(d).forEach(function (h) { if (h.charAt(0) !== '_') obj[h] = d[h]; });
    obj['Danışman Bilgileri'] = snkOwnerName_(d, advisors) || 'Palmiye Yatırım';
    obj['Konum'] = dry ? '' : snkCoords_(d._map);
    obj['Eklenme Tarihi'] = now;
    obj['Son Güncelleme'] = now;
    obj['İlan No'] = 'PLM-' + (++maxNo);
    newRows.push(obj);
    if (sitePrice && !dry) props.setProperty(priceKey, sitePrice);
    lines.push('Yeni ilan: ' + obj['İlan No'] + ' · ' + obj['Kategori'] + ' · ' + obj['İlan Başlığı'] + ' · ' + (obj['Fiyat'] || 'fiyat yok') + ' · ' + obj['Danışman Bilgileri']);
  });
  stats.added = newRows.length;

  // Siteden kalkanlar
  if (healthy) {
    values.forEach(function (row, r) {
      var link = cell(r, 'Site Linki');
      if (!link || site.listings[snkKey_(link)]) return;
      if (cell(r, 'Durum') !== 'Aktif') return;
      var note = String(notes[r] && notes[r][0] || '');
      if (note.indexOf(SNK_NOTE_KEEP) === 0) return;
      if (note.indexOf(SNK_NOTE_OFF) === 0) {
        // Daha önce Pasif yapılmıştı, danışman tekrar Aktif yapmış: kararına saygı
        noteWrites.push([r + 2, SNK_NOTE_KEEP + ' (' + now + ')']);
        return;
      }
      setCell(r, 'Durum', 'Pasif');
      setCell(r, 'Son Güncelleme', now);
      noteWrites.push([r + 2, SNK_NOTE_OFF + ' (' + now + ')']);
      stats.off++;
      lines.push('Pasif (siteden kalktı): ' + cell(r, 'İlan Başlığı') + ' · ' + cell(r, 'Danışman Bilgileri'));
      if (!dry) snkLog_('Durum: Pasif (siteden kalktı)', cell(r, 'İlan Başlığı'), cell(r, 'Danışman Bilgileri'));
    });
  } else if (!light) {
    lines.push('Uyarı: site tam okunamadı (' + (site.errors.join(', ') || keys.length + ' ilan, önceki ' + lastCount) + '), siteden kalkan kontrolü bu sefer atlandı.');
  }

  // 4) Yaz
  if (!dry) {
    writes.forEach(function (w) { sh.getRange(w[0], w[1]).setNumberFormat('@').setValue(w[2]); });
    noteWrites.forEach(function (w) { sh.getRange(w[0], map['Durum']).setNote(w[1]); });
    if (newRows.length) {
      newRows.forEach(function (o) {
        Object.keys(o).forEach(function (h) {
          if (!map[h]) { var c = sh.getLastColumn() + 1; sh.getRange(1, c).setValue(h); map[h] = c; }
        });
      });
      var w = sh.getLastColumn();
      var block = newRows.map(function (o) {
        var row = [];
        for (var i = 0; i < w; i++) row.push('');
        Object.keys(o).forEach(function (h) { row[map[h] - 1] = o[h] === undefined || o[h] === null ? '' : o[h]; });
        return row;
      });
      sh.getRange(sh.getLastRow() + 1, 1, block.length, w).setNumberFormat('@').setValues(block);
      newRows.forEach(function (o) { snkLog_('İlan eklendi (siteden)', o['İlan Başlığı'], [o['İlan No'], o['Fiyat'], o['Danışman Bilgileri']].filter(Boolean).join(' · ')); });
      snkNotifyNew_(newRows);
    }
    if (drops.length) snkNotifyDrops_(drops.map(function (r) {
      var o = {};
      Object.keys(map).forEach(function (h) { o[h] = String(values[r][map[h] - 1] || ''); });
      return o;
    }));
    if (healthy) props.setProperty('SNK_LAST_COUNT', String(keys.length));
    if (!light) props.setProperty('SNK_LAST_FULL_MS', String(Date.now()));
  }

  var summary = 'Sitede ' + keys.length + ' ilan. Yeni ' + stats.added + ', fiyat ' + stats.price + ', pasif ' + stats.off +
    ', tekrar aktif ' + stats.on + ', eşleştirilen ' + stats.linked + ', bilgisi tamamlanan ' + stats.filled + ', yeni danışman ' + stats.advisors + '.';
  if (!dry) {
    props.setProperty('SNK_LAST_RUN', now);
    props.setProperty('SNK_LAST_SUMMARY', summary);
    var any = stats.added + stats.price + stats.off + stats.on + stats.linked + stats.advisors;
    if (any || (!healthy && !light)) snkLog_('Site senkronu', '', summary + (healthy || light ? '' : ' (siteden kalkan kontrolü atlandı)'));
  }
  return { summary: summary, lines: lines };
}

// ---------- Siteyi okuma ----------

function snkCollect_(light) {
  var out = { listings: {}, members: [], errors: [] };
  var add = function (path, deal, group) {
    var k = snkKey_(path);
    if (!out.listings[k]) out.listings[k] = { deal: deal, group: group };
  };
  var cats = snkFetchAll_(SNK_CATEGORIES.map(function (c) { return c[0]; }));
  SNK_CATEGORIES.forEach(function (c) {
    var html = cats[c[0]];
    if (html === null) { out.errors.push(c[0]); return; }
    snkLinks_(html).forEach(function (p) { add(p, c[1], c[2]); });
  });
  if (light) return out;
  // Ekibimiz: danışmanlar ve yalnızca danışman sayfasında görünen ilanlar
  var team = snkFetchAll_(['/tr/ekibimiz'])['/tr/ekibimiz'];
  if (team === null) { out.errors.push('/tr/ekibimiz'); return out; }
  var re = /href="(?:https?:\/\/(?:www\.)?palmiyeyatirim\.com)?(\/tr\/ekibimiz\/[a-z0-9-]+)"/g;
  var m;
  var pages = [];
  while ((m = re.exec(team))) if (pages.indexOf(m[1]) < 0) pages.push(m[1]);
  var htmls = snkFetchAll_(pages);
  pages.forEach(function (pg) {
    var html = htmls[pg];
    if (html === null) { out.errors.push(pg); return; }
    var mem = snkParseMember_(html);
    if (mem.email) out.members.push(mem);
    snkLinks_(html).forEach(function (p) {
      add(p, /kiral/i.test(p) ? 'Kiralık' : 'Satılık', /arsa|tarla|arazi|parsel/.test(p) ? 'arsa' : /dukkan|isyeri|is-yeri|magaza|imalathane|ofis|depo/.test(p) ? 'isyeri' : 'emlak');
    });
  });
  return out;
}

// Yollar → { yol: html | null }  (aynı anda 20'şer istek)
function snkFetchAll_(paths) {
  var out = {};
  for (var i = 0; i < paths.length; i += 20) {
    var chunk = paths.slice(i, i + 20);
    var reqs = chunk.map(function (p) { return { url: SNK_ROOT + p, muteHttpExceptions: true, followRedirects: true }; });
    var res;
    try { res = UrlFetchApp.fetchAll(reqs); } catch (e) { res = []; }
    chunk.forEach(function (p, j) {
      var r = res[j];
      out[p] = r && r.getResponseCode() === 200 ? r.getContentText() : null;
    });
  }
  return out;
}

function snkLinks_(html) {
  var out = [];
  var re = /href="((?:https?:\/\/(?:www\.)?palmiyeyatirim\.com)?\/tr\/ilan-detay\/[^"#?]+)"/g;
  var m;
  while ((m = re.exec(html))) {
    var p = snkKey_(m[1]);
    if (out.indexOf(p) < 0) out.push(p);
  }
  return out;
}

// Link → karşılaştırma anahtarı: "/tr/ilan-detay/..."
function snkKey_(url) {
  return String(url || '').trim().replace(/^https?:\/\/(www\.)?palmiyeyatirim\.com/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
}

function snkParseMember_(html) {
  var box = (html.split('property-info-box')[1] || '');
  var name = snkDecode_((box.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
  var email = ((box.match(/mailto:([^"?]+)/) || [])[1] || '').trim().toLowerCase();
  var tel = (box.match(/href="tel:([0-9+ ]+)"/) || [])[1] || '';
  return { name: name, email: email, phone: tel };
}

function snkParseListing_(html, path, deal, group) {
  var title = snkDecode_((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]);
  // Fiyat: "<h3>3.300.000 TL</h3>" (bazı ilanlarda "80.000 TL TL" gibi tekrar olabiliyor)
  var pm = html.match(/<h3[^>]*>\s*([0-9][0-9.,]*)\s*(TL|₺|USD|EUR|\$|€|£)/);
  var price = pm ? pm[1] + ' ' + (pm[2] === '₺' ? 'TL' : pm[2]) : '';
  if (!snkDigits_(price).replace(/0/g, '')) price = '';
  var box = (html.match(/property-amenities-box[\s\S]*?<\/ul>/) || [''])[0];
  var lis = [];
  var re = /<li[^>]*>([\s\S]*?)<\/li>/g;
  var m;
  while ((m = re.exec(box))) lis.push(snkDecode_(m[1]));
  var descRaw = (html.match(/about-property-content">([\s\S]*?)<div class="about-property-cta"/) || [])[1] || '';
  var desc = snkDecode_(descRaw);
  var imgs = [];
  var ri = /(?:src|href|data-src)="([^"]*\/uploads\/[^"]+\.(?:webp|jpe?g|png))"/gi;
  while ((m = ri.exec(html))) {
    var u = m[1].replace(/^http:/, 'https:').replace(/storage\/+uploads/, 'storage/uploads');
    if (imgs.indexOf(u) < 0) imgs.push(u);
  }
  var seller = html.split('Satıcı Bilgileri')[1] || '';
  seller = seller.split('property-price')[0].slice(0, 4000);
  var agent = snkDecode_((seller.match(/<h5[^>]*>([\s\S]*?)<\/h5>/) || [])[1]);
  if (/bilgisi yok/i.test(agent)) agent = '';
  var agentEmail = agent ? ((seller.match(/([a-z0-9._%+-]+@palmiyeyatirim\.com)/i) || [])[1] || '').toLowerCase() : '';
  var agentTel = agent ? ((seller.match(/href="tel:([0-9+ ]+)"/) || [])[1] || (seller.match(/>\s*(0\d{10})\s*</) || [])[1] || '') : '';
  var mapUrl = (html.match(/https:\/\/maps\.app\.goo\.gl\/[A-Za-z0-9]+/) || [''])[0];

  var row = { size: '', rooms: '', floor: '', age: '', heating: '', imar: '' };
  var feats = [];
  var facts = [];
  lis.forEach(function (li) {
    var kv = li.match(/^([^:]+?)\s*:\s*(.*)$/);
    var key = kv ? kv[1].trim() : '';
    var val = kv ? kv[2].trim() : '';
    if (!row.size && /^[\d.,]+\s*m²$/.test(li)) row.size = li.replace(/\s*m²$/, '').replace(/\./g, '');
    else if (!row.rooms && /^\d+(\.5)?\+\d+$/.test(li)) row.rooms = li;
    else if (/^Bulunduğu Kat$/i.test(key)) row.floor = val;
    else if (/^Bina yaşı/i.test(li)) row.age = li.replace(/^Bina yaşı\s*/i, '');
    else if (/^Isıtma/i.test(li)) row.heating = val || li.replace(/^Isıtma\s*\(?/i, '').replace(/\)$/, '');
    else if (/^İmar Durumu$/i.test(key)) row.imar = val;
    else if (kv && /^takas$/i.test(key)) { if (/var|evet/i.test(val)) feats.push('Takas'); }
    else if (kv && /^(var|evet)$/i.test(val)) feats.push(key.replace(/içeresinde|içerisinde/i, 'içinde'));
    else if (kv && /^(yok|hayır)$/i.test(val)) { /* olumsuzlar yazılmaz */ }
    else if (kv) facts.push(key + ': ' + val);
    else facts.push(li);
  });
  if (!row.size) { var ms = title.match(/(\d[\d.]*)\s*m(?:2|²)/i); if (ms) row.size = ms[1].replace(/\./g, ''); }
  if (!row.rooms) { var mr = title.match(/(?:^|[^\d])(\d)\s*\+\s*(\d)(?!\d)/); if (mr) row.rooms = mr[1] + '+' + mr[2]; }
  var text = desc || title;
  if (facts.length) text += '\n\n' + facts.join(' · ');

  return {
    'İlan Başlığı': title,
    'Fiyat': price,
    'Kategori': deal + ' ' + snkKind_(group, title),
    'İmar Durumu': row.imar,
    'm²': row.size,
    'Açıklama': text,
    'Görsel URL': imgs.slice(0, 20).join('|||'),
    'Danışmanın Telefon Numarası': agentTel ? snkPhone_(agentTel) : '',
    'Durum': 'Aktif',
    'Bölge': snkRegion_(title, desc),
    'Mahalle': snkNeighborhood_(title),
    'Oda Sayısı': row.rooms,
    'Kat': row.floor,
    'Bina Yaşı': row.age,
    'Isınma': row.heating,
    'Özellikler': feats.join(', '),
    'Site Linki': SNK_ROOT + path,
    '_sellerName': agent,
    '_sellerEmail': agentEmail,
    '_sellerTel': agentTel,
    '_map': mapUrl,
  };
}

function snkKind_(group, title) {
  var t = snkLower_(title);
  if (group === 'isyeri' || /dükkan|dukkan|işyeri|isyeri|iş yeri|mağaza|imalathane|depo|ofis|hangar/.test(t)) return 'Dükkan / İşyeri';
  if (/komple bina|\bbina\b/.test(t) && !/binada|binanın/.test(t)) return 'Bina';
  if (group === 'arsa' || /arsa|parsel|tarla|bahçe arazi|zeytinlik|arazi/.test(t)) return /tarla|zeytinlik|arazi/.test(t) ? 'Tarla / Bahçe' : 'Arsa';
  // "müstakil binada 2+1 daire", "dubleks daire", "bahçe katı daire" gibi başlıklar dairedir
  if (/da[iı]re/.test(t) && !/villa/.test(t)) return 'Daire';
  if (/villa|müstakil|mustakil|dubleks|tripleks|çiftlik ?evi/.test(t)) return 'Villa / Müstakil';
  return 'Daire';
}

// Önce başlığa bakar, sonra açıklamaya. Yalova dışı (Pendik, Bursa vb.) ilanlarda boş döner.
function snkRegion_(title, desc) {
  var towns = ['Çiftlikköy', 'Altınova', 'Kaytazdere', 'Tavşanlı', 'Çavuşçiftliği', 'Çınarcık', 'Termal', 'Armutlu', 'Teşvikiye', 'Esenköy', 'Koruköy', 'Kocadere', 'Akköy', 'Gökçedere'];
  var map = { 'Kaytazdere': 'Altınova', 'Tavşanlı': 'Altınova', 'Çavuşçiftliği': 'Altınova', 'Teşvikiye': 'Çınarcık', 'Esenköy': 'Çınarcık', 'Koruköy': 'Çınarcık', 'Kocadere': 'Çınarcık', 'Akköy': 'Merkez', 'Gökçedere': 'Termal' };
  var center = /merkez|bahçelievler|süleymanbey|süleyman bey|adnan menderes|kadıköy|bağlarbaşı|gazi ?osman|rüstempaşa|fevzi çakmak|dere mah/;
  var outside = /pendik|istanbul|kocaeli|karamürsel|bursa|orhangazi|gemlik|izmit/;
  var town = function (t) {
    for (var i = 0; i < towns.length; i++) if (t.indexOf(snkLower_(towns[i])) >= 0) return map[towns[i]] || towns[i];
    return '';
  };
  var t = snkLower_(title);
  var d = snkLower_(desc);
  if (town(t)) return town(t);
  if (outside.test(t)) return '';
  if (center.test(t)) return 'Merkez';
  if (outside.test(d.slice(0, 300))) return '';
  return town(d) || (center.test(d) ? 'Merkez' : '');
}

function snkNeighborhood_(title) {
  var m = String(title).match(/((?:\d+\s)?[A-Za-zÇĞİÖŞÜçğıöşü]+(?:\s[A-Za-zÇĞİÖŞÜçğıöşü]+)?)\s+(?:MAHALLESİ|MAHALLESI|Mahallesi|mahallesi|MAH\.|Mah\.|MH\.|Mh\.)/);
  if (!m) return '';
  var words = m[1].split(/\s+/).filter(function (w) { return !/^(yalova|merkez|satılık|satilik|kiralık|kiralik|ve|de|da|çiftlikköy|altınova|çınarcık)$/i.test(snkLower_(w)); });
  return snkNiceName_(words.join(' '));
}

// Kısa Google Haritalar bağlantısından koordinat (bulunamazsa boş)
function snkCoords_(shortUrl) {
  if (!shortUrl) return '';
  try {
    var url = shortUrl;
    for (var i = 0; i < 3; i++) {
      var res = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
      var h = res.getHeaders();
      var loc = h['Location'] || h['location'];
      var text = loc || res.getContentText().slice(0, 4000);
      var m = String(text).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || String(text).match(/[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)\+?\s*(-?\d+\.\d+)/) || String(text).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || String(text).match(/\/search\/(-?\d+\.\d+),\+?(-?\d+\.\d+)/);
      if (m) return Number(m[1]).toFixed(5) + ', ' + Number(m[2]).toFixed(5);
      if (!loc) break;
      url = loc;
    }
  } catch (e) { /* önemsiz */ }
  return '';
}

// ---------- Sheet yardımcıları ----------

function snkListingSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var byName = ss.getSheetByName('İlanlar');
  if (byName) return byName;
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) {
    if (all[i].getLastColumn() < 1) continue;
    var head = all[i].getRange(1, 1, 1, Math.min(all[i].getLastColumn(), 40)).getValues()[0];
    if (head.indexOf('İlan Başlığı') !== -1) return all[i];
  }
  return all[0];
}

function snkHeaderMap_(sh) {
  var map = {};
  if (!sh || sh.getLastColumn() < 1) return map;
  sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].forEach(function (h, i) {
    h = String(h).trim();
    if (h && !map[h]) map[h] = i + 1;
  });
  return map;
}

function snkAdvisors_(sh) {
  var out = { byEmail: {}, byName: {} };
  if (!sh || sh.getLastRow() < 2) return out;
  var map = snkHeaderMap_(sh);
  sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues().forEach(function (row) {
    var a = {
      email: String(map['E-posta'] ? row[map['E-posta'] - 1] : '').trim().toLowerCase(),
      name: String(map['Ad Soyad'] ? row[map['Ad Soyad'] - 1] : '').trim(),
    };
    if (a.email) out.byEmail[a.email] = a;
    if (a.name) out.byName[snkFold_(a.name)] = a;
  });
  return out;
}

// İlanın danışman adı: Danışmanlar'daki yazılışı (uygulama ada göre eşleştirir)
function snkOwnerName_(d, advisors) {
  if (!d._sellerName) return '';
  var a = (d._sellerEmail && advisors.byEmail[d._sellerEmail]) || advisors.byName[snkFold_(d._sellerName)];
  return a && a.name ? a.name : snkNiceName_(d._sellerName);
}

function snkLog_(action, title, detail) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Hareketler');
  if (!sh) {
    sh = ss.insertSheet('Hareketler');
    sh.appendRow(['Tarih', 'Kim', 'İşlem', 'İlan', 'Detay']);
    sh.setFrozenRows(1);
  }
  sh.appendRow([snkNow_(), SNK_WHO, action, title || '', detail || '']);
}

// Talebi eşleşen danışmanlara ve ofis haberlerine bildirim (diğer dosyadaki fonksiyonlar varsa)
// Her senkronda en fazla: herkese 1 "yeni ilanlar" bildirimi + talebi eşleşen danışmana 1 bildirim.
function snkNotifyNew_(rows) {
  try {
    if (typeof sendPush_ !== 'function' || !rows.length) return;
    var priceText = function (o) {
      var p = parseInt(snkDigits_(o['Fiyat']) || '0', 10);
      return p ? p.toLocaleString('tr-TR') + ' TL' : '';
    };
    var short = function (o) { return String(o['İlan Başlığı']).slice(0, 45); };
    if (typeof matchRecipients_ === 'function' && typeof sendPushEach_ === 'function') {
      var counts = {};
      var titles = {};
      rows.forEach(function (o) {
        var c = matchRecipients_(o, '');
        Object.keys(c).forEach(function (email) {
          counts[email] = (counts[email] || 0) + c[email];
          (titles[email] = titles[email] || []).push(short(o));
        });
      });
      Object.keys(counts).forEach(function (email) {
        var n = counts[email];
        var t = titles[email];
        sendPush_([email], false, {
          title: 'Müşterine uyan ilan',
          body: (n > 1 ? n + ' talebine uyan yeni ilan: ' : '') + t.slice(0, 2).join(' · ') + (t.length > 2 ? ' ve ' + (t.length - 2) + ' ilan daha' : ''),
          url: '/#/talepler',
          tag: 'match',
        });
      });
    }
    var one = rows[0];
    sendPush_(null, true, rows.length === 1 ? {
      title: 'Yeni ilan (site)',
      body: [one['İlan Başlığı'], priceText(one), one['Danışman Bilgileri']].filter(Boolean).join(' · '),
      url: '/#/?filtre=yeni',
      tag: 'news-add',
    } : {
      title: rows.length + ' yeni ilan (site)',
      body: rows.slice(0, 2).map(short).join(' · ') + (rows.length > 2 ? ' ve ' + (rows.length - 2) + ' ilan daha' : ''),
      url: '/#/?filtre=yeni',
      tag: 'news-add',
    });
  } catch (e) {
    snkLog_('Bildirim hatası (site senkronu)', '', String(e).slice(0, 200));
  }
}

// Sheet'te Site Linki olan ilanların anahtarları (durumu ne olursa olsun)
function snkKnownKeys_() {
  var sh = snkListingSheet_();
  var map = snkHeaderMap_(sh);
  var out = {};
  if (!map['Site Linki'] || sh.getLastRow() < 2) return out;
  sh.getRange(2, map['Site Linki'], sh.getLastRow() - 1, 1).getDisplayValues().forEach(function (v) {
    if (v[0]) out[snkKey_(v[0])] = true;
  });
  return out;
}

// Sitede fiyatı düşen ilan: talebi uyan danışmana bildirim (uygulamadan fiyat düşürmeyle aynı)
function snkNotifyDrops_(rows) {
  try {
    if (typeof sendPush_ !== 'function' || typeof matchRecipients_ !== 'function') return;
    rows.forEach(function (o) {
      var c = matchRecipients_(o, '');
      var p = parseInt(snkDigits_(o['Fiyat']) || '0', 10);
      Object.keys(c).forEach(function (email) {
        sendPush_([email], false, {
          title: 'Fiyat düştü',
          body: String(o['İlan Başlığı']).slice(0, 60) + (p ? ' · ' + p.toLocaleString('tr-TR') + ' TL' : ''),
          url: '/#/talepler',
          tag: 'drop',
        });
      });
    });
  } catch (e) {
    snkLog_('Bildirim hatası (site senkronu)', '', String(e).slice(0, 200));
  }
}

// ---------- Metin yardımcıları ----------

function snkNow_() {
  return Utilities.formatDate(new Date(), SNK_TZ, 'yyyy-MM-dd HH:mm');
}
function snkLower_(s) {
  return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}
function snkFold_(s) {
  return snkLower_(s).replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/\s+/g, ' ').trim();
}
function snkDigits_(s) {
  return String(s || '').replace(/[,.]\d{1,2}(?=\s*(TL|₺)?\s*$)/, '').replace(/[^0-9]/g, '');
}
// "OĞUZHAN BAYRAM KANDAL" → "Oğuzhan Bayram Kandal" (zaten karışık yazılmışsa dokunmaz)
function snkNiceName_(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (!s || s !== s.toLocaleUpperCase('tr') && s !== s.toLocaleLowerCase('tr')) return s;
  return s.toLocaleLowerCase('tr').replace(/(^|[\s'-])(\S)/g, function (m, a, c) { return a + c.toLocaleUpperCase('tr'); });
}
function snkPhone_(tel) {
  var d = String(tel || '').replace(/\D/g, '');
  if (d.length === 12 && d.indexOf('90') === 0) d = d.slice(2);
  if (d.length === 10) d = '0' + d;
  return d.length === 11 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7, 9) + ' ' + d.slice(9) : String(tel || '');
}
function snkInvite_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var out = '';
  for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}
function snkDecode_(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
