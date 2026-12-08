# İçerik Yönetim Paneli (2. Aşama)

Panel adresi: `https://ALAN-ADI/admin` (giriş: `npm run create-admin` ile oluşturulan hesap).

## Kullanıcılar ve şifreler

- İlk hesap sunucuda `npm run create-admin` ile açılır. Diğer kullanıcılar panelde **Ayarlar › Kullanıcılar › Kullanıcı Ekle** ile eklenir:
  - **Davet E-postası Gönder:** kişiye 72 saat geçerli bir bağlantı gider, şifresini kendisi belirler.
  - **Şifreyi Ben Belirleyeyim:** şifreyi siz belirler ("Şifre Oluştur" ile güçlü bir şifre üretilip panoya kopyalanır) ve kişiye güvenli bir yoldan iletirsiniz.
- Giriş ekranındaki **Şifremi Unuttum** bağlantısı 1 saat geçerli bir sıfırlama e-postası gönderir. Kullanıcılar sayfasından başka bir kullanıcıya sıfırlama bağlantısı gönderilebilir ya da yeni şifresi doğrudan belirlenebilir.
- Şifre en az 8 karakter olmalı ve en az bir harf ile bir rakam içermeli. Şifre değişince o hesabın diğer cihazlardaki oturumları kapanır.
- **Roller:** Her kullanıcının bir rolü vardır:
  - **Yönetici:** tüm bölümler, kullanıcılar, site ayarları ve işlem geçmişi.
  - **Satış:** teklif talepleri, proforma, satış raporu ve potansiyel müşteriler.
  - **İçerik:** ürün tabloları, blog, projeler, saha fotoğrafları, SSS, ihracat ağı, videolar, sayfa metinleri ve yayınlama.
  Menü, kullanıcının rolüne göre değişir; sunucu da yetkisiz işlemleri reddeder. Rol değişikliği bir sonraki sayfa açılışında geçerli olur.
- Pasif yapılan kullanıcı giriş yapamaz. Kimse kendi hesabını silemez, pasif yapamaz veya rolünü değiştiremez; en az bir aktif Yönetici her zaman kalır.
- Herkes kendi şifresini **Hesabım** sayfasından değiştirebilir (kenar çubuğunda adınıza tıklayın).
- **İşlem Geçmişi (Ayarlar › İşlem Geçmişi):** Kim, neyi, ne zaman yaptı: talep durumu ve takip değişiklikleri, notlar, proforma kaydetme/gönderme, Excel aktarma, içerik ekleme/güncelleme/silme, yayınlama, kullanıcı işlemleri, girişler ve başarısız giriş denemeleri. Kayıtlar iki yıl saklanır. Her teklif talebinin detayında da o talebin geçmişi görünür.
- E-postalar için sunucuda SMTP ayarları ve `CLIENT_URL` (bağlantılardaki site adresi) gerekir. SMTP yoksa davet/sıfırlama e-postası gönderilemez; şifreler Kullanıcılar sayfasında belirlenir.

## Ekranlar

| Menü | Ne yapılır |
| --- | --- |
| **Ürünler** | Ürün ekleme, düzenleme, silme, gizleme; 3 dilde metin; ürün görseli; sıra ve kategori |
| **Ürün tabloları** | Ürün Tabloları ve Su Depoları sayfalarındaki model tabloları: ürün aileleri, sütunlar, modeller (Excel’den yapıştırma), görseller, su deposu seçici ayarları |
| **Sayfa metinleri** | Sitedeki tüm yazılar (ana sayfa bölümleri, iç sayfalar, SEO başlık/açıklamaları, footer, çerez bandı…) 3 dilde |
| **Blog yazıları** | 3 dilde yazı, kapak görseli, metin içi görsel, YouTube videosu, ilgili ürünler, SEO başlık/açıklama, zamanlanmış yayın |
| **Videolar** | YouTube videolarını bağlantıyla ekleme; Videolar sayfasında gösterim |
| **Site ayarları** | Telefon, WhatsApp, e-posta, adres, sosyal medya adresleri |
| **Yayınla** (sol alt) | Kaydedilen değişiklikleri siteye uygular |

### Nasıl çalışır?
1. Değişiklik yapıp **Kaydet**'e basın (veritabanına kaydedilir, site henüz değişmez).
2. Sol alttaki kutu "Yayınlanmamış değişiklikler var" der → **Yayınla**'ya basın.
3. Site yeni içerikle yeniden oluşturulur. Canlıda bu iş **GitHub Actions**'ta yapılır (genelde 3–6 dk),
   site sonra hostinge yüklenir (bkz. `docs/hosting-com-tr-deployment.md`). Her sayfa Google için hazır
   HTML olarak üretilir, sitemap güncellenir. Sol alttaki kutu adımları gösterir (Sırada → Site derleniyor
   → Sunucuya yükleniyor → Site Güncel) ve GitHub kaydına bağlantı verir.
4. Eski site, yenisi tamamen yüklenip doğrulanana kadar yayında kalır. Derleme ya da yükleme hata
   verirse eski site aynen kalır; kutu hatanın derlemede mi yüklemede mi olduğunu ve log'un son
   satırlarını gösterir. Aynı anda yalnızca bir yayın çalışır; durum sunucu yeniden başlasa da kaybolmaz.

### Ürünler
- Boş bırakılan İngilizce/Arapça alanlarda Türkçe metin gösterilir.
- **Sayfa adresi (slug)** ürün sayfasının adresidir (`/tr/products/adblue-tank`). Yayındaki bir ürünün
  adresini değiştirmeyin: Google'daki kayıt ve paylaşılan bağlantılar çalışmaz.
- Görsel: JPG/PNG/WEBP, en fazla 5 MB. Şeffaf arka planlı ürün fotoğrafı en iyi sonucu verir. Görsel
  yoksa sitede tank çizimi gösterilir.
- **Ticari bilgiler** (SKU, fiyat, stok, online satış): yalnızca veritabanında saklanır, siteye
  **gönderilmez**. İleride e-ticaret açıldığında kullanılacak.
- Kategoriler sabittir (Endüstriyel/Kimyasal/Su/Tarım/Özel). Yeni kategori geliştirme gerektirir.

### Ürün tabloları
- Veritabanında tablo yokken sitede broşürdeki tablolar (21 ürün ailesi, 162 model) gösterilir.
  Düzenlemek için ekrandaki **Broşür tablolarını içe aktar** butonuna basın (veya `npm run seed-content`).
- Her ürün ailesi: 3 dilde başlık ve açıklama, grup, sıra, görsel ve tabloda görünecek **sütunlar**.
- **Modeller:** “Satır ekle” ile tek tek veya **Excel’den yapıştır** ile toplu eklenir. Excel’de sütun
  sırası ekranda yazan sırayla aynı olmalıdır (ilk sütun ürün kodu). Satırlar ↑ ↓ ile sıralanır, ⧉ ile kopyalanır.
- Sayılar (1000, 48) sıralama ve filtrelerde kullanılır; “40-60”, “35 x 35”, 3/4" gibi değerler yazıldığı gibi gösterilir.
- **Görseller (galeri):** Ailenin “Görseller” kartına ve her modelin “Görseller” sütununa birden fazla fotoğraf
  yüklenebilir (aynı anda birden fazla dosya seçilebilir veya sürükleyip bırakılabilir). İlk fotoğraf **kapak**tır:
  listelerde, Su Depoları kartlarında, teklif formunda ve paylaşımlarda kullanılır. Sıra ← → ile, kapak ☆ ile değişir.
  Model sayfasındaki galeri sırası: modelin kapağı (yoksa ailenin kapağı) → modelin diğer fotoğrafları → ailenin
  ortak fotoğrafları. Aile başına en fazla 16, model başına en fazla 12 ek fotoğraf.
- **3D görünüm:** Model sayfasında “3D” seçilince fotoğraf, ziyaretçinin tarayıcısında otomatik olarak üç boyutlu
  bir görünüme dönüştürülür (arka plan ayrılır, ürüne hacim verilir; sürükleyerek yaklaşık ±30° döndürülür). Ek dosya
  gerekmez. Tek fotoğraftan üretildiği için ürünün arkası gösterilmez. En iyi sonucu **düz (beyaz / açık gri) zeminde,
  tek ürünün tamamının göründüğü** fotoğraflar verir; zemini ve başka nesneleri içeren sahne fotoğrafları zayıf sonuç
  verir. Paneldeki her fotoğrafın “3D önizleme” düğmesiyle sonuç yayınlamadan önce kontrol edilebilir.
- **Su deposu seçici:** işaretlenen ailelerin modelleri Su Depoları sayfasında filtrelenir (tip, yapı ve kullanım
  alanları buradan seçilir). Hacim ve Yükseklik sütunları dolu olmalıdır.
- Bir ürün ailesini sitede gizlemek için “Yayında / Gizli” düğmesini kullanın; silmek geri alınamaz.
- **Excel ile toplu güncelleme:** “Excel’e aktar” tüm modelleri tek dosyada indirir (Modeller sayfası).
  Dosyayı düzenleyip “Excel’den içe aktar” ile yükleyin; önce hangi ailede kaç modelin eklendiği/silindiği/değiştiği
  gösterilir, “Uygula” deyince kaydedilir. Dosyada olmayan aileler değişmez, model görselleri (kapak ve galeri) ürün koduna göre korunur.
  Dosyada panelde olmayan bir aile kimliği ve “Aile adı (TR)” varsa yeni aile **gizli** olarak eklenir.
- **Model sayfaları:** her model için otomatik bir sayfa oluşur (ör. `/tr/urun-tablolari/dikey-tanklar/rd-5000`,
  `/en/product-tables/vertical-tanks/rd-5000`). Son kısım ürün kodundan üretilir; yayındaki bir modelin kodunu
  değiştirmek adresini de değiştirir. Tablonun Türkçe adresi “Türkçe adres”, İngilizce/Arapça adresi “İngilizce ve
  Arapça adres (kimlik)” alanındadır (bkz. “Sayfa adresleri”).
- **Teklif sepeti:** ziyaretçiler birden fazla modeli sepete ekleyip adetleriyle tek talep gönderebilir; talep
  detayında ve bildirim e-postasında “Teklif sepeti” listesi görünür.

### Blog yazıları
- **Taslak** sitede görünmez; **Yayına al** dedikten sonra “Yayınla” ile siteye çıkar.
- Yayın tarihi ileri bir tarihse yazı zamanlanır; o tarihten sonraki ilk “Yayınla”da görünür.
- Yazı yalnızca **başlığı ve metni dolu olan dillerde** yayınlanır (boş dil için sayfa oluşturulmaz,
  Google'da tekrar eden içerik oluşmaz).
- Metin biçimi: `## Ara başlık`, `**kalın**`, `- liste`, `[bağlantı](https://…)`, tablo. Araç çubuğu
  ve **Önizleme** düğmesi yardımcı olur. Güvenlik için metne yazılan HTML kodu çalıştırılmaz.
- “Google görünümü (SEO)” bölümünde başlığın ve açıklamanın Google'da nasıl görüneceği önizlenir
  (başlık ~60, açıklama ~160 karakter önerilir).
- İlgili ürünler yazının sonunda bağlantı olarak çıkar; yazının sonundaki “Teklif Al” butonu
  ilk seçilen ürünü forma otomatik yazar.
- `npm run seed-content` ile 4 adet **taslak** yazı gelir (rotasyonel kalıplama, LLDPE/HDPE,
  kimyasal tank seçimi, AdBlue depolama). Genel teknik bilgilerdir; **yayından önce teknik
  ekip kontrol etmeli** ve firmaya özel bilgilerle zenginleştirilmelidir.

### Videolar
- YouTube bağlantısını yapıştırın (youtu.be, watch?v=, shorts bağlantıları kabul edilir).
- Sayfada önce yalnızca kapak görüntüsü yüklenir, video tıklanınca oynar (site hızlı kalır).
- **YouTube yükleme tarihi** girilen videolar Google video sonuçları için işaretlenir.

### Sertifikalar (Kalite ve Sertifikalar)

Panel › İçerik › **Sertifikalar**. Belgeler sitede üç yerde görünür: `/{dil}/certificates` sayfası (büyük kartlar: belge görseli, standart, geçerlilik,
belge no, belgelendiren kuruluş, akreditasyon; **Belgeyi görüntüle**, **PDF indir**,
**Doğrula**), ana sayfadaki “Sertifikalarımız” şeridi ve Kurumsal sayfa. Alt bilgideki
“Kalite ve Sertifikalar” bağlantısı da bu sayfaya gider.

- **İlk kurulum:** Panelde kayıt yokken sitede hazır gelen 4 BelCert belgesi (ISO 9001, 14001,
  45001, 10002) gösterilir. Düzenlemek için “Sitedeki sertifikaları içe aktar”a basın.
- **Yeni / yenilenen belge:** “Yeni sertifika” › standart, başlık, numara, tarihler… › **Sertifika
  PDF’i yükle**. Sitedeki belge görseli PDF’in ilk sayfasından tarayıcıda otomatik üretilir.
  EN / AR başlık ve kapsam boşsa otomatik çevrilir.
- **Süre:** Geçerlilik tarihi geçen belge bir sonraki **Yayınla**’da sitede gizlenir. Panel,
  bitişine 60 gün kalan belgeler için uyarı gösterir.
- Gizlenen ya da silinen belge sitede hazır listeyle yer değiştirmez; panelde en az bir kayıt
  olduğu sürece site paneldekini gösterir.

Not: Laboratuvar analiz raporları gibi üzerinde “reklam amacıyla kullanılamaz” yazan belgeler
siteye konmamalıdır.

### Sayfa metinleri
- Boş alan = sitedeki varsayılan metin (gri yazı olarak görünür). "Varsayılana dön" özelleştirmeyi kaldırır.
- `{{name}}` gibi süslü parantezli ifadeler otomatik doldurulur; silmeyin.
- Arama kutusu tüm bölümlerde arar.

## Sayfa adresleri (Türkçe / İngilizce)

Türkçe sayfaların adresleri Türkçe, İngilizce ve Arapça sayfalarınki İngilizcedir:

| Sayfa | Türkçe | İngilizce ve Arapça |
|---|---|---|
| Ürünler | `/tr/urunler` | `/en/products` |
| Su depoları | `/tr/su-depolari` | `/en/water-tanks` |
| Ürün tabloları | `/tr/urun-tablolari` | `/en/product-tables` |
| Model / teknik föy | `/tr/urun-tablolari/dikey-tanklar/rd-200/teknik-foy` | `/en/product-tables/vertical-tanks/rd-200/datasheet` |
| Depo seçici, karşılaştır | `/tr/depo-secici`, `/tr/karsilastir` | `/en/tank-finder`, `/en/compare` |
| Özel üretim / proje formu | `/tr/ozel-uretim`, `/tr/ozel-uretim/proje` | `/en/custom-molding`, `/en/custom-molding/project` |
| Sektörler | `/tr/sektorler/su-depolama` | `/en/industries/water` |
| Kurumsal, iletişim | `/tr/kurumsal`, `/tr/iletisim` | `/en/company`, `/en/contact` |
| Blog | `/tr/blog/<türkçe adres>` | `/en/blog/<ingilizce adres>` |
| Videolar, sertifikalar | `/tr/videolar`, `/tr/sertifikalar` | `/en/videos`, `/en/certificates` |
| KVKK, çerez politikası | `/tr/kvkk`, `/tr/cerez-politikasi` | `/en/privacy-policy`, `/en/cookie-policy` |

- Sabit sayfa adları `client/src/i18n/routeSlugs.js` dosyasındadır.
- Ürün tablosu, sektör ve ürün grubunun Türkçe adresi panelde “Türkçe adres / Türkçe bağlantı” alanındadır; blog
  yazısının İngilizce ve Arapça adresi “İngilizce ve Arapça sayfa adresi” alanındadır. Boş bırakılırsa ilk kayıtta
  başlıktan bir kez oluşturulur ve başlık sonradan değişse de aynı kalır. Aynı adres iki kayda verilemez.
- Yayındaki bir sayfanın adresini panelden değiştirmek, o adresle paylaşılmış linkleri çalışmaz hale getirir (panel uyarır).
- Önceki sitenin İngilizce kelimeli adresleri (`/tr/contact`, `/tr/product-tables/...`, `/en/kvkk`, eski blog adresleri)
  yeni adreslerine kalıcı (301) yönlenir. Kurallar her derlemede `client/src/routing/redirectRules.js` ile
  `.htaccess` dosyasına yazılır.
- Kodda sayfalar İngilizce adlarıyla kalır (`/products`, `/contact`); dile göre çeviri yalnızca tarayıcıda görünen
  adreste, linklerde, site haritasında ve Google etiketlerinde yapılır (`client/src/routing/PublicRouter.jsx`).

## Otomatik İngilizce ve Arapça çeviri

Panelde Türkçe girilen içerik, kaydedildiğinde İngilizceye ve Arapçaya otomatik çevrilir
(Anthropic’in Claude modeli, `claude-opus-5-5`). Kapsam: ürün grupları, ürün tabloları,
sektörler (ve sektördeki ürün adları), blog yazıları, referans projeler, saha fotoğrafları,
SSS, ihracat pazarları, videolar ve sayfa metinleri.

**Hangi alan çevrilir?** Türkçesi dolu olan ve
- İngilizce / Arapça karşılığı **boş** olan alanlar, ya da
- Türkçesi değiştirilmiş ama İngilizce / Arapçası **elle değiştirilmemiş** olan alanlar.

Elle yazılmış ya da düzeltilmiş bir çeviri **asla ezilmez**. Çeviriyi beğenmezseniz EN / AR
alanını düzeltip kaydetmeniz yeterli; Türkçe yeniden değişmedikçe ona dokunulmaz.

**Nasıl görünür?** Kayıt hemen tamamlanır; çeviri arka planda yapılır. Sağ altta
“İngilizce ve Arapça çeviri hazırlanıyor…” bildirimi çıkar, bitince “Çeviriler eklendi” olur
(uzun bir blog yazısı bir iki dakika sürebilir). Ardından **Yayınla**’ya basın. Çeviri
yapılamazsa bildirim nedenini söyler; içerik Türkçe kaydedilmiş olarak kalır.

Çeviri kuralları: ürün kodları, LLDPE/HDPE gibi malzeme adları, sayılar, ölçüler, birimler,
bağlantılar ve Markdown biçimi korunur; bilgi eklenmez ya da çıkarılmaz. Alan uzunluk sınırı
aşılırsa çeviri kısaltılır (ör. SEO başlığı 70 karakter). Makine çevirisidir: özellikle
teknik ve satış metinlerini yayından önce bir kez okumanız önerilir.

**Ayarlar** (`server/.env`):

| Değişken | Açıklama |
| --- | --- |
| `ANTHROPIC_API_KEY` | console.anthropic.com’dan alınan API anahtarı. Boşsa otomatik çeviri kapalıdır, panel eskisi gibi çalışır. |
| `AUTO_TRANSLATE` | `false` yapılırsa anahtar dursa da çeviri kapanır. |

Kontrol: `cd server && npm run check-env` çıktısında `Translation: on` görünmelidir.
Maliyet: kullanım başına ücretlendirilir; her kayıtta yalnızca değişen alanlar çevrilir.

## İlk kurulum (sunucuda bir kez)

```bash
cd server
npm install
npm run seed-content     # sitedeki mevcut 5 ürünü ve iletişim bilgilerini veritabanına aktarır
```

Veritabanında hiç ürün yoksa site kendi içindeki ürün listesini gösterir. İlk ürün eklendiği
(veya seed çalıştırıldığı) andan itibaren ürünler tamamen panelden yönetilir.

## Sunucu gereksinimleri
- **Canlı ortam (Hosting.com.tr, cPanel):** tüm kurulum, ortam değişkenleri, yayınlama ve yedekleme
  `docs/hosting-com-tr-deployment.md` belgesindedir. Site sunucuda derlenmez (`PUBLISH_MODE=github`).
- **Geliştirme / kendi sunucunuz:** `PUBLISH_MODE=local` ile Yayınla, API'nin yanındaki `client`
  klasöründe `npm run build` çalıştırır (`client` içinde `npm install` yapılmış olmalı; farklı
  konumdaysa `server/.env` → `CLIENT_DIR`).
- Yedekleme: MongoDB veritabanı (`npm run backup-db` veya Atlas yedekleri) + yüklenen görseller (`UPLOAD_DIR`).
