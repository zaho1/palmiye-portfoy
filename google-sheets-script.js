// Google Apps Script for Palmiye Portföy (v4: kişisel hesaplar, bildirimler, müşteri takibi)
// Bu script'i Google Sheets > Uzantılar > Apps Script altına yapıştırın.
// Dağıt > Dağıtımları yönet > düzenle > "Yeni sürüm" seçip kaydedin (adres değişmez).
// Erişim: "Herkes" (Anyone). İlk çalıştırmada Google izin isteyebilir (e-posta/harici istek izni: izin verin).
// Kurulum adımları için repodaki KURULUM_V4.md dosyasına bakın.
//
// Sayfalar:
//   İlanlar sayfası        : ilk sayfa. Sütunlar başlık adından bulunur, eksik başlık sona eklenir.
//   Talepler               : müşteri talepleri (+ Sonraki Arama, Son Görüşme, Görüşme Notu)
//   Hareketler             : kim, ne zaman, hangi ilanda ne yaptı
//   Satışlar               : satış / kiralama kayıtları
//   Mal Sahipleri          : ofis içi mal sahibi bilgileri (yalnızca giriş yapmış danışmanlar okur)
//   Danışmanlar            : hesaplar (e-posta, ad, telefon, rol, aktif, davet kodu, şifre özeti)
//   Bildirim Abonelikleri  : telefonların bildirim kayıtları

// ---------- AYARLAR ----------
// Eski ortak ofis şifresi: yalnızca "zorunlu giriş" açılmadan önce, eski uygulama sürümleri için.
var OFFICE_KEY = 'Palmiye2026!';
// Bildirimler: Vercel'deki /api/send adresi ve gizli anahtar (Vercel'de PUSH_SECRET ile aynı olmalı).
var PUSH_URL = '';     // örn. 'https://palmiye-portfoy.vercel.app/api/send'
var PUSH_SECRET = '';  // uzun rastgele bir metin
var SITE_URL = 'https://palmiye-portfoy.vercel.app';
var TZ = 'Europe/Istanbul';
var TOKEN_DAYS = 90;
var STALE_DAYS = 30;
var VERSION = 4;

// Hesap listesi: kurulum() bu listeden "Danışmanlar" sayfasını doldurur (olanlara dokunmaz).
// [e-posta, ad soyad, telefon, rol]  rol: 'Yönetici' veya 'Danışman'
var ADVISORS = [
  ['ilbey@palmiyeyatirim.com', 'İlbey Faruk Nergiz', '0535 014 77 69', 'Yönetici'],
  ['zahit@palmiyeyatirim.com', 'Nureddin Zahit Arıduru', '0505 146 59 49', 'Yönetici'],
  ['omer@palmiyeyatirim.com', 'Ömer Nergiz', '0532 465 03 15', 'Yönetici'],
  // Sitedeki "Ekibimiz" sayfasından (palmiyeyatirim.com)
  ['ali.bilgi@palmiyeyatirim.com', 'Ali Bilgi', '0538 483 79 77', 'Danışman'],
  ['aydin.kahveci@palmiyeyatirim.com', 'Aydın Kahveci', '0539 668 38 05', 'Danışman'],
  ['kubra.ozkaya@palmiyeyatirim.com', 'Kübra Özkaya', '0541 130 49 77', 'Danışman'],
  ['aytekinsuzen@palmiyeyatirim.com', 'Aytekin Süzen', '0532 609 90 20', 'Danışman'],
  ['ozgur.kartal@palmiyeyatirim.com', 'Özgür Kartal', '0553 029 09 55', 'Danışman'],
  ['fatma.saka@palmiyeyatirim.com', 'Fatma Saka', '0535 418 53 98', 'Danışman'],
  ['hasan.gurses@palmiyeyatirim.com', 'Hasan Gürses', '0532 698 67 57', 'Danışman'],
  ['abdullah.aydin@palmiyeyatirim.com', 'Abdullah Aydın', '0535 083 46 00', 'Danışman'],
  ['halit.aydin@palmiyeyatirim.com', 'Halit Aydın', '0536 547 17 00', 'Danışman'],
  ['ersin.aktarli@palmiyeyatirim.com', 'Ersin Aktarli', '0530 851 21 96', 'Danışman'],
  ['enes.pinarbasi@palmiyeyatirim.com', 'Enes Pınarbaşı', '0506 486 29 43', 'Danışman'],
  ['ayhan.ak@palmiyeyatirim.com', 'Ayhan Ak', '0537 612 20 70', 'Danışman'],
  ['salih.gundas@palmiyeyatirim.com', 'Salih Gündaş', '0533 504 82 41', 'Danışman'],
  ['suleyman.erdogan@palmiyeyatirim.com', 'Süleyman Erdoğan', '0542 774 05 61', 'Danışman'],
  ['muratakoz@palmiyeyatirim.com', 'Murat Aköz', '0551 163 77 77', 'Danışman'],
  ['fatma.ulugol@palmiyeyatirim.com', 'Fatma Ulugöl', '0533 328 33 17', 'Danışman'],
  ['emine.erden@palmiyeyatirim.com', 'Emine Erden', '0507 991 60 57', 'Danışman'],
  ['emel.demirtas@palmiyeyatirim.com', 'Emel Demirtaş', '0532 462 75 14', 'Danışman'],
];

var ADV_HEADERS = ['E-posta', 'Ad Soyad', 'Telefon', 'Rol', 'Aktif', 'Davet Kodu', 'Şifre Özeti', 'Tuz', 'Son Giriş'];
var SUB_HEADERS = ['E-posta', 'Endpoint', 'p256dh', 'auth', 'Cihaz', 'Tarih', 'Haberler'];
// Emsaller: danışmanların elle girdiği piyasa emsalleri (ör. sahibinden'de görülen benzer ilanlar)
var COMP_HEADERS = ['Emsal No', 'Tarih', 'İlan', 'Kaynak', 'Link', 'Kategori', 'Bölge', 'Mahalle', 'm²', 'Oda', 'Fiyat', 'Durum', 'Not', 'Ekleyen', 'E-posta'];
// İlan düzenleme ekranında değiştirilebilen sütunlar (fiyat ayrı işlemle, danışman yalnızca yöneticide)
var EDIT_FIELDS = ['İlan Başlığı', 'Kategori', 'm²', 'Açıklama', 'Görsel URL', 'Bölge', 'Mahalle', 'Oda Sayısı', 'Kat', 'Bina Yaşı', 'Isınma', 'Özellikler', 'Sahibinden Linki', 'Danışmanın Telefon Numarası', 'İmar Durumu', 'Ada/Parsel'];
// İlan fotoğrafları bu Drive klasörüne kaydedilir (linki olan herkes görüntüleyebilir)
var PHOTO_FOLDER = 'Palmiye İlan Fotoğrafları';
// Parsel ve imar kartında düzenlenebilen ilan sütunları
var PARCEL_FIELDS = ['Ada/Parsel', 'Mahalle', 'İmar Durumu', 'TAKS', 'KAKS (Emsal)', 'Maks. Kat', 'İmar Notu'];

// ---------- Yardımcılar ----------

function now_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
}
function today_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// İlan sayfası: sekme sırası değişse de (ör. Danışmanlar öne alınsa) doğru sayfayı bulur.
// Önce adı "İlanlar", yoksa başlık satırında "İlan Başlığı" olan ilk sayfa, o da yoksa ilk sayfa.
function listingSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var byName = ss.getSheetByName('İlanlar');
  if (byName) return byName;
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) {
    var sh = all[i];
    if (sh.getLastColumn() < 1) continue;
    var head = sh.getRange(1, 1, 1, Math.min(sh.getLastColumn(), 30)).getValues()[0];
    if (head.indexOf('İlan Başlığı') !== -1) return sh;
  }
  return all[0];
}

// Adıyla sayfa; yoksa verilen başlıklarla oluşturur.
function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

// Başlık -> sütun numarası (1 tabanlı). Eksik başlıklar sona eklenir.
function headerMap_(sh, names) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var map = {};
  headers.forEach(function (h, i) { if (h) map[h] = i + 1; });
  (names || []).forEach(function (n) {
    if (!map[n]) {
      lastCol = sh.getLastColumn() + 1;
      sh.getRange(1, lastCol).setValue(n);
      map[n] = lastCol;
    }
  });
  return map;
}

// Bir nesneyi başlıklara göre yeni satır olarak yazar. Tarih sütunları düz metin kalır (CSV'de ISO görünsün diye).
function appendObject_(sh, obj) {
  var keys = Object.keys(obj);
  var map = headerMap_(sh, keys);
  var width = sh.getLastColumn();
  var row = [];
  for (var i = 0; i < width; i++) row.push('');
  keys.forEach(function (k) { row[map[k] - 1] = obj[k] === undefined || obj[k] === null ? '' : obj[k]; });
  var r = sh.getLastRow() + 1;
  var range = sh.getRange(r, 1, 1, width);
  range.setNumberFormat('@');
  range.setValues([row]);
  return r;
}

// Telefonda kalmış eski/yanlış yazılmış kendi adı ("Nunan efe aksoy") listedeki güncel adla değiştirilir.
// Başka bir danışmanın adı ya da listede olmayan bir ad (ör. "Palmiye Yatırım") olduğu gibi kalır.
function ownName_(g, name) {
  name = String(name || '').trim();
  if (!g.advisor) return name;
  if (!name) return g.advisor.name;
  if (advisorByName_(name)) return name;
  var a = foldName_(name), b = foldName_(g.advisor.name);
  return editDistance_(a, b) <= 3 ? g.advisor.name : name;
}
function editDistance_(a, b) {
  var prev = [];
  for (var j = 0; j <= b.length; j++) prev.push(j);
  for (var i = 1; i <= a.length; i++) {
    var cur = [i];
    for (var k = 1; k <= b.length; k++) {
      cur.push(Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1)));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Satırın "Ekleyen" (uygulamadan ekleyenin e-postası) değeri
function addedByAt_(sh, map, row) {
  return map['Ekleyen'] ? String(sh.getRange(row, map['Ekleyen']).getDisplayValue()).trim() : '';
}

function findRowByTitle_(sh, map, title) {
  var col = map['İlan Başlığı'];
  if (!col) return -1;
  var values = sh.getRange(1, col, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === String(title).trim()) return i + 1;
  }
  return -1;
}

function setCells_(sh, row, map, obj) {
  Object.keys(obj).forEach(function (k) {
    var cell = sh.getRange(row, map[k]);
    // Durum sütununda sadece Aktif/Pasif'e izin veren doğrulama var; Satıldı/Silindi yazılamıyor, işlem sessizce başarısız oluyordu
    if (sh.getName() !== 'Danışmanlar') cell.clearDataValidations(); // Danışmanlar'daki Aktif açılır listesi korunur
    cell.setNumberFormat('@');
    cell.setValue(obj[k]);
  });
}

function log_(who, action, title, detail) {
  var sh = sheet_('Hareketler', ['Tarih', 'Kim', 'İşlem', 'İlan', 'Detay']);
  sh.appendRow([now_(), who || '', action, title || '', detail || '']);
}

function readSheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  return readRows_(sh);
}

// Başlangıçtaki iki geçici ilanı (Site Linki ve Eklenme Tarihi boş olanlar) Silindi yapıp gizler. Bir kerelik.
function geciciIlanlariSil() {
  var sh = listingSheet_();
  var map = headerMap_(sh, ['Durum', 'Son Güncelleme', 'Site Linki', 'Eklenme Tarihi']);
  var n = 0;
  readRows_(sh).forEach(function (r) {
    if (!String(r['İlan Başlığı'] || '').trim()) return;
    if (String(r['Site Linki'] || '').trim() || String(r['Eklenme Tarihi'] || '').trim()) return;
    setCells_(sh, r._row, map, { 'Durum': 'Silindi', 'Son Güncelleme': now_() });
    sh.hideRows(r._row);
    n++;
    log_('sistem', 'Geçici ilan silindi', r['İlan Başlığı'], '');
  });
  return n;
}

// Uygulamadan silinen (Durum = Silindi) ilanların satırlarını İlanlarım sayfasında gizler.
// Satır silinmez: satır sırasına bağlı ilan ID'leri kaymasın diye. Bir kerelik çalıştırmak yeterli.
function silinenleriGizle() {
  geciciIlanlariSil(); // baştaki geçici ilanlar varsa önce onları Silindi yapar
  var sh = listingSheet_();
  var rows = readRows_(sh);
  var n = 0;
  rows.forEach(function (r) {
    if (String(r['Durum'] || '').trim() === 'Silindi') { sh.hideRows(r._row); n++; }
  });
  log_('sistem', 'Silinen ilanlar gizlendi', String(n), '');
  return n;
}

// Danışmanlar sayfasındaki "Aktif" sütununa Evet/Hayır açılır listesi koyar (Sheet'ten tek tıkla aktif/pasif). Bir kerelik çalıştırın.
function aktifListesiniKur() {
  var sh = sheet_('Danışmanlar', ADV_HEADERS);
  var map = headerMap_(sh, ADV_HEADERS);
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(['Evet', 'Hayır'], true).setAllowInvalid(false).build();
  sh.getRange(2, map['Aktif'], 500, 1).setDataValidation(rule);
  return 'Aktif sütununa Evet/Hayır listesi eklendi.';
}

function readRows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getDataRange().getDisplayValues();
  var headers = values[0];
  return values.slice(1).map(function (row, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h, j) { o[String(h).trim()] = row[j]; });
    return o;
  });
}

function lowerTr_(s) {
  return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}
function digits_(s) {
  return String(s || '').replace(/[^0-9]/g, '');
}
function parsePrice_(s) {
  var d = digits_(s);
  return d ? parseInt(d, 10) : 0;
}
function parseSize_(s) {
  var m = String(s || '').replace(',', '.').match(/[0-9.]+/);
  return m ? Math.round(parseFloat(m[0].replace(/\.(?=\d{3})/g, ''))) : 0;
}
// İsim karşılaştırması: büyük/küçük harf ve Türkçe karakter farkı önemsiz ("Ersin Aktarlı" = "ersin aktarli")
function foldName_(s) {
  return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}
// İlanın durumunu/fiyatını/bilgisini değiştirebilir mi: ilanın danışmanı, ilanı uygulamadan ekleyen veya yönetici
function canManage_(g, ownerName, addedBy) {
  if (g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1) return { ok: true };
  if (!g.advisor) return { ok: false, message: 'Bu işlem için kişisel hesabınızla giriş yapın.' };
  if (foldName_(ownerName) === foldName_(g.advisor.name)) return { ok: true };
  if (addedBy && String(addedBy).trim().toLowerCase() === g.advisor.email) return { ok: true };
  return { ok: false, message: 'Bu ilanda değişikliği yalnızca danışmanı (' + (ownerName || 'atanmamış') + ') ve yöneticiler yapabilir.' };
}
// Kalıcı ilan numarası: "İlan No" sütunu. Boş satırlara, eski sıra numarasıyla aynı (PLM-101 + sıra) numara verilir;
// o numara başka satırda kullanılıyorsa en büyük numaradan devam edilir. Satır sırası değişse de numara satırla gider.
function ilanNoAta_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 0;
  try {
    var sh = listingSheet_();
    var map = headerMap_(sh, ['İlan No']);
    var rows = readRows_(sh);
    var used = {};
    var max = 100;
    var idx = 0;
    var missing = [];
    rows.forEach(function (r) {
      var filled = Object.keys(r).some(function (k) { return k !== '_row' && k !== 'İlan No' && String(r[k]).trim(); });
      if (!filled) return;
      var expected = 101 + idx;
      idx++;
      var cur = String(r['İlan No'] || '').trim();
      if (cur) {
        used[cur] = true;
        var n = parseInt(cur.replace(/\D/g, ''), 10);
        if (n > max) max = n;
      } else missing.push({ row: r._row, expected: expected });
    });
    missing.forEach(function (m) {
      var id = 'PLM-' + m.expected;
      if (used[id]) id = 'PLM-' + (max + 1);
      var n = parseInt(id.replace(/\D/g, ''), 10);
      if (n > max) max = n;
      used[id] = true;
      setCells_(sh, m.row, map, { 'İlan No': id });
    });
    return missing.length;
  } finally {
    lock.releaseLock();
  }
}
// Bir kez çalıştırılır: mevcut ilanlara bugünkü numaralarıyla aynı kalıcı numarayı yazar
function ilanNoKur() {
  return ilanNoAta_();
}

function photoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* silinmişse yeniden açılır */ }
  }
  var folder = DriveApp.createFolder(PHOTO_FOLDER);
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  props.setProperty('PHOTO_FOLDER_ID', folder.getId());
  return folder;
}
// data:image/jpeg;base64,... → Drive'da dosya → görüntülenebilir link
function savePhoto_(dataUrl, label) {
  var m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('Geçersiz fotoğraf');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 6 * 1024 * 1024) throw new Error('Fotoğraf çok büyük');
  var ext = m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg';
  var name = (label || 'ilan') + '-' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
  var file = photoFolder_().createFile(Utilities.newBlob(bytes, m[1], name));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

// Bir kez çalıştırılır: Sheet'e metin (base64) olarak yazılmış eski fotoğrafları Drive'a taşır, hücreye link yazar
function fotolariDriveTasi() {
  var sh = listingSheet_();
  var map = headerMap_(sh, ['Görsel URL']);
  var moved = 0;
  readRows_(sh).forEach(function (r) {
    var raw = String(r['Görsel URL'] || '');
    if (raw.indexOf('data:') === -1) return;
    var urls = raw.split('|||').map(function (u) {
      u = u.trim();
      if (u.indexOf('data:') !== 0) return u;
      moved++;
      return savePhoto_(u, 'tasinan');
    }).filter(Boolean);
    setCells_(sh, r._row, map, { 'Görsel URL': urls.join('|||') });
  });
  return moved;
}

// İlan başlığı değişince ona bağlı kayıtlar (mal sahibi, geçmiş, emsal) yeni başlığa taşınır
function renameTitle_(oldTitle, newTitle) {
  [['Mal Sahipleri', 'İlan Başlığı'], ['Hareketler', 'İlan'], ['Emsaller', 'İlan']].forEach(function (pair) {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(pair[0]);
    if (!sh || sh.getLastRow() < 2) return;
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
    var col = head.indexOf(pair[1]) + 1;
    if (!col) return;
    var range = sh.getRange(2, col, sh.getLastRow() - 1, 1);
    var vals = range.getValues();
    var changed = false;
    vals.forEach(function (v) {
      if (String(v[0]).trim() === String(oldTitle).trim()) { v[0] = newTitle; changed = true; }
    });
    if (changed) range.setValues(vals);
  });
}

// Saatlik: eklendikten 24 saat sonra hâlâ fotoğrafsız olan aktif ilanlar için ilanı ekleyene bir kez bildirim
function fotoHatirlat() {
  var sh = listingSheet_();
  var map = headerMap_(sh, ['Foto Hatırlatma']);
  var nowMs = new Date().getTime();
  readRows_(sh).forEach(function (r) {
    if (String(r['Durum'] || '').trim() !== 'Aktif') return;
    if (String(r['Görsel URL'] || '').trim()) return;
    if (String(r['Foto Hatırlatma'] || '').trim()) return;
    var m = String(r['Eklenme Tarihi'] || '').match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return;
    var added = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
    var hours = (nowMs - added) / 3600000;
    if (hours < 24 || hours > 24 * 7) return;
    var email = String(r['Ekleyen'] || '').trim();
    if (!email) {
      var adv = advisorByName_(r['Danışman Bilgileri']);
      email = adv ? adv.email : '';
    }
    if (email) {
      sendPush_([email], false, {
        title: 'Fotoğraf Hatırlatması',
        body: listingLine_(r, false) + ', fotoğraf eklenmedi',
        url: r['İlan No'] ? '/#/duzenle/' + encodeURIComponent(r['İlan No']) : '/#/benim',
        tag: 'photo-' + (r['İlan No'] || r._row),
      });
    }
    setCells_(sh, r._row, map, { 'Foto Hatırlatma': now_() });
  });
}
// Bir kez çalıştırılır: fotoHatirlat'ı saatte bir çalıştıran zamanlayıcıyı kurar
function fotoHatirlatmaKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'fotoHatirlat') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('fotoHatirlat').timeBased().everyHours(1).create();
  return 'kuruldu';
}

function kindOf_(category) {
  return String(category || '').replace(/satılık|kiralık/gi, '').trim();
}

// ---------- Bildirim metinleri: hepsi "Kişi: Satılık daire, Merkez, 3+1, 4.500.000 TL" gibi sade tek satır ----------
function kindShort_(kind) {
  var k = lowerTr_(kind);
  if (k.indexOf('villa') >= 0) return 'villa';
  if (k.indexOf('dükkan') >= 0) return 'dükkan';
  if (k.indexOf('tarla') >= 0) return 'tarla';
  return k;
}
function listingLine_(p, withPrice) {
  var cat = String(p['Kategori'] || '');
  var kind = kindShort_(kindOf_(cat)) || 'ilan';
  var price = parsePrice_(p['Fiyat']);
  return [(/kiral/i.test(cat) ? 'Kiralık ' : 'Satılık ') + kind, p['Bölge'], p['Oda Sayısı'], withPrice && price ? price.toLocaleString('tr-TR') + ' TL' : '']
    .map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(', ');
}
function requestLine_(req) {
  var kind = kindShort_(req['Cins']);
  return [[req['Tür'], kind].filter(Boolean).join(' ') || 'Talep', req['Bölge'], req['Oda Sayısı']]
    .map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(', ');
}
function pushLine_(who, text) {
  return (who ? who + ': ' : '') + text;
}

// ---------- Hesaplar ve oturum ----------

function props_() {
  return PropertiesService.getScriptProperties();
}
function enforced_() {
  return props_().getProperty('AUTH_ENFORCED') === '1';
}
function secret_() {
  var p = props_();
  var s = p.getProperty('TOKEN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('TOKEN_SECRET', s);
  }
  return s;
}
function b64_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes);
}
function sign_(payload) {
  return b64_(Utilities.computeHmacSha256Signature(payload, secret_()));
}
function makeToken_(email) {
  var payload = email + '|' + (Date.now() + TOKEN_DAYS * 86400000);
  return b64_(Utilities.newBlob(payload).getBytes()) + '.' + sign_(payload);
}
function hashPw_(pw, salt) {
  var h = salt + '|' + pw;
  for (var i = 0; i < 400; i++) {
    h = b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt));
  }
  return h;
}

function advisors_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('advisors');
  if (hit) return JSON.parse(hit);
  var rows = readSheet_('Danışmanlar').map(function (r) {
    return {
      row: r._row,
      email: String(r['E-posta']).trim().toLowerCase(),
      name: String(r['Ad Soyad']).trim(),
      phone: String(r['Telefon']).trim(),
      role: String(r['Rol']).trim() || 'Danışman',
      active: lowerTr_(r['Aktif']) !== 'hayır',
      invite: String(r['Davet Kodu']).trim().toUpperCase(),
      hash: String(r['Şifre Özeti']).trim(),
      salt: String(r['Tuz']).trim(),
    };
  }).filter(function (a) { return a.email; });
  try { cache.put('advisors', JSON.stringify(rows), 60); } catch (e) { /* önemsiz */ }
  return rows;
}
function clearAdvisorCache_() {
  CacheService.getScriptCache().remove('advisors');
}
function advisorByEmail_(email) {
  email = String(email || '').trim().toLowerCase();
  var list = advisors_();
  for (var i = 0; i < list.length; i++) if (list[i].email === email) return list[i];
  return null;
}
function advisorByName_(name) {
  name = foldName_(name);
  if (!name) return null;
  var list = advisors_();
  for (var i = 0; i < list.length; i++) if (foldName_(list[i].name) === name) return list[i];
  return null;
}

// Geçerli oturum jetonu -> aktif danışman; yoksa null
function authed_(token) {
  if (!token) return null;
  var parts = String(token).split('.');
  if (parts.length !== 2) return null;
  try {
    var payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    if (sign_(payload) !== parts[1]) return null;
    var bits = payload.split('|');
    if (Number(bits[1]) < Date.now()) return null;
    var a = advisorByEmail_(bits[0]);
    return a && a.active ? a : null;
  } catch (e) {
    return null;
  }
}

// Yönetici hesapları (uygulamada "Ben" sekmesinde özet görür)
var ADMIN_EMAILS = ['ilbey@palmiyeyatirim.com', 'zahit@palmiyeyatirim.com', 'omer@palmiyeyatirim.com'];

function adminStats_() {
  var listings = readRows_(listingSheet_());
  // Satılık/kiralık bilgisi "Kategori" sütununda ("Kiralık Daire" gibi); "Tür" boş olabilir
  var dealText = function (r) { return String(r['Kategori'] || r['Tür'] || ''); };
  var isKiralik = function (t) { return lowerTr_(t).indexOf('kiral') >= 0; };
  var dealOf = {};
  listings.forEach(function (r) { dealOf[String(r['İlan Başlığı'] || '').trim()] = dealText(r); });
  var active = listings.filter(function (r) { return String(r['Durum'] || '').trim() === 'Aktif'; });
  var portfolio = { satilik: { count: 0, value: 0 }, kiralik: { count: 0, value: 0 } };
  active.forEach(function (r) {
    var b = isKiralik(dealText(r)) ? portfolio.kiralik : portfolio.satilik;
    b.count++;
    b.value += parsePrice_(r['Fiyat']);
  });

  var sales = readSheet_('Satışlar').map(function (r) {
    var title = String(r['İlan'] || '').trim();
    var deal = dealOf[title] !== undefined ? dealOf[title] : '';
    return {
      title: title,
      date: String(r['Tarih'] || ''),
      month: String(r['Tarih'] || '').slice(0, 7),
      kiralik: isKiralik(deal),
      price: parsePrice_(r['Gerçekleşen Fiyat']),
      broughtBy: String(r['Getiren Danışman'] || '').trim(),
    };
  });

  // Son 12 ay (eksik aylar sıfır)
  var now = new Date();
  var months = [];
  for (var i = 11; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(Utilities.formatDate(d, TZ, 'yyyy-MM'));
  }
  var monthly = months.map(function (m) {
    var row = { month: m, satilikCount: 0, kiralikCount: 0, satilikValue: 0, kiralikValue: 0 };
    sales.forEach(function (x) {
      if (x.month !== m) return;
      if (x.kiralik) { row.kiralikCount++; row.kiralikValue += x.price; }
      else { row.satilikCount++; row.satilikValue += x.price; }
    });
    return row;
  });
  var current = monthly[monthly.length - 1];
  var byAdvisorMap = {};
  sales.forEach(function (x) {
    if (x.month !== current.month) return;
    var name = x.broughtBy || '—';
    byAdvisorMap[name] = byAdvisorMap[name] || { name: name, count: 0, value: 0 };
    byAdvisorMap[name].count++;
    byAdvisorMap[name].value += x.price;
  });
  var byAdvisor = Object.keys(byAdvisorMap).map(function (k) { return byAdvisorMap[k]; })
    .sort(function (a, b) { return b.count - a.count || b.value - a.value; });

  return {
    month: current.month,
    portfolio: portfolio,
    current: current,
    soldTotal: { satilik: sales.filter(function (x) { return !x.kiralik; }).length, kiralik: sales.filter(function (x) { return x.kiralik; }).length },
    monthly: monthly,
    byAdvisor: byAdvisor,
    monthSales: sales.filter(function (x) { return x.month === current.month; }).reverse().map(function (x) {
      return { title: x.title, date: x.date, kiralik: x.kiralik, price: x.price, broughtBy: x.broughtBy };
    }),
  };
}

function userPublic_(a) {
  return { email: a.email, name: a.name, phone: a.phone, role: a.role };
}

function tooManyFails_(email) {
  var n = Number(CacheService.getScriptCache().get('fail:' + email) || 0);
  return n >= 5;
}
function noteFail_(email) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('fail:' + email) || 0) + 1;
  cache.put('fail:' + email, String(n), 900);
}

function setAdvisorCells_(a, obj) {
  var sh = sheet_('Danışmanlar', ADV_HEADERS);
  var map = headerMap_(sh, ADV_HEADERS);
  setCells_(sh, a.row, map, obj);
  clearAdvisorCache_();
}

// ---------- Giriş geçmişi ----------
// "Giriş Geçmişi" sayfası: her danışman için tek satır. Son giriş/kullanım zamanı, son olay
// (giriş, ilk giriş, hatalı deneme, uygulamayı kullanıyor), cihaz ve hesabın durumu.
// Uygulama açıkken en çok 5 dakikada bir güncellenir.
var LOGIN_HEADERS = ['Ad Soyad', 'E-posta', 'Son Giriş', 'Son Olay', 'Cihaz', 'Hesap'];

function loginStamp_() {
  return Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm');
}

function loginSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Giriş Geçmişi');
  if (!sh) sh = ss.insertSheet('Giriş Geçmişi');
  var head = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].join('|') : '';
  if (head !== LOGIN_HEADERS.join('|')) girisSayfasiniKur_(sh);
  return sh;
}

// Sayfayı danışman listesinden kurar: herkes için bir satır; var olan kayıtlar korunur, hesap durumu tazelenir
function girisSayfasiniKur_(sh) {
  sh = sh || SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Giriş Geçmişi') || SpreadsheetApp.getActiveSpreadsheet().insertSheet('Giriş Geçmişi');
  clearAdvisorCache_();
  // Sayfa zaten yeni düzendeyse mevcut kayıtlar korunur
  var keep = {};
  if (sh.getLastRow() > 1 && sh.getRange(1, 1, 1, LOGIN_HEADERS.length).getValues()[0].join('|') === LOGIN_HEADERS.join('|')) {
    sh.getRange(2, 1, sh.getLastRow() - 1, LOGIN_HEADERS.length).getValues().forEach(function (v) {
      keep[String(v[1]).trim().toLowerCase()] = v;
    });
  }
  var rows = readSheet_('Danışmanlar').filter(function (r) { return String(r['E-posta']).trim(); }).map(function (r) {
    var last = String(r['Son Giriş'] || '').trim();
    var m = last.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
    if (m) last = m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4];
    var active = lowerTr_(r['Aktif']) !== 'hayır';
    var account = !active ? 'Kapalı' : String(r['Şifre Özeti']).trim() ? 'Açık' : 'Davet bekliyor';
    var old = keep[String(r['E-posta']).trim().toLowerCase()];
    if (old) return [String(r['Ad Soyad']).trim(), old[1], old[2], old[3], old[4], account];
    return [
      String(r['Ad Soyad']).trim(),
      String(r['E-posta']).trim().toLowerCase(),
      last,
      last ? 'Giriş yaptı' : '',
      '',
      account,
    ];
  });
  sh.clear();
  sh.getRange(1, 1, 1, LOGIN_HEADERS.length).setValues([LOGIN_HEADERS]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, LOGIN_HEADERS.length).setNumberFormat('@').setValues(rows);
  sh.setFrozenRows(1);
  sh.autoResizeColumns(1, LOGIN_HEADERS.length);
  return sh;
}

function girisSayfasiniKur() {
  girisSayfasiniKur_();
}

function loginLog_(email, name, event, device, account) {
  try {
    email = String(email || '').trim().toLowerCase();
    var a = advisorByEmail_(email);
    if (!a) return; // listede olmayan e-postalar yazılmaz
    var sh = loginSheet_();
    var last = sh.getLastRow();
    var emails = last > 1 ? sh.getRange(2, 2, last - 1, 1).getValues() : [];
    var row = -1;
    for (var i = 0; i < emails.length; i++) {
      if (String(emails[i][0]).trim().toLowerCase() === email) { row = i + 2; break; }
    }
    if (row < 0) {
      row = last + 1;
      sh.getRange(row, 1, 1, 2).setNumberFormat('@').setValues([[a.name, email]]);
    }
    sh.getRange(row, 3, 1, 2).setNumberFormat('@').setValues([[loginStamp_(), event]]);
    if (device) sh.getRange(row, 5).setValue(String(device).slice(0, 60));
    if (account) sh.getRange(row, 6).setValue(account);
  } catch (e) { /* kayıt tutulamazsa giriş yine çalışır */ }
}

// Oturumu açık danışmanın kullanımı: en çok 5 dakikada bir "Son Giriş" güncellenir
function markSeen_(a) {
  try {
    var key = 'seen_' + a.email;
    var cache = CacheService.getScriptCache();
    if (cache.get(key)) return;
    cache.put(key, '1', 300);
    loginLog_(a.email, a.name, 'Uygulamayı kullanıyor', '');
  } catch (e) { /* önemsiz */ }
}

function doLogin_(data) {
  var out = doLoginCore_(data);
  var email = String(data.email || '').trim().toLowerCase();
  if (email) {
    var a = advisorByEmail_(email);
    var event = out.success
      ? (data.action === 'activate' ? 'İlk giriş (hesap açıldı)' : 'Giriş yaptı')
      : 'Hatalı giriş denemesi: ' + (out.message || '');
    loginLog_(email, a ? a.name : '', event, data.device, out.success ? 'Açık' : '');
  }
  return out;
}

function doLoginCore_(data) {
  var email = String(data.email || '').trim().toLowerCase();
  if (!email) return { success: false, message: 'E-posta gerekli.' };
  if (tooManyFails_(email)) return { success: false, message: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' };
  var a = advisorByEmail_(email);
  if (!a || !a.active) {
    noteFail_(email);
    return { success: false, message: 'E-posta veya şifre hatalı.' };
  }

  // İlk giriş: davet kodu + kendi seçeceği şifre
  if (data.action === 'activate') {
    var code = String(data.invite || '').trim().toUpperCase();
    var pw = String(data.password || '');
    if (!a.invite || a.hash) return { success: false, message: 'Bu hesap zaten etkinleştirilmiş. Şifrenizle giriş yapın veya yöneticiden yeni davet kodu isteyin.' };
    if (code !== a.invite) {
      noteFail_(email);
      return { success: false, message: 'Davet kodu hatalı.' };
    }
    if (pw.length < 8) return { success: false, message: 'Şifre en az 8 karakter olmalı.' };
    var salt = Utilities.getUuid();
    setAdvisorCells_(a, { 'Şifre Özeti': hashPw_(pw, salt), 'Tuz': salt, 'Davet Kodu': '', 'Son Giriş': now_() });
    log_(a.email, 'Hesap etkinleştirildi', '', '');
    return { success: true, token: makeToken_(a.email), user: userPublic_(a) };
  }

  if (!a.hash) return { success: false, message: 'Hesabınız henüz etkinleştirilmedi. "İlk giriş" ile davet kodunuzu kullanın.' };
  if (hashPw_(String(data.password || ''), a.salt) !== a.hash) {
    noteFail_(email);
    return { success: false, message: 'E-posta veya şifre hatalı.' };
  }
  setAdvisorCells_(a, { 'Son Giriş': now_() });
  return { success: true, token: makeToken_(a.email), user: userPublic_(a) };
}

function changePassword_(a, data) {
  var pw = String(data.newPassword || '');
  if (hashPw_(String(data.password || ''), a.salt) !== a.hash) return { success: false, message: 'Mevcut şifre hatalı.' };
  if (pw.length < 8) return { success: false, message: 'Yeni şifre en az 8 karakter olmalı.' };
  var salt = Utilities.getUuid();
  setAdvisorCells_(a, { 'Şifre Özeti': hashPw_(pw, salt), 'Tuz': salt });
  return { success: true };
}

// ---------- Eşleşme (src/lib/match.ts ile aynı mantık) ----------

function requestMatches_(req, p) {
  if (String(p['Durum'] || 'Aktif') !== 'Aktif' || req['Durum'] !== 'Açık') return false;
  var cat = lowerTr_(p['Kategori']);
  if (req['Tür'] && cat.indexOf(lowerTr_(req['Tür'])) < 0) return false;
  // Cins boşsa nottan tahmin edilir ("altında dükkan olan satılık bina" → Bina)
  var kind = req['Cins'] || kindFromText_(req['Not']);
  if (kind && !kindMatches_(p, kind)) return false;
  if (req['Bölge'] && lowerTr_(p['Bölge']) !== lowerTr_(req['Bölge'])) return false;
  var rr = String(req['Oda Sayısı'] || '').replace(/\s/g, '');
  var pr = String(p['Oda Sayısı'] || '').replace(/\s/g, '');
  if (rr && pr && rr !== pr) return false;
  var max = parsePrice_(req['En Çok Fiyat']);
  if (max && parsePrice_(p['Fiyat']) > max) return false;
  var min = parseSize_(req['En Az m²']);
  if (min && parseSize_(p['m²']) < min) return false;
  return true;
}

// src/lib/quickRequest.ts KIND_RULES ile aynı (sıra önemli)
var KIND_RULES_ = [
  ['Bina', /\b(bina|binasi|komple apartman|butun apartman|apartman binasi)\b|\bapartman\b(?!.*\bdaire)/],
  ['Daire', /\b(daire|apartman|rezidans|residence|stud?yo)\b/],
  ['Dükkan / İşyeri', /\b(dukkan|isyeri|is yeri|magaza|ofis|depo|imalathane|hangar|plaza)\b/],
  ['Villa / Müstakil', /\b(villa|mustakil|dubleks|tripleks|yazlik|ciftlik evi|bahceli ev)\b/],
  ['Arsa', /\b(arsa|parsel|imarli)\b/],
  ['Tarla / Bahçe', /\b(tarla|zeytinlik|arazi|bag|meyve bahcesi)\b/],
];
function kindFromText_(text) {
  var f = ' ' + foldName_(text).replace(/bahce kati/g, 'daire') + ' ';
  for (var i = 0; i < KIND_RULES_.length; i++) if (KIND_RULES_[i][1].test(f)) return KIND_RULES_[i][0];
  return '';
}
function kindMatches_(p, kind) {
  if (lowerTr_(kindOf_(p['Kategori'])) === lowerTr_(kind)) return true;
  if (kind === 'Bina') { var t = foldName_(p['İlan Başlığı']); return /\b(bina|binasi|apartman)\b/.test(t) && !/\bdaire/.test(t); }
  return false;
}

// Bir ilana uyan açık talepleri açan danışmanların e-postaları (adet ile)
function matchRecipients_(listing, excludeEmail) {
  var counts = {};
  readSheet_('Talepler').forEach(function (req) {
    if (!requestMatches_(req, listing)) return;
    var a = advisorByName_(req['Danışman']);
    if (!a || a.email === excludeEmail) return;
    counts[a.email] = (counts[a.email] || 0) + 1;
  });
  return counts;
}

// ---------- Bildirimler ----------

// emails: ['a@b'] ya da null (herkes). news=true ise yalnızca "Ofis haberleri"ni açmış cihazlara.
// Bildirim başlığı: Android'de "Palmiye Portföy - <konu>", iPhone'da yalnızca "<konu>" (marka satırını iPhone ekliyor); ayrıntı alt satırda (body)
var PUSH_BRAND = 'Palmiye Portföy';
function sendPush_(emails, news, msg, exclude) {
  if (!PUSH_URL || !PUSH_SECRET) return;
  // iPhone/Mac (Apple) bildirimlerine telefon zaten "Palmiye Portföy sitesinden" satırını ekliyor: orada marka tekrar yazılmaz
  var t = String(msg.title || '').replace(new RegExp('^' + PUSH_BRAND + '\\s*-\\s*'), '').trim() || PUSH_BRAND;
  var branded = t === PUSH_BRAND ? t : PUSH_BRAND + ' - ' + t;
  try {
    var want = emails ? emails.map(function (e) { return String(e).toLowerCase(); }) : null;
    var subs = readSheet_('Bildirim Abonelikleri').filter(function (s) {
      if (want && want.indexOf(String(s['E-posta']).toLowerCase()) < 0) return false;
      if (news && s['Haberler'] !== 'Evet') return false;
      if (exclude && String(s['E-posta']).toLowerCase() === String(exclude).toLowerCase()) return false;
      return !!s['Endpoint'];
    });
    if (!subs.length) return;
    var messages = subs.map(function (s) {
      var apple = /push\.apple\.com/.test(String(s['Endpoint']));
      return { endpoint: s['Endpoint'], p256dh: s['p256dh'], auth: s['auth'], payload: Object.assign({}, msg, { title: apple ? t : branded }) };
    });
    var res = UrlFetchApp.fetch(PUSH_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ secret: PUSH_SECRET, messages: messages }),
      muteHttpExceptions: true,
    });
    var out = JSON.parse(res.getContentText());
    var gone = out.gone || [];
    gone.forEach(removeSub_);
    if (out.error || out.failed) {
      log_('sistem', 'Bildirim gönderilemedi', msg.title, String((out.sent || 0) + ' cihaza gitti, ' + (out.failed || 0) + ' cihaza gitmedi. ' + res.getResponseCode() + ' ' + (out.error || JSON.stringify(out.problems || []))).slice(0, 200));
    } else if (gone.length) {
      // Telefonda bildirim izni kapanmış / uygulama silinmiş eski kayıt: hata değil, kayıt temizlendi
      var who = subs.filter(function (s) { return gone.indexOf(s['Endpoint']) >= 0; }).map(function (s) { return s['E-posta']; });
      log_('sistem', 'Eski bildirim kaydı silindi', msg.title, String(who.join(', ') + ' · diğer ' + (out.sent || 0) + ' cihaza gönderildi').slice(0, 200));
    }
  } catch (e) {
    log_('sistem', 'Bildirim hatası', '', String(e).slice(0, 200));
  }
}

// Talebi "Kapandı" yapar ve Hareketler'e yazar
function closeRequestById_(id, who, why) {
  var sh = sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']);
  var map = headerMap_(sh, ['Talep No', 'Durum', 'Kapanma Tarihi']);
  var ids = sh.getRange(1, map['Talep No'], sh.getLastRow(), 1).getValues();
  for (var j = 1; j < ids.length; j++) {
    if (String(ids[j][0]) === String(id)) {
      setCells_(sh, j + 1, map, { 'Durum': 'Kapandı', 'Kapanma Tarihi': now_() });
      break;
    }
  }
  log_(who, 'Müşteri talebi kapandı', '', id + (why ? ' (' + why + ')' : ''));
}

// Talebin danışmanı (yetki kontrolü için)
function requestOwner_(id) {
  var r = readSheet_('Talepler').filter(function (x) { return String(x['Talep No']) === String(id); })[0];
  return r ? String(r['Danışman'] || '') : null;
}
// Talebi kapatma / geri açma: talebin danışmanı veya yönetici
function canManageRequest_(g, id) {
  var owner = requestOwner_(id);
  if (owner === null) return { ok: false, message: 'Talep bulunamadı.' };
  var c = canManage_(g, owner, '');
  return c.ok ? c : { ok: false, message: 'Bu talebi yalnızca danışmanı (' + (owner || 'atanmamış') + ') ve yöneticiler değiştirebilir.' };
}

// ---------- Haftalık özet (yöneticilere, pazartesi sabahı) ----------
// Son 7 gün: yeni ilan (uygulamadan / siteden), yeni talep, talebe uyan ilan, satış (uygulamadan olanlar ayrı),
// uygulamayı kullanan danışman sayısı. Bildirim olarak gider; aynı özet Hareketler'e de yazılır.
function haftalikOzet() {
  var since = new Date(new Date().getTime() - 7 * 86400000);
  var sinceStr = Utilities.formatDate(since, TZ, 'yyyy-MM-dd HH:mm');
  var after = function (d) { return String(d || '').slice(0, 16) >= sinceStr; };
  var listings = readRows_(listingSheet_());
  var newApp = 0, newSite = 0;
  listings.forEach(function (r) {
    if (!after(r['Eklenme Tarihi'])) return;
    if (String(r['Site Linki'] || '').trim() && !String(r['Ekleyen'] || '').trim()) newSite++;
    else newApp++;
  });
  var active = listings.filter(function (r) { return String(r['Durum'] || '').trim() === 'Aktif'; });
  var reqs = readSheet_('Talepler');
  var newReqs = reqs.filter(function (r) { return after(r['Tarih']); });
  var matchedReqs = newReqs.filter(function (r) {
    var q = {}; Object.keys(r).forEach(function (k) { q[k] = r[k]; }); q['Durum'] = 'Açık';
    return active.some(function (p) { return requestMatches_(q, p); });
  }).length;
  var sales = readSheet_('Satışlar').filter(function (r) { return after(r['Tarih']); });
  var appSales = sales.filter(function (r) { return String(r['Uygulamadan'] || '') === 'Evet'; }).length;
  var users = 0;
  var weekAgo = Utilities.formatDate(since, TZ, 'yyyy-MM-dd');
  readSheet_('Giriş Geçmişi').forEach(function (r) {
    var m = String(r['Son Giriş'] || '').match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    if (m && m[3] + '-' + m[2] + '-' + m[1] >= weekAgo) users++;
  });
  var body = [
    (newApp + newSite) + ' yeni ilan (' + newApp + ' uygulamadan)',
    newReqs.length + ' yeni talep' + (newReqs.length ? ', ' + matchedReqs + ' tanesine uyan ilan var' : ''),
    sales.length + ' satış' + (sales.length ? ' (' + appSales + ' uygulamadan)' : ''),
    users + ' danışman kullandı, ' + active.length + ' aktif ilan',
  ].join(', ');
  log_('sistem', 'Haftalık özet', '', body);
  sendPush_(ADMIN_EMAILS, false, { title: 'Haftalık Özet', body: body, url: '/#/ben', tag: 'weekly' });
  return body;
}
// Bir kez çalıştırılır: her pazartesi ~09:00'da haftalık özeti gönderen zamanlayıcıyı kurar
function haftalikOzetKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'haftalikOzet') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('haftalikOzet').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(9).inTimezone(TZ).create();
  return 'Haftalık özet kuruldu: her pazartesi 09:00 civarı yöneticilere gider.';
}

// Yeni müşteri talebi: herkese ofis haberi + talebe uyan ilanı olan danışmana kişisel bildirim
function notifyNewRequest_(req, who) {
  try {
    var asker = advisorByEmail_(who);
    var askerName = asker ? asker.name : String(req['Danışman'] || '');
    var owners = {};
    var matched = 0;
    readRows_(listingSheet_()).forEach(function (p) {
      if (!requestMatches_(req, p)) return;
      matched++;
      var email = String(p['Ekleyen'] || '').trim().toLowerCase();
      if (email.indexOf('@') < 0) {
        var a = advisorByName_(p['Danışman Bilgileri']);
        email = a ? a.email : '';
      }
      if (!email || email === String(who).toLowerCase()) return;
      (owners[email] = owners[email] || []).push(String(p['İlan Başlığı'] || '').slice(0, 45));
    });
    var line = requestLine_(req);
    Object.keys(owners).forEach(function (email) {
      var t = owners[email];
      sendPush_([email], false, {
        title: 'İlanın Talebe Uyuyor',
        body: pushLine_(askerName, line + ', ' + (t.length > 1 ? t.length + ' ilanın uyuyor' : 'ilanın uyuyor')),
        url: '/#/talepler',
        tag: 'req-match',
      });
    });
    sendPush_(null, true, {
      title: 'Yeni Müşteri Talebi',
      body: pushLine_(askerName, line + ', ' + (matched ? matched + ' ilan uyuyor' : 'uyan ilan yok')),
      url: '/#/talepler',
      tag: 'news-request',
    }, who);
  } catch (e) {
    log_('sistem', 'Bildirim hatası', '', String(e).slice(0, 200));
  }
}

function sendPushEach_(counts, build) {
  Object.keys(counts).forEach(function (email) {
    sendPush_([email], false, build(counts[email]));
  });
}

function removeSub_(endpoint) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bildirim Abonelikleri');
  if (!sh || sh.getLastRow() < 2) return;
  var col = headerMap_(sh, SUB_HEADERS)['Endpoint'];
  var values = sh.getRange(1, col, sh.getLastRow(), 1).getValues();
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === String(endpoint)) sh.deleteRow(i + 1);
  }
}

function subscribe_(a, data) {
  var sub = data.sub || {};
  if (!sub.endpoint || !sub.keys) return { success: false, message: 'Geçersiz abonelik' };
  var sh = sheet_('Bildirim Abonelikleri', SUB_HEADERS);
  var map = headerMap_(sh, SUB_HEADERS);
  var values = sh.getLastRow() > 1 ? sh.getRange(1, map['Endpoint'], sh.getLastRow(), 1).getValues() : [[]];
  var row = -1;
  for (var i = 1; i < values.length; i++) if (String(values[i][0]) === sub.endpoint) row = i + 1;
  var obj = {
    'E-posta': a.email,
    'Endpoint': sub.endpoint,
    'p256dh': sub.keys.p256dh,
    'auth': sub.keys.auth,
    'Cihaz': String(data.device || '').slice(0, 60),
    'Tarih': now_(),
    'Haberler': data.news ? 'Evet' : 'Hayır',
  };
  if (row < 0) appendObject_(sh, obj);
  else setCells_(sh, row, map, obj);
  return { success: true };
}

// Her sabah 09:00 (pazar hariç): bugün aranacak müşteri ve teyit bekleyen ilan özeti
function morningDigest() {
  if (Utilities.formatDate(new Date(), TZ, 'u') === '7') return;
  var today = today_();
  var calls = {};
  readSheet_('Talepler').forEach(function (r) {
    if (r['Durum'] !== 'Açık') return;
    var next = String(r['Sonraki Arama'] || '').trim();
    if (!next || next > today) return;
    var a = advisorByName_(r['Danışman']);
    if (a) calls[a.email] = (calls[a.email] || 0) + 1;
  });
  var stale = {};
  var limit = new Date().getTime() - STALE_DAYS * 86400000;
  readRows_(listingSheet_()).forEach(function (p) {
    if (String(p['Durum'] || 'Aktif') !== 'Aktif') return;
    if (String(p['Site Linki'] || '').trim()) return; // siteden gelen ilan sitede durdukça güncel sayılır
    var m = String(p['Son Güncelleme'] || p['Eklenme Tarihi'] || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m || new Date(+m[1], +m[2] - 1, +m[3]).getTime() > limit) return;
    var a = advisorByName_(p['Danışman Bilgileri']);
    if (a) stale[a.email] = (stale[a.email] || 0) + 1;
  });
  var expiring = yetkiBitenler_();
  var all = {};
  Object.keys(calls).concat(Object.keys(stale)).concat(Object.keys(expiring)).forEach(function (e) { all[e] = true; });
  Object.keys(all).forEach(function (email) {
    var parts = [];
    var ex = expiring[email];
    if (ex) parts.push(ex.length === 1 ? ex[0].id + ' yetkisi ' + (ex[0].days === 0 ? 'bugün bitiyor' : ex[0].days + ' gün sonra bitiyor') : ex.length + ' ilanın yetkisi 15 gün içinde bitiyor (en yakını ' + ex[0].days + ' gün)');
    if (calls[email]) parts.push(calls[email] + ' müşteri araman gerekiyor');
    if (stale[email]) parts.push(stale[email] + ' ilanın teyit bekliyor');
    sendPush_([email], false, { title: 'Günaydın', body: parts.join(', '), url: '/#/bugun', tag: 'digest' });
  });
}

// ---------- Çevre bilgisi ----------
// Konumu olan ve "Çevre" sütunu boş ilanlar için en yakın deniz/okul/market/eczane/hastane mesafesi
// (kuş uçuşu) Vercel'deki /api/cevre'den (OpenStreetMap) alınır: "deniz:400|okul:650|...". Bulunamazsa "-".
// Sırayla çağrılır (OpenStreetMap sunucusunu yormamak için); her ilan ~15 sn sürebilir.
// Site senkronu her çalıştığında en çok 2 ilan doldurur.
function cevreDoldur_(limit, maxMs) {
  var started = Date.now();
  var sh = listingSheet_();
  var map = headerMap_(sh, ['Çevre']);
  var last = sh.getLastRow();
  if (!map['Konum'] || last < 2) return 0;
  var konum = sh.getRange(2, map['Konum'], last - 1, 1).getDisplayValues();
  var cevre = sh.getRange(2, map['Çevre'], last - 1, 1).getDisplayValues();
  var durum = map['Durum'] ? sh.getRange(2, map['Durum'], last - 1, 1).getDisplayValues() : null;
  var n = 0;
  for (var i = 0; i < konum.length && n < limit; i++) {
    if (maxMs && Date.now() - started > maxMs) break;
    if (String(cevre[i][0]).trim()) continue;
    if (durum && String(durum[i][0]).trim() === 'Silindi') continue;
    var m = String(konum[i][0]).match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) continue;
    var r;
    try {
      r = UrlFetchApp.fetch(SITE_URL + '/api/cevre?lat=' + m[1] + '&lng=' + m[2], { muteHttpExceptions: true });
    } catch (e) {
      break; // ağ sorunu: bir sonraki çalıştırmada devam eder
    }
    if (r.getResponseCode() !== 200) break;
    var j = {};
    try { j = JSON.parse(r.getContentText()); } catch (e) { continue; }
    sh.getRange(i + 2, map['Çevre']).setNumberFormat('@').setValue(j.raw || '-');
    n++;
  }
  return n;
}
// Editörden elle: konumu olan ilanların çevre bilgisini doldurur (her çalıştırmada ~4,5 dakika, kalanlar sonra)
function cevreDoldur() {
  var n = cevreDoldur_(60, 270000);
  Logger.log(n + ' ilanın çevre bilgisi dolduruldu');
  return n;
}

// Mal sahibi yetki belgesi 15 gün içinde biten aktif ilanlar → { danışman e-postası: [{ id, days }] } (en yakını başta).
// Danışmanı bulunamayan ilan yöneticilere düşer. Sabah özetine eklenir; ayrı bildirim gönderilmez.
function yetkiBitenler_() {
  var out = {};
  var owners = readSheet_('Mal Sahipleri');
  if (!owners.length) return out;
  var today = today_();
  var byTitle = {};
  readRows_(listingSheet_()).forEach(function (p) { byTitle[String(p['İlan Başlığı'] || '').trim()] = p; });
  owners.forEach(function (o) {
    var end = String(o['Yetki Bitiş'] || '').trim();
    var m = end.match(/^(\d{4})-(\d{2})-(\d{2})/) || end.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    if (!m) return;
    var iso = m[1].length === 4 ? m[1] + '-' + m[2] + '-' + m[3] : m[3] + '-' + m[2] + '-' + m[1];
    var days = Math.round((new Date(iso + 'T12:00:00').getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000);
    if (days < 0 || days > 15) return;
    var p = byTitle[String(o['İlan Başlığı'] || '').trim()];
    if (!p || String(p['Durum'] || '').trim() !== 'Aktif') return;
    var email = String(p['Ekleyen'] || '').trim().toLowerCase();
    if (email.indexOf('@') < 0) {
      var a = advisorByName_(p['Danışman Bilgileri']);
      email = a ? a.email : '';
    }
    var to = email ? [email] : ADMIN_EMAILS;
    to.forEach(function (e) { (out[e] = out[e] || []).push({ id: p['İlan No'] || p['İlan Başlığı'], days: days }); });
  });
  Object.keys(out).forEach(function (e) { out[e].sort(function (a, b) { return a.days - b.days; }); });
  return out;
}

// Editörde bir kez çalıştırın: sabah özeti için günlük tetikleyiciyi kurar.
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'morningDigest') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('morningDigest').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
}

// ---------- Kurulum (editörden çalıştırılır) ----------

// 1) Danışmanlar sayfasını oluşturur, ADVISORS listesindeki yeni kişileri ekler, davet kodu üretir.
function kurulum() {
  var sh = sheet_('Danışmanlar', ADV_HEADERS);
  var map = headerMap_(sh, ADV_HEADERS);
  var have = {};
  readSheet_('Danışmanlar').forEach(function (r) { have[String(r['E-posta']).trim().toLowerCase()] = true; });
  var added = 0;
  ADVISORS.forEach(function (a) {
    var email = String(a[0]).trim().toLowerCase();
    if (have[email]) return;
    appendObject_(sh, { 'E-posta': email, 'Ad Soyad': a[1], 'Telefon': a[2], 'Rol': a[3] || 'Danışman', 'Aktif': 'Evet', 'Davet Kodu': inviteCode_() });
    added++;
  });
  sheet_('Bildirim Abonelikleri', SUB_HEADERS);
  var talepler = sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']);
  headerMap_(talepler, ['Sonraki Arama', 'Son Görüşme', 'Görüşme Notu']);
  clearAdvisorCache_();
  girisSayfasiniKur_();
  return added + ' kişi eklendi. Davet kodları "Danışmanlar" sayfasında.';
}

function inviteCode_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var out = '';
  for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

// Şifresini unutan veya yeni cihazı olmayan kişi için: Danışmanlar sayfasında satırı seçmeden,
// e-postayı aşağıya yazıp editörde çalıştırın. Şifre sıfırlanır, yeni davet kodu üretilir.
function davetYenile() {
  var email = 'ornek@palmiyeyatirim.com';
  var a = advisorByEmail_(email);
  if (!a) return 'Bulunamadı: ' + email;
  var code = inviteCode_();
  setAdvisorCells_(a, { 'Davet Kodu': code, 'Şifre Özeti': '', 'Tuz': '' });
  return email + ' için yeni davet kodu: ' + code;
}

// 2) Herkes hesabını etkinleştirdikten SONRA çalıştırın: eski ortak şifre ve şifresiz okuma kapanır.
function zorunluGirisiAc() {
  props_().setProperty('AUTH_ENFORCED', '1');
  return 'Zorunlu giriş açıldı. Artık yalnızca kişisel hesapla girilebilir.';
}
function zorunluGirisiKapat() {
  props_().deleteProperty('AUTH_ENFORCED');
  return 'Zorunlu giriş kapatıldı.';
}

// ---------- API ----------

function gate_(token, legacyUser) {
  var a = authed_(token);
  if (a) {
    markSeen_(a);
    return { ok: true, who: a.email, advisor: a };
  }
  if (enforced_()) return { ok: false };
  return { ok: true, who: legacyUser || '', advisor: null };
}

var AUTH_FAIL = { success: false, code: 'auth', message: 'Oturum gerekli veya süresi doldu. Yeniden giriş yapın.' };

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);

    if (data.action === 'login' || data.action === 'activate') return json_(doLogin_(data));

    var g = gate_(data.token, data.user);
    if (!g.ok) return json_(AUTH_FAIL);
    var who = g.who;
    var sh, map, row;

    // Ofis akışını sıfırla (sadece yönetici): uygulamada görünen "son hareketler" boşalır, Hareketler sayfası olduğu gibi kalır
    if (data.action === 'clearFeed') {
      if (!g.advisor || ADMIN_EMAILS.indexOf(g.advisor.email) === -1) return json_({ success: false, message: 'Yetkisiz' });
      log_(who, 'Akış sıfırlandı', '', '');
      PropertiesService.getScriptProperties().setProperty('FEED_CLEARED_AT', now_());
      return json_({ success: true });
    }

    // Geri bildirim: "Geri Bildirimler" sayfasına yeni satır (kim, ne zaman, ne yazdı)
    if (data.action === 'feedback') {
      var msg = String(data.message || '').trim().slice(0, 2000);
      if (msg.length < 3) return json_({ success: false, message: 'Lütfen mesajınızı yazın.' });
      var kind = ['Öneri', 'Hata', 'İstek'].indexOf(data.kind) !== -1 ? data.kind : 'Öneri';
      var fsh = sheet_('Geri Bildirimler', ['Tarih', 'E-posta', 'Ad Soyad', 'Tür', 'Mesaj', 'Ekran', 'Cihaz', 'Durum']);
      fsh.appendRow([
        now_(),
        g.advisor ? g.advisor.email : who,
        g.advisor ? g.advisor.name : '',
        kind,
        msg,
        String(data.screen || '').slice(0, 80),
        String(data.device || '').slice(0, 80),
        'Yeni'
      ]);
      return json_({ success: true });
    }

    if (data.action === 'changePassword') {
      if (!g.advisor) return json_(AUTH_FAIL);
      return json_(changePassword_(g.advisor, data));
    }

    if (data.action === 'pushSubscribe') {
      if (!g.advisor) return json_(AUTH_FAIL);
      return json_(subscribe_(g.advisor, data));
    }
    if (data.action === 'pushTest') {
      sendPush_([who], false, { title: 'Bildirimler Açık', body: 'Deneme bildirimi', url: '/#/bugun', tag: 'test' });
      return json_({ success: true });
    }
    if (data.action === 'pushUnsubscribe') {
      removeSub_(data.endpoint);
      return json_({ success: true });
    }

    if (data.action === 'add') {
      sh = listingSheet_();
      var listing = data.data;
      listing['Eklenme Tarihi'] = now_();
      listing['Son Güncelleme'] = now_();
      listing['Ekleyen'] = g.advisor ? g.advisor.email : who;
      listing['Danışman Bilgileri'] = ownName_(g, listing['Danışman Bilgileri']);
      appendObject_(sh, listing);
      ilanNoAta_();
      if (data.owner && (data.owner['Mal Sahibi'] || data.owner['Telefon'])) {
        var owner = data.owner;
        owner['İlan Başlığı'] = listing['İlan Başlığı'];
        appendObject_(sheet_('Mal Sahipleri', ['İlan Başlığı']), owner);
      }
      log_(who, 'İlan eklendi', listing['İlan Başlığı'], listing['Fiyat']);
      var adder = advisorByEmail_(who);
      var adderName = adder ? adder.name : String(listing['Danışman Bilgileri'] || '');
      var lline = listingLine_(listing, true);
      sendPushEach_(matchRecipients_(listing, who), function (n) {
        return {
          title: 'Müşterine Uyan İlan',
          body: pushLine_(adderName, lline + (n > 1 ? ', ' + n + ' talebine uyuyor' : '')),
          url: '/#/talepler',
          tag: 'match',
        };
      });
      sendPush_(null, true, {
        title: 'Yeni İlan',
        body: pushLine_(adderName, lline),
        url: '/#/?filtre=yeni',
        tag: 'news-add',
      }, who);
      return json_({ success: true });
    }

    if (['updateStatus', 'touch', 'updatePrice', 'recordSale', 'setLocation'].indexOf(data.action) !== -1) {
      sh = listingSheet_();
      map = headerMap_(sh, ['Durum', 'Son Güncelleme', 'Eski Fiyat', 'Konum', 'Çevre']);
      row = findRowByTitle_(sh, map, data.title);
      if (row < 0) return json_({ success: false, message: 'İlan bulunamadı' });

      // Durum (pasif, satıldı, silindi, aktife alma) yalnızca ilanın danışmanı ve yöneticiler tarafından değiştirilir
      // Fiyat da yalnızca ilanın danışmanı ve yöneticilerce değiştirilir
      if (data.action === 'updateStatus' || data.action === 'recordSale' || data.action === 'updatePrice') {
        var ownerName = map['Danışman Bilgileri'] ? sh.getRange(row, map['Danışman Bilgileri']).getDisplayValue() : '';
        var allowed = canManage_(g, ownerName, addedByAt_(sh, map, row));
        if (!allowed.ok) return json_({ success: false, message: allowed.message });
      }

      if (data.action === 'updateStatus') {
        // Silme dahil tüm durum değişiklikleri yukarıda sahiplik kontrolünden geçti (danışmanı veya yönetici)
        setCells_(sh, row, map, { 'Durum': data.status, 'Son Güncelleme': now_() });
        if (data.status === 'Silindi') sh.hideRows(row); // satır silinmez (ID'ler kaymasın), sadece gizlenir
        log_(who, 'Durum: ' + data.status, data.title, '');
      }
      if (data.action === 'setLocation') {
        // Konum değişince çevre bilgisi yeniden hesaplansın (site senkronu ile birkaç dakika içinde dolar)
        setCells_(sh, row, map, { 'Konum': data.location, 'Çevre': '' });
        log_(who, 'Konum işaretlendi', data.title, data.location);
      }
      if (data.action === 'touch') {
        setCells_(sh, row, map, { 'Son Güncelleme': now_() });
        log_(who, 'Güncel olduğu teyit edildi', data.title, '');
      }
      if (data.action === 'updatePrice') {
        var oldPrice = sh.getRange(row, map['Fiyat']).getDisplayValue();
        setCells_(sh, row, map, { 'Fiyat': data.price, 'Eski Fiyat': oldPrice, 'Son Güncelleme': now_() });
        log_(who, 'Fiyat değişti', data.title, oldPrice + ' → ' + data.price);
        if (parsePrice_(data.price) < parsePrice_(oldPrice)) {
          var pl = {};
          sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].forEach(function (h, i) {
            pl[String(h).trim()] = sh.getRange(row, i + 1).getDisplayValue();
          });
          sendPushEach_(matchRecipients_(pl, who), function () {
            return { title: 'Fiyat Düştü', body: pushLine_(pl['Danışman Bilgileri'], listingLine_(pl, true)), url: '/#/talepler', tag: 'drop' };
          });
        }
      }
      if (data.action === 'recordSale') {
        setCells_(sh, row, map, { 'Durum': 'Satıldı', 'Son Güncelleme': now_() });
        var s = data.sale || {};
        appendObject_(sheet_('Satışlar', ['Tarih']), {
          'Tarih': now_(),
          'İlan': data.title,
          'İlan Fiyatı': s.listPrice || '',
          'Gerçekleşen Fiyat': s.price || '',
          'Getiren Danışman': s.broughtBy || '',
          'Müşteri Kaynağı': s.source || '',
          'Kaydeden': who,
          // Komisyon paylaşımı için: satış uygulamadaki bir müşteri talebinden mi geldi
          'Uygulamadan': s.requestId ? 'Evet' : 'Hayır',
          'Talep No': s.requestId || '',
        });
        if (s.requestId) closeRequestById_(s.requestId, who, 'satış: ' + data.title);
        log_(who, 'Satıldı / kiralandı', data.title, (s.price || '') + (s.broughtBy ? ' · ' + s.broughtBy : ''));
        var seller = advisorByEmail_(who);
        var sl = {};
        sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].forEach(function (h, i) {
          sl[String(h).trim()] = sh.getRange(row, i + 1).getDisplayValue();
        });
        sendPush_(null, true, {
          title: /kiral/i.test(sl['Kategori'] || '') ? 'Kiralandı' : 'Satıldı',
          body: pushLine_(seller ? seller.name : '', listingLine_(sl, false)),
          url: '/#/bugun',
          tag: 'news-sale',
        }, who);
      }
      return json_({ success: true });
    }

    if (data.action === 'addNote') {
      var noteId = 'N-' + new Date().getTime().toString(36).toUpperCase();
      log_(who, 'Not', data.title, data.note + '|' + noteId);
      return json_({ success: true, noteId: noteId });
    }

    if (data.action === 'deleteNote') {
      // Hareketler sayfasından notu bulup satırı tamamen siler
      sh = sheet_('Hareketler', ['Tarih', 'Kim', 'İşlem', 'İlan', 'Detay']);
      var values = sh.getDataRange().getValues();
      var key = String(data.noteId || '');
      for (var i = values.length - 1; i >= 1; i--) {
        if (String(values[i][2]) !== 'Not') continue;
        if (String(values[i][3]).trim() !== String(data.title).trim()) continue;
        var detail = String(values[i][4] || '');
        var parts = detail.split('|');
        var id = parts.length > 1 ? parts[parts.length - 1] : '';
        var text = parts.length > 1 ? parts.slice(0, -1).join('|') : detail;
        if ((id && id === key) || text === key) {
          sh.deleteRow(i + 1);
          break;
        }
      }
      return json_({ success: true });
    }

    if (data.action === 'saveOwner') {
      if (!g.advisor && data.key !== OFFICE_KEY) return json_({ success: false, message: 'Yetkisiz' });
      sh = sheet_('Mal Sahipleri', ['İlan Başlığı']);
      map = headerMap_(sh, Object.keys(data.owner).concat(['İlan Başlığı']));
      row = findRowByTitle_(sh, map, data.title);
      var ownerObj = data.owner;
      ownerObj['İlan Başlığı'] = data.title;
      if (row < 0) appendObject_(sh, ownerObj);
      else setCells_(sh, row, map, ownerObj);
      log_(who, 'Ofis içi bilgi güncellendi', data.title, '');
      return json_({ success: true });
    }

    // Fotoğraf yükleme: Drive klasörüne kaydedilir, Sheet'e yalnızca link yazılır
    if (data.action === 'uploadPhoto') {
      if (!g.advisor) return json_({ success: false, message: 'Fotoğraf yüklemek için kişisel hesabınızla giriş yapın.' });
      return json_({ success: true, url: savePhoto_(data.data, 'ilan') });
    }

    // İlan düzenleme: yalnızca ilanın danışmanı ve yöneticiler
    if (data.action === 'updateListing') {
      sh = listingSheet_();
      map = headerMap_(sh, []);
      row = findRowByTitle_(sh, map, data.title);
      if (row < 0) return json_({ success: false, message: 'İlan bulunamadı' });
      var ownerNow = map['Danışman Bilgileri'] ? sh.getRange(row, map['Danışman Bilgileri']).getDisplayValue() : '';
      var can = canManage_(g, ownerNow, addedByAt_(sh, map, row));
      if (!can.ok) return json_({ success: false, message: can.message });
      var ef = data.fields || {};
      var edit = {};
      EDIT_FIELDS.forEach(function (k) {
        if (ef[k] === undefined || ef[k] === null) return;
        var v = String(ef[k]);
        edit[k] = k === 'Görsel URL' ? v : v.trim().slice(0, k === 'Açıklama' ? 5000 : 300);
      });
      var editorIsAdmin = !!g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1;
      if (editorIsAdmin && ef['Danışman Bilgileri'] !== undefined) edit['Danışman Bilgileri'] = String(ef['Danışman Bilgileri']).trim().slice(0, 100);
      var newTitle = edit['İlan Başlığı'];
      if (newTitle !== undefined) {
        if (!newTitle) return json_({ success: false, message: 'Başlık boş olamaz.' });
        if (newTitle !== String(data.title).trim() && findRowByTitle_(sh, map, newTitle) > 0) {
          return json_({ success: false, message: 'Aynı başlıkta başka bir ilan var. Başlığı biraz değiştirin.' });
        }
      }
      // Yalnızca gerçekten değişen alanlar yazılır ve Hareketler'e geçer
      map = headerMap_(sh, Object.keys(edit));
      Object.keys(edit).forEach(function (k) {
        if (String(sh.getRange(row, map[k]).getDisplayValue()).trim() === String(edit[k]).trim()) delete edit[k];
      });
      if (!Object.keys(edit).length) return json_({ success: true });
      edit['Son Güncelleme'] = now_();
      map = headerMap_(sh, Object.keys(edit));
      setCells_(sh, row, map, edit);
      if (newTitle && newTitle !== String(data.title).trim()) renameTitle_(data.title, newTitle);
      log_(who, 'İlan düzenlendi', newTitle || data.title, Object.keys(edit).filter(function (k) { return k !== 'Son Güncelleme'; }).join(', ').slice(0, 200));
      return json_({ success: true });
    }

    // Parsel ve imar kartı: yalnızca izin verilen sütunlar yazılır
    if (data.action === 'setParcel') {
      var pf = data.fields || {};
      var upd = {};
      PARCEL_FIELDS.forEach(function (k) {
        if (pf[k] !== undefined && pf[k] !== null) upd[k] = String(pf[k]).trim().slice(0, 300);
      });
      if (!Object.keys(upd).length) return json_({ success: false, message: 'Değişiklik yok' });
      sh = listingSheet_();
      map = headerMap_(sh, Object.keys(upd));
      row = findRowByTitle_(sh, map, data.title);
      if (row < 0) return json_({ success: false, message: 'İlan bulunamadı' });
      setCells_(sh, row, map, upd);
      log_(who, 'Parsel / imar bilgisi güncellendi', data.title, '');
      return json_({ success: true });
    }

    // Emsal ekle: "Emsaller" sayfasına yeni satır
    if (data.action === 'addComp') {
      var c = data.comp || {};
      var link = String(c.link || '').trim();
      if (link && !/^https?:\/\//i.test(link)) return json_({ success: false, message: 'Link http ile başlamalı.' });
      var cPrice = parsePrice_(c.price);
      if (!cPrice) return json_({ success: false, message: 'Emsalin fiyatını girin.' });
      var compId = 'E-' + new Date().getTime().toString(36).toUpperCase();
      var adv = g.advisor;
      appendObject_(sheet_('Emsaller', COMP_HEADERS), {
        'Emsal No': compId,
        'Tarih': now_(),
        'İlan': String(c.forTitle || '').slice(0, 200),
        'Kaynak': String(c.source || 'Sahibinden').slice(0, 40),
        'Link': link.slice(0, 500),
        'Kategori': String(c.category || '').slice(0, 60),
        'Bölge': String(c.region || '').slice(0, 40),
        'Mahalle': String(c.neighborhood || '').slice(0, 60),
        'm²': String(parseSize_(c.size) || ''),
        'Oda': String(c.rooms || '').slice(0, 20),
        'Fiyat': String(cPrice),
        'Durum': c.state === 'Satıldı' ? 'Satıldı' : 'İlanda',
        'Not': String(c.note || '').slice(0, 300),
        'Ekleyen': adv ? adv.name : who,
        'E-posta': adv ? adv.email : who,
      });
      if (c.forTitle) log_(who, 'Emsal eklendi', c.forTitle, cPrice.toLocaleString('tr-TR') + ' TL');
      return json_({ success: true, id: compId });
    }

    // Emsal sil: ekleyen kişi ya da yönetici
    if (data.action === 'deleteComp') {
      sh = sheet_('Emsaller', COMP_HEADERS);
      var found = readRows_(sh).filter(function (r) { return r['Emsal No'] === data.id; })[0];
      if (!found) return json_({ success: false, message: 'Emsal bulunamadı' });
      var me = (g.advisor ? g.advisor.email : who).toLowerCase();
      var adminComp = !!g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1;
      if (!adminComp && String(found['E-posta'] || '').toLowerCase() !== me) {
        return json_({ success: false, message: 'Emsali yalnızca ekleyen kişi veya yönetici silebilir.' });
      }
      sh.deleteRow(found._row);
      return json_({ success: true });
    }

    if (data.action === 'addRequest') {
      var req = data.request;
      // Telefonda kalmış eski/yanlış ad talebi sahipsiz bırakmasın (bildirimler ada göre gider)
      req['Danışman'] = ownName_(g, req['Danışman']);
      req['Tarih'] = now_();
      req['Durum'] = 'Açık';
      // Cins seçilmemişse nottan doldurulur ("altında dükkan olan satılık bina" → Bina)
      if (!String(req['Cins'] || '').trim()) req['Cins'] = kindFromText_(req['Not']);
      req['Talep No'] = 'T-' + new Date().getTime().toString(36).toUpperCase();
      appendObject_(sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']), req);
      log_(who, 'Müşteri talebi eklendi', '', req['Talep No']);
      notifyNewRequest_(req, who);
      return json_({ success: true });
    }

    // Yönetici: hesabı aktif/pasif yapar (pasif hesap giriş yapamaz, listelerde görünmez)
    if (data.action === 'setAdvisorActive') {
      if (!(g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1)) return json_({ success: false, message: 'Yetkisiz' });
      var target = advisorByEmail_(data.email);
      if (!target) return json_({ success: false, message: 'Danışman bulunamadı' });
      if (target.email === g.advisor.email && !data.active) return json_({ success: false, message: 'Kendi hesabınızı pasif yapamazsınız.' });
      setAdvisorCells_(target, { 'Aktif': data.active ? 'Evet' : 'Hayır' });
      log_(who, data.active ? 'Hesap aktifleştirildi' : 'Hesap pasifleştirildi', target.name, target.email);
      return json_({ success: true });
    }

    // Yönetici: manuel danışman ekleme (hesap açılmadan önce davet kodu üretilir)
    if (data.action === 'addAdvisor') {
      if (!(g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1)) return json_({ success: false, message: 'Yetkisiz' });
      var email = String(data.email || '').trim().toLowerCase();
      var name = String(data.name || '').trim();
      if (!email || email.indexOf('@') < 0 || !name) return json_({ success: false, message: 'Ad ve e-posta zorunlu.' });
      if (advisorByEmail_(email)) return json_({ success: false, message: 'Bu e-posta zaten kayıtlı.' });
      var code = inviteCode_();
      var sheetAdv = sheet_('Danışmanlar', ADV_HEADERS);
      appendObject_(sheetAdv, { 'E-posta': email, 'Ad Soyad': name, 'Telefon': String(data.phone || ''), 'Rol': data.role === 'Yönetici' ? 'Yönetici' : 'Danışman', 'Aktif': 'Evet', 'Davet Kodu': code });
      clearAdvisorCache_();
      log_(who, 'Danışman eklendi', name, email);
      return json_({ success: true, invite: code });
    }

    if (data.action === 'closeRequest') {
      var cr = canManageRequest_(g, data.id);
      if (!cr.ok) return json_({ success: false, message: cr.message });
      closeRequestById_(data.id, who, '');
      return json_({ success: true });
    }

    // Talebi düzenle: talebin danışmanı veya yönetici (danışmanı, tarih ve takip alanları değişmez)
    if (data.action === 'editRequest') {
      var er = canManageRequest_(g, data.id);
      if (!er.ok) return json_({ success: false, message: er.message });
      var EDITABLE = ['Müşteri', 'Tür', 'Cins', 'Bölge', 'Oda Sayısı', 'En Çok Fiyat', 'En Az m²', 'Not'];
      var upd = {};
      EDITABLE.forEach(function (k) { if (data.request && data.request[k] !== undefined) upd[k] = String(data.request[k] || ''); });
      if (!String(upd['Cins'] || '').trim()) upd['Cins'] = kindFromText_(upd['Not']);
      sh = sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']);
      map = headerMap_(sh, ['Talep No'].concat(EDITABLE));
      var eids = sh.getRange(1, map['Talep No'], sh.getLastRow(), 1).getValues();
      for (var e = 1; e < eids.length; e++) {
        if (String(eids[e][0]) === String(data.id)) {
          var changed = EDITABLE.filter(function (k) { return upd[k] !== undefined && String(sh.getRange(e + 1, map[k]).getDisplayValue()) !== upd[k]; });
          if (changed.length) {
            var only = {};
            changed.forEach(function (k) { only[k] = upd[k]; });
            setCells_(sh, e + 1, map, only);
            log_(who, 'Müşteri talebi düzenlendi', '', data.id + ': ' + changed.join(', '));
          }
          return json_({ success: true });
        }
      }
      return json_({ success: false, message: 'Talep bulunamadı.' });
    }

    // Kapanan talebi geri açma: talebin danışmanı veya yönetici
    if (data.action === 'reopenRequest') {
      var rr = canManageRequest_(g, data.id);
      if (!rr.ok) return json_({ success: false, message: rr.message });
      sh = sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']);
      map = headerMap_(sh, ['Talep No', 'Durum', 'Kapanma Tarihi']);
      var oids = sh.getRange(1, map['Talep No'], sh.getLastRow(), 1).getValues();
      for (var o = 1; o < oids.length; o++) {
        if (String(oids[o][0]) === String(data.id)) {
          setCells_(sh, o + 1, map, { 'Durum': 'Açık', 'Kapanma Tarihi': '' });
          log_(who, 'Müşteri talebi yeniden açıldı', '', data.id);
          return json_({ success: true });
        }
      }
      return json_({ success: false, message: 'Talep bulunamadı.' });
    }

    // Müşteri takibi: görüşme notu, son görüşme, bir sonraki arama tarihi
    // Görüşme notu: herkes herkesin talebine yazabilir (kapatma / geri açma ise yalnızca danışmanı ve yöneticiler)
    if (data.action === 'updateRequest') {
      sh = sheet_('Talepler', ['Talep No', 'Tarih', 'Durum']);
      map = headerMap_(sh, ['Talep No', 'Sonraki Arama', 'Son Görüşme', 'Görüşme Notu']);
      var rids = sh.getRange(1, map['Talep No'], sh.getLastRow(), 1).getValues();
      for (var k = 1; k < rids.length; k++) {
        if (String(rids[k][0]) === String(data.id)) {
          var f = data.fields || {};
          var change = {};
          ['Sonraki Arama', 'Son Görüşme', 'Görüşme Notu'].forEach(function (name) {
            if (f[name] !== undefined) change[name] = f[name];
          });
          setCells_(sh, k + 1, map, change);
          if (f['Görüşme Notu']) log_(who, 'Müşteri görüşmesi', '', data.id + ': ' + f['Görüşme Notu']);
          break;
        }
      }
      return json_({ success: true });
    }

    return json_({ success: false, message: 'Geçersiz işlem' });
  } catch (error) {
    return json_({ success: false, message: error.toString() });
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'ping') {
      var list = advisors_();
      var ready = list.some(function (a) { return a.active && (a.hash || a.invite); });
      return json_({ status: 'active', message: 'Palmiye Portföy API çalışıyor', version: VERSION, accounts: ready, enforced: enforced_() });
    }

    var g = gate_(p.token, '');
    if (!g.ok) return json_(AUTH_FAIL);

    if (p.action === 'whoami') {
      return json_(g.advisor ? { success: true, user: userPublic_(g.advisor) } : AUTH_FAIL);
    }
    // Ofis rehberi: ad, telefon, rol (şifre bilgisi hiçbir zaman gönderilmez)
    if (p.action === 'advisors') {
      return json_({ success: true, rows: advisors_().filter(function (a) { return a.active; }).map(userPublic_) });
    }
    // İlanlar canlı okunur: yayınlanmış CSV'nin birkaç dakikalık önbelleği yüzünden eklenen/silinen ilan gidip gelmesin
    if (p.action === 'listings') {
      var lrows = readRows_(listingSheet_());
      var needNo = lrows.some(function (r) {
        return !String(r['İlan No'] || '').trim() && Object.keys(r).some(function (k) { return k !== '_row' && k !== 'İlan No' && String(r[k]).trim(); });
      });
      if (needNo && ilanNoAta_() > 0) lrows = readRows_(listingSheet_());
      return json_({ success: true, rows: lrows });
    }
    if (p.action === 'requests') {
      // Kapanan talepler: yöneticiler hepsini; diğerleri kendi kapanan taleplerinin hepsini + genelde en son kapanan 3 talebi görür
      var canSeeClosed = !!g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1;
      var allReq = readSheet_('Talepler');
      if (canSeeClosed) return json_({ success: true, rows: allReq });
      var isClosed = function (r) { return String(r['Durum'] || '').trim() === 'Kapandı'; };
      var lastClosed = allReq.filter(isClosed)
        .sort(function (a, b) { return String(b['Kapanma Tarihi'] || b['Tarih'] || '').localeCompare(String(a['Kapanma Tarihi'] || a['Tarih'] || '')); })
        .slice(0, 3);
      var meName = g.advisor ? foldName_(g.advisor.name) : '';
      return json_({ success: true, rows: allReq.filter(function (r) {
        return !isClosed(r) || lastClosed.indexOf(r) >= 0 || (!!meName && foldName_(r['Danışman']) === meName);
      }) });
    }
    if (p.action === 'log') {
      // Yönetici "akışı sıfırla" dediyse o andan önceki hareketler uygulamada görünmez (Sheet'teki kayıt silinmez)
      var cutoff = PropertiesService.getScriptProperties().getProperty('FEED_CLEARED_AT') || '';
      var logRows = readSheet_('Hareketler');
      if (cutoff) logRows = logRows.filter(function (r) { return String(r['Tarih'] || '').slice(0, 16) > cutoff; });
      // Talep kapanışı kayıtlarını da yalnızca yöneticiler görür
      var adminLog = !!g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1;
      if (!adminLog) logRows = logRows.filter(function (r) { return String(r['İşlem'] || '') !== 'Müşteri talebi kapandı'; });
      return json_({ success: true, rows: logRows.reverse().slice(0, 200) });
    }
    // Emsaller: herkes elle girilen emsalleri görür; gerçekleşen satış fiyatlarını yalnızca yöneticiler
    if (p.action === 'comps') {
      var compOut = { success: true, rows: readSheet_('Emsaller') };
      if (g.advisor && ADMIN_EMAILS.indexOf(g.advisor.email) !== -1) {
        compOut.sales = readSheet_('Satışlar').map(function (r) {
          return { title: r['İlan'] || '', price: r['Gerçekleşen Fiyat'] || '', date: r['Tarih'] || '' };
        });
      }
      return json_(compOut);
    }
    // Yönetici: pasif dahil tüm hesaplar (aktif/pasif düğmesi için)
    if (p.action === 'advisorsAll') {
      if (!g.advisor || ADMIN_EMAILS.indexOf(g.advisor.email) === -1) return json_({ success: false, message: 'Yetkisiz' });
      return json_({ success: true, rows: advisors_().map(function (a) { return { email: a.email, name: a.name, phone: a.phone, role: a.role, active: a.active }; }) });
    }
    // Yönetici özeti: sadece yöneticiler (portföy değeri, bu ay satılanlar, danışman dağılımı)
    if (p.action === 'stats') {
      if (!g.advisor || ADMIN_EMAILS.indexOf(g.advisor.email) === -1) return json_({ success: false, message: 'Yetkisiz' });
      return json_({ success: true, stats: adminStats_() });
    }
    if (p.action === 'owner') {
      if (!g.advisor && p.key !== OFFICE_KEY) return json_({ success: false, message: 'Yetkisiz' });
      var rows = readSheet_('Mal Sahipleri').filter(function (r) { return String(r['İlan Başlığı']).trim() === String(p.title).trim(); });
      return json_({ success: true, row: rows[0] || null });
    }
    return json_({ status: 'active', message: 'Palmiye Portföy API çalışıyor', version: VERSION });
  } catch (error) {
    return json_({ success: false, message: error.toString() });
  }
}

// Hareketler sayfasındaki "Not silindi" kayıtlarını temizlemek için
// Apps Script editöründe bu fonksiyonu seçip "Çalıştır" butonuna bas
function cleanDeletedNotes() {
  var sh = sheet_('Hareketler', ['Tarih', 'Kim', 'İşlem', 'İlan', 'Detay']);
  var dataRange = sh.getDataRange();
  var values = dataRange.getValues();
  var deletedCount = 0;

  // Alttan yukarı doğru sil ki satır numaraları bozulmasın
  for (var i = values.length - 1; i >= 1; i--) {
    var action = String(values[i][2] || '');
    if (action === 'Not silindi') {
      sh.deleteRow(i + 1);
      deletedCount++;
    }
  }

  return 'Temizlendi: ' + deletedCount + ' adet "Not silindi" kaydı silindi.';
}

// Bildirim izni: editörde bir kez çalıştırın. Google "harici hizmete bağlan" iznini ister;
// günlükte "200 {...}" görünürse Vercel'e bağlantı çalışıyor demektir.
function bildirimIzniVer() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, ['https://www.googleapis.com/auth/script.external_request']);
  var res = UrlFetchApp.fetch(PUSH_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ secret: PUSH_SECRET, messages: [] }),
    muteHttpExceptions: true,
  });
  Logger.log(res.getResponseCode() + ' ' + res.getContentText());
}

// ---------- Web sitesinden ilan aktarımı (palmiyeyatirim.com) ----------
// siteIlanlariniAktar(): sitedeki tüm ilanları okur, Sheet'te olmayanları ekler.
// Aynı ilan ikinci kez eklenmez ("Site Linki" sütunu). Bildirim gönderilmez.
// siteIlanlariniDene(): hiçbir şey yazmadan ne ekleneceğini günlüğe döker.
var SITE_ROOT = 'https://palmiyeyatirim.com';
var SITE_CATEGORIES = [
  ['/tr/satilik-ilanlar/emlak', 'Satılık', 'emlak'],
  ['/tr/satilik-ilanlar/is-yeri', 'Satılık', 'isyeri'],
  ['/tr/satilik-ilanlar/arsa', 'Satılık', 'arsa'],
  ['/tr/kiralik-ilanlar/emlak', 'Kiralık', 'emlak'],
  ['/tr/kiralik-ilanlar/imalathane', 'Kiralık', 'isyeri'],
  ['/tr/kiralik-ilanlar/dukkan-ve-magaza', 'Kiralık', 'isyeri'],
];

function siteFetch_(path) {
  var res = UrlFetchApp.fetch(SITE_ROOT + path, { muteHttpExceptions: true, followRedirects: true });
  return res.getResponseCode() === 200 ? res.getContentText() : '';
}

function siteDecode_(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function siteLinks_(html) {
  var out = [];
  var re = /href="([^"]*\/ilan-detay\/[^"#?]+)"/g;
  var m;
  while ((m = re.exec(html))) {
    var p = m[1].replace(/^https?:\/\/(www\.)?palmiyeyatirim\.com/, '');
    if (out.indexOf(p) < 0) out.push(p);
  }
  return out;
}

function siteKind_(group, title) {
  var t = lowerTr_(title);
  if (group === 'isyeri' || /dükkan|dukkan|işyeri|isyeri|iş yeri|mağaza|imalathane|depo|ofis/.test(t)) return 'Dükkan / İşyeri';
  if (/komple bina|\bbina\b/.test(t)) return 'Bina';
  if (group === 'arsa' || /arsa|tarla|bahçe|zeytinlik|arazi/.test(t)) return /tarla|bahçe|zeytinlik|arazi/.test(t) ? 'Tarla / Bahçe' : 'Arsa';
  if (/villa|müstakil|mustakil|dubleks|tripleks/.test(t)) return 'Villa / Müstakil';
  return 'Daire';
}

function siteRegion_(text) {
  var t = lowerTr_(text);
  var towns = ['Çiftlikköy', 'Altınova', 'Çınarcık', 'Termal', 'Armutlu', 'Teşvikiye', 'Esenköy', 'Koruköy', 'Kocadere', 'Akköy', 'Gökçedere'];
  var map = { 'Teşvikiye': 'Çınarcık', 'Esenköy': 'Çınarcık', 'Koruköy': 'Çınarcık', 'Kocadere': 'Çınarcık', 'Akköy': 'Merkez', 'Gökçedere': 'Termal' };
  for (var i = 0; i < towns.length; i++) {
    if (t.indexOf(lowerTr_(towns[i])) >= 0) return map[towns[i]] || towns[i];
  }
  return /merkez/.test(t) ? 'Merkez' : '';
}

function siteNeighborhood_(title) {
  var m = String(title).match(/((?:\d+\s)?[A-Za-zÇĞİÖŞÜçğıöşü]+(?:\s[A-Za-zÇĞİÖŞÜçğıöşü]+)?)\s+(?:MAHALLESİ|MAHALLESI|Mahallesi|mahallesi|MAH\.|Mah\.)/);
  if (!m) return '';
  var words = m[1].split(/\s+/).filter(function (w) { return !/^(yalova|merkez|satılık|satilik|kiralık|kiralik|ve|de|da)$/i.test(w); });
  return words.join(' ').toLocaleLowerCase('tr').replace(/(^|\s)\S/g, function (c) { return c.toLocaleUpperCase('tr'); });
}

// Kısa Google Haritalar bağlantısından koordinat (bulunamazsa boş)
function siteCoords_(shortUrl) {
  if (!shortUrl) return '';
  try {
    var url = shortUrl;
    for (var i = 0; i < 3; i++) {
      var res = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
      var loc = res.getHeaders()['Location'] || res.getHeaders()['location'];
      var text = loc || res.getContentText().slice(0, 4000);
      var m = String(text).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || String(text).match(/[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/) || String(text).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      if (m) return Number(m[1]).toFixed(5) + ', ' + Number(m[2]).toFixed(5);
      if (!loc) break;
      url = loc;
    }
  } catch (e) { /* önemsiz */ }
  return '';
}

function siteParse_(html, path, deal, group) {
  var title = siteDecode_((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]);
  var price = siteDecode_((html.match(/<h3[^>]*>\s*([0-9][0-9.,]*\s*(?:TL|₺|USD|EUR|\$|€|£))\s*<\/h3>/) || [])[1]);
  if (/^0([.,]0+)?\s*TL$/.test(price)) price = '';
  var box = (html.match(/property-amenities-box[\s\S]*?<\/ul>/) || [''])[0];
  var lis = [];
  var re = /<li[^>]*>([\s\S]*?)<\/li>/g;
  var m;
  while ((m = re.exec(box))) lis.push(siteDecode_(m[1]));
  var descRaw = (html.match(/about-property-content">([\s\S]*?)<div class="about-property-cta"/) || [])[1] || '';
  var desc = siteDecode_(descRaw);
  var imgs = [];
  var ri = /(?:src|href|data-src)="([^"]*\/uploads\/[^"]+\.(?:webp|jpe?g|png))"/gi;
  while ((m = ri.exec(html))) {
    var u = m[1].replace(/^http:/, 'https:').replace(/storage\/+uploads/, 'storage/uploads');
    if (imgs.indexOf(u) < 0) imgs.push(u);
  }
  var seller = html.split('Satıcı Bilgileri')[1] || '';
  var agent = siteDecode_((seller.match(/<h5[^>]*>([\s\S]*?)<\/h5>/) || [])[1]);
  if (/bilgisi yok/i.test(agent)) agent = '';
  var agentTel = agent ? ((seller.match(/href="tel:([0-9+ ]+)"/) || [])[1] || '') : '';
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
    else if (kv && /^(var|evet)$/i.test(val)) feats.push(key.replace(/içeresinde|içerisinde/i, 'içinde'));
    else if (kv && /^takas$/i.test(key)) { if (/var|evet/i.test(val)) feats.push('Takas'); }
    else if (kv && /^(yok|hayır)$/i.test(val)) { /* olumsuzlar yazılmaz */ }
    else if (kv) facts.push(key + ': ' + val);
    else facts.push(li);
  });
  var text = desc;
  if (facts.length) text += (text ? '\n\n' : '') + facts.join(' · ');

  var kind = siteKind_(group, title);
  return {
    'İlan Başlığı': title,
    'Fiyat': price,
    'Kategori': deal + ' ' + kind,
    'İmar Durumu': row.imar,
    'm²': row.size,
    'Açıklama': text,
    'Görsel URL': imgs.slice(0, 20).join('|||'),
    'Danışman Bilgileri': agent || 'Palmiye Yatırım',
    'Danışmanın Telefon Numarası': agentTel ? formatPhoneTr_(agentTel) : '',
    'Durum': 'Aktif',
    'Bölge': siteRegion_(title + ' ' + desc),
    'Mahalle': siteNeighborhood_(title),
    'Oda Sayısı': row.rooms,
    'Kat': row.floor,
    'Bina Yaşı': row.age,
    'Isınma': row.heating,
    'Özellikler': feats.join(', '),
    'Konum': '',
    '_map': mapUrl,
    'Site Linki': SITE_ROOT + path,
  };
}

function formatPhoneTr_(tel) {
  var d = String(tel).replace(/\D/g, '');
  if (d.length === 12 && d.indexOf('90') === 0) d = d.slice(2);
  if (d.length === 10) d = '0' + d;
  return d.length === 11 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7, 9) + ' ' + d.slice(9) : tel;
}

// Sitedeki tüm ilan yolları -> [yol, satılık/kiralık, grup]
function siteAllPaths_() {
  var seen = {};
  var list = [];
  SITE_CATEGORIES.forEach(function (c) {
    siteLinks_(siteFetch_(c[0])).forEach(function (p) {
      if (!seen[p]) { seen[p] = 1; list.push([p, c[1], c[2]]); }
    });
  });
  // Yalnızca danışman sayfasında görünen ilanlar
  var team = siteFetch_('/tr/ekibimiz');
  var re = /href="(?:https?:\/\/(?:www\.)?palmiyeyatirim\.com)?(\/tr\/ekibimiz\/[a-z0-9-]+)"/g;
  var m;
  var pages = [];
  while ((m = re.exec(team))) if (pages.indexOf(m[1]) < 0) pages.push(m[1]);
  pages.forEach(function (pg) {
    siteLinks_(siteFetch_(pg)).forEach(function (p) {
      if (!seen[p]) {
        seen[p] = 1;
        list.push([p, /kiral/i.test(p) ? 'Kiralık' : 'Satılık', /arsa|tarla/.test(p) ? 'arsa' : /dukkan|isyeri|is-yeri|magaza|imalathane/.test(p) ? 'isyeri' : 'emlak']);
      }
    });
  });
  return list;
}

function siteImport_(dryRun) {
  var sh = listingSheet_();
  var existing = {};
  readRows_(sh).forEach(function (r) {
    if (r['Site Linki']) existing[String(r['Site Linki']).trim()] = 1;
    existing['t:' + lowerTr_(String(r['İlan Başlığı'] || '').trim())] = 1;
  });
  var paths = siteAllPaths_();
  var added = [];
  var skipped = 0;
  paths.forEach(function (p) {
    var url = SITE_ROOT + p[0];
    if (existing[url]) { skipped++; return; }
    var html = siteFetch_(p[0]);
    if (!html) return;
    var row = siteParse_(html, p[0], p[1], p[2]);
    if (!row['İlan Başlığı'] || existing['t:' + lowerTr_(row['İlan Başlığı'])]) { skipped++; return; }
    var map = row['_map'];
    delete row['_map'];
    if (dryRun) {
      added.push(row);
      return;
    }
    row['Konum'] = siteCoords_(map);
    row['Eklenme Tarihi'] = now_();
    row['Son Güncelleme'] = now_();
    appendObject_(sh, row);
    existing[url] = 1;
    added.push(row);
  });
  if (!dryRun && added.length) log_('sistem', 'Siteden ilan aktarıldı', '', added.length + ' ilan');
  return { found: paths.length, added: added, skipped: skipped };
}

function siteIlanlariniDene() {
  var r = siteImport_(true);
  Logger.log('Sitede ' + r.found + ' ilan, eklenecek ' + r.added.length + ', zaten var ' + r.skipped);
  r.added.slice(0, 200).forEach(function (row) {
    Logger.log([row['Kategori'], row['İlan Başlığı'], row['Fiyat'], row['Bölge'] || '-', row['Danışman Bilgileri'], (row['Görsel URL'] ? row['Görsel URL'].split('|||').length : 0) + ' foto'].join(' | '));
  });
}

function siteIlanlariniAktar() {
  var r = siteImport_(false);
  Logger.log('Sitede ' + r.found + ' ilan, eklendi ' + r.added.length + ', zaten vardı ' + r.skipped);
}

// ---------- Haftalık yedek ----------
// Tüm Sheet'in (sayfalar + bu script) kopyasını Drive'a "Palmiye Yedek <tarih>" adıyla kaydeder.
// Yalnızca Sheets iznini kullanır (Drive izni istemez); böylece yayındaki uygulamanın izinleri değişmez.
// Eski yedekleri silmez: Drive'da "Palmiye Yedek" diye aratıp gerekirse elle temizleyin.
function yedekAl() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = 'Palmiye Yedek ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
  ss.copy(name);
  log_('sistem', 'Yedek alındı', '', name);
  return name;
}

// Bir kez çalıştırılır: her pazar sabahı 03:xx'te yedekAl'ı çalıştıran zamanlayıcıyı kurar ve ilk yedeği hemen alır.
function haftalikYedekKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'yedekAl') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('yedekAl').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  return yedekAl();
}
