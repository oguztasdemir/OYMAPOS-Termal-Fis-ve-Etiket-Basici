<div align="center">

# 🏷️ OYMAPOS — Kurumsal Etiket & Fiş Otomasyon Merkezi

**Süpermarketler, şarküteriler, manavlar ve perakende satış noktaları için geliştirilmiş; yüksek performanslı, bağımsız ve modern Etiket & Fiş Baskı Kontrol Merkezi.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.95%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20%26%20Verified-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20LAN%20PWA-0078D6?style=for-the-badge&logo=windows&logoColor=white)](#-kurulum-ve-başlatma)
[![Version](https://img.shields.io/badge/Sürüm-v2.0-7C3AED?style=for-the-badge)](#-öne-çıkan-yetenekler)
[![License](https://img.shields.io/badge/Lisans-MIT-10B981?style=for-the-badge)](LICENSE)

[Öne Çıkan Yetenekler](#-öne-çıkan-yetenekler) •
[Sistem Panelleri](#-sistem-panelleri-ve-kullanım-kılavuzu) •
[Güvenlik & Mimari](#-mimari-ve-teknoloji-yığını) •
[Kurulum](#-kurulum-ve-başlatma) •
[Ağ Portalı](#-ağ-ve-cihaz-portalı) •
[Ekran Görüntüleri](#-ekran-görüntüleri-ve-panel-galerisi)

</div>

---

**OYMAPOS**, herhangi bir özel POS veya ERP yazılımına bağımlı kalmadan; panodan kopyalanan listeleri, Excel/CSV dosyalarını, kasa verilerini veya barkod tarayıcı girişlerini **akıllı barkod algılama motoru** ile otomatik ayrıştırır. **4.900+ ürünlük** market stoklarını milisaniyeler içinde yönetir; masaüstü kontrol paneli, yerel ağ aktarım portalı (`/sync`) ve **HTTPS canlı kameralı mobil reyon terminali** (`/mobile`) üzerinden tek tıkla termal ve lazer yazıcılardan yasal standartlara uygun etiket basılmasını sağlar.

---

## 🚀 Öne Çıkan Yetenekler

- 📦 **4.900+ Ürünlük Yüksek Hızlı Stok Yönetimi:** Excel benzeri tablo gridi, anlık arama (`Ctrl+K`), `Shift + Tık` aralık seçimi, `Ctrl + Tık` çoklu seçim, toplu yazdırma ve Excel/CSV/JSON dışa aktarım.
- 🔎 **Ayrıştırılmış Akıllı Filtreler (`Fiyatı Değişenler` vs `Yeni Eklenenler`):** Satış fiyatı ile raf etiketi uyuşmayan mevcut ürünler (`⚠️ Fiyatı Değişenler`) ile sisteme yeni girip henüz etiketi basılmamış ürünler (`✨ Yeni Eklenenler`) ayrı sekmelerde net biçimde takip edilir.
- 📊 **Stand & Fiyat Grupları Kontrol Merkezi:** Kara listede olsa bile aynı fiyatta olması gereken stand ürün gruplarını (Parti/Süper/Küçük Boy Cipsler, Jelibon markaları, Meyveli Sodalar, dondurma serileri vb.) tek pencerede denetler, fiyat sapmalarını yakalar ve tek tuşla hedef fiyata eşitler.
- 📱 **Dikey Kilitli & 0°/90° Otomatik Yönlü Mobil Barkod Tarayıcı:** Uygulama kurmadan PWA olarak çalışan mobil terminal, dikey ekran kilidi (Portrait Lock) ve 0°/90° hibrit tarama motoruyla hem yatay hem dikey barkodları zahmetsizce okur.
- 🔒 **Paralel HTTPS Canlı Mobil Kamera Sunucusu (Port `8001`):** iOS Safari ve Android Chrome güvenlik kurallarına tam uyumlu SSL destekli `https://[IP]:8001/mobile` servisi ile kesintisiz canlı kamera erişimi.
- ⚡ **Ctrl+V ile Saniyeler İçinde Fiyat Güncelleme:** Muhasebe programı (VegaWin vb.) veya Excel'den kopyalanan satırları renk kodlu 2 aşamalı güvenlik masasından geçirerek aktarır; hatalı işlemlerde tek tıkla geri alma (Rollback / Undo) sunar.
- 🛡️ **Kurumsal Güvenlik Sıkılaştırması & SQLite Yedek Doğrulaması:** Yalnızca `localhost` üzerinden erişilebilen kritik yönetici uç noktaları, yerel ağ (LAN) kapsamlı CORS politikası ve `PRAGMA integrity_check` doğrulamalı güvenli yedek geri yükleme.
- 🎨 **Canlı Etiket Tasarım Stüdyosu:** 76×40mm, 60×40mm, 40×20mm standart market şablonları, resmi Yerli Üretim Logosu, 1 KG / 1 LT birim fiyat kutusu ve birebir canlı önizleme.

---

## 📖 Sistem Panelleri ve Kullanım Kılavuzu

### 1. 📦 Güncel Stok & Hızlı Etiket Masası
* **Canlı Arama & Anlık Sıralama:** Barkod veya ürün adına göre 4.900+ ürün arasında gecikmesiz filtreleme; barkod, ad, satış fiyatı ve etiket fiyatına göre tek tıkla sıralama.
* **Net Ayrıştırılmış Durum Filtreleri:**
  * `Tüm Stok`: Aktif katalogdaki tüm ürünler.
  * `⚠️ Fiyatı Değişenler`: Kasa satış fiyatı ile basılı raf etiketi fiyatı farklı olan mevcut ürünler.
  * `✨ Yeni Eklenenler`: Sisteme yeni eklenip henüz etiketi basılmamış ürünler.
  * `⏸️ Satışı Durdurulanlar`: Silinmeden pasife alınan, yeni fiyat geldiğinde otomatik aktife dönen ürünler.
  * `🚫 Kara Liste`: Kural veya manuel seçimle engellenen ürünlerin merkezi yönetimi.
* **Çoklu Seçim & Toplu İşlemler:** `Shift + Tık` (aralık seçimi) ve `Ctrl + Tık` (bağımsız çoklu seçim) ile seçilen ürünleri tek tıkla yazıcıya gönderme, kara listeye alma veya pasife çekme.
* **Hızlı Dışa Aktarım:** Tüm stoğu veya filtrelenmiş görünümü tek tıkla **Excel (`.xlsx`)**, **CSV (`.csv`)** veya **JSON** olarak indirme.

### 2. 📊 Stand & Fiyat Grupları Kontrol Merkezi
* **Stand Bazlı Otomatik Gruplama:** Cips boyları (Parti Boy, Süper Boy, Küçük Boy, Cheetos, Master Potato, Cipso Tube, Pringles), jelibon markaları (Bebeto, Haribo, Kent, Ülker Yupo), meyveli sodalar ve sabit fiyatlı dondurma serileri otomatik sınıflandırılır.
* **Kara Liste Dahil Tam Denetim:** Kara listede bulunan ürünler dahi grup bazlı fiyat tutarlılığı kontrolünden kaçmaz.
* **Sadece Farklı Fiyatlılar & Toplu Eşitleme:** Grup içi baskın fiyattan sapan ürünler anında işaretlenir; hedef fiyat girilerek seçili tüm barkodlar tek tuşla eşitlenir ve fiyat geçmişine kaydedilir.

### 3. ⚡ Fiyat Güncelleme Masası (`Ctrl+V` & Excel)
* **Doğrudan Panodan Yapıştırma:** Muhasebe programından veya Excel'den kopyalanan tablolar akıllı ayrıştırıcı tarafından otomatik okunur.
* **2 Aşamalı Renk Kodlu Güvenlik Kontrolü:** Zam gelenler, indirim yapılanlar ve yeni ürünler veritabanına işlenmeden önce onay masasında incelenir.
* **Tek Tıkla Geri Alma (Rollback / Undo):** Hatalı aktarımlarda son toplu işlem güvenle geri alınır.

### 4. 📊 Günlük Fiyat Değişim Raporları & A4 Barkod PDF
* **Kaynak Bazlı Filtreleme:** Mobil terminal, masaüstü panel veya toplu aktarımdan gelen değişimler ayrı ayrı süzülür.
* **A4 Büyük Barkodlu Değişim Dökümü:** Reyon görevlisinin reyonda gezerken el terminali veya telefonla okutabileceği yüksek kontrastlı A4 barkod PDF raporu üretilir.
* **Otomatik Etiket Fiyatı Eşitleme:** Etiket basımı tamamlandığında tek tıkla basılı etiket fiyatları güncel kasa fiyatına eşitlenir.

### 5. 🎨 Etiket Tasarım Stüdyosu & Şablonlar
* **Standart Market Ebatları:** `76×40 mm` (Standart Raf), `60×40 mm` (Kompakt), `40×20 mm` ve özel ölçüler.
* **Yasal & Bilgilendirici Ögeler:** Resmi Yerli Üretim Logosu, otomatik hesaplanan `1 KG / 1 LT` Birim Fiyat Kutusu, gramaj rozeti, reyon kodu ve barkod/QR bileşenleri.
* **Canlı Önizleme:** Sürükle-bırak yerleşim düzenlemeleri yazıcıya gönderilmeden önce birebir görüntülenir.

### 6. 📱 Mobil Reyon Terminali (PWA & Canlı Kamera)
* **Dikey Kilit (Portrait Lock):** `manifest.json` (`portrait-primary`) ve ekran yön kilidi sayesinde reyon kullanımında ekranın istenmeden dönmesini engeller.
* **0° / 90° Otomatik Yönlü Hibrit Tarayıcı:** Donanım `BarcodeDetector`, `Html5Qrcode` (ZXing) ve sunucu destekli çözümleme ile telefon dik tutulurken hem yatay (0°) hem dikey (90°) barkodları yüksek hızda yakalar; fener ve yakınlaştırma desteği sunar.
* **HTTPS Canlı Kamera (`Port 8001`):** Tarayıcı kamera izinleri için otomatik olarak güvenli `https://[IP]:8001/mobile` adresine yönlendirir.
* **Reyondan Fiyat Güncelleme & Piyasa Radarı:** Kasa fiyatı ile raf etiketini karşılaştırır, tek dokunuşla fiyat günceller ve zincir market fiyat kıyaslamasını gösterir.
* **Kablosuz Basım Kuyruğu & Günlük Değişenler:** Ters kronolojik kuyrukla okutulan son ürün en üstte görünür, tek dokunuşla kasadaki termal yazıcıya gönderilir.

### 7. 🔄 Dükkan Ağı Senkronizasyonu (`/sync`) & Termal Yazıcılar
* **Yerel Ağ Veri Aktarımı:** Diğer dükkan bilgisayarlarından `http://[IP]:8000/sync` üzerinden dosya/pano aktarımı ve 27/28/29 ile başlayan terazi/manav barkodlarını otomatik ayrıştırma.
* **Doğrudan Termal Yazıcı Sürücüsü:** Xprinter, Zebra, Argox, HPRT, Bixolon ve benzeri termal yazıcılarla Windows RAW Spooler (ZPL / TSPL) entegrasyonu, koyuluk (darkness) ve yatay/dikey ofset kalibrasyonu.

---

## 🛡️ Güvenlik Mimarisi ve Yedekleme Bütünlüğü

OYMAPOS, yerel ağda çalışan bir perakende otomasyon sunucusu olarak savunma odaklı güvenlik katmanlarıyla sıkılaştırılmıştır:

| Güvenlik Katmanı | Uygulama Detayı |
| :--- | :--- |
| **🔐 Localhost-Only Yönetici Koruması** | `require_localhost` bağımlılığı ile `/api/system/backup`, `/api/system/restore`, `/api/system/shutdown`, `/api/system/get-clipboard`, klasör tarama ve tüm geçmişi temizleme uç noktaları yalnızca ana bilgisayardan (`127.0.0.1` / `::1`) kabul edilir; ağdaki diğer cihazlara kapalıdır. |
| **🌐 LAN Kapsamlı CORS Politikası** | Tarayıcı çapraz kaynak erişimi yalnızca `localhost`, `127.0.0.1` ve RFC 1918 özel ağ aralıklarıyla (`192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`) sınırlandırılmıştır. |
| **🗄️ SQLite Yedek Bütünlük Doğrulaması** | Yedek geri yükleme sırasında maksimum 100 MB boyut limiti, `SQLite format 3` ikili dosya imzası kontrolü ve geçici kopya üzerinde `PRAGMA integrity_check` doğrulaması çalıştırılır; ardından WAL/SHM kalıntıları güvenle temizlenir. |
| **🔒 Çift Port HTTP + HTTPS Yapısı** | Masaüstü ve hızlı LAN erişimi için port `8000` (HTTP), mobil tarayıcıların zorunlu kıldığı canlı kamera erişimi için paralel port `8001` (HTTPS/SSL) servisi çalışır. |

---

## 🏗️ Mimari ve Teknoloji Yığını

| Katman | Teknoloji & Bileşenler |
| :--- | :--- |
| **Backend Sunucu** | Python 3.10+, FastAPI, Uvicorn (otomatik boş port seçimi + paralel HTTPS thread), Pydantic, GZip & Anti-Cache Middleware |
| **Veritabanı & Depolama** | SQLite (`market_sistemi.db`, WAL modu), JSON şablon/ayar/kara liste yapılandırmaları, ZIP yedekleme |
| **Frontend (Masaüstü & Mobil)** | Modüler HTML Partial enjeksiyonu, Vanilla ES6+ JavaScript, duyarlı CSS tema mimarisi, PWA (`manifest.json`), `BarcodeDetector` & `Html5Qrcode` |
| **Baskı & Dosya İşleme** | Windows RAW Spooler (`pywin32`, ZPL / TSPL), `openpyxl` (Excel), `Pillow`, `qrcode`, A4 Barkod PDF oluşturucu |

```text
Etiket Yazdırıcı/
├── main.py                  # Ana başlatıcı (HTTP :8000 + paralel HTTPS :8001, otomatik port & tarayıcı)
├── BASLAT.bat               # Windows tek tıkla başlatma betiği
├── requirements.txt         # Python bağımlılıkları
├── backend/
│   ├── app.py               # FastAPI uygulaması, LAN CORS, GZip, dinamik partial motoru
│   ├── controllers/         # Modüler REST API yönlendiricileri (products, price_groups, system, print, report...)
│   ├── services/            # SQLite depo katmanı (db/), yazıcı, şablon ve senkronizasyon servisleri
│   └── utils/               # Ağ/güvenlik (require_localhost), metin/kara liste ve yanıt yardımcıları
├── frontend/
│   ├── index.html           # Masaüstü kontrol merkezi
│   ├── mobile.html          # Mobil reyon terminali (PWA + dikey kilit + 0°/90° tarayıcı)
│   ├── sync.html            # Yerel ağ veri aktarım portalı
│   ├── partials/            # Sekme ve modal bileşenleri (modal_price_groups.html vb.)
│   ├── js/                  # Masaüstü, mobil ve modül betikleri
│   └── stiller/             # Masaüstü (açık/koyu tema) ve mobil stil dosyaları
└── data/                    # Veritabanı, ayarlar, şablonlar ve SSL sertifikaları (data/sertifikalar/)
```

---

## ⚙️ Kurulum ve Başlatma

### 1. Tek Tıkla Başlatma (Windows — Önerilen)
Proje ana dizinindeki **`BASLAT.bat`** dosyasına çift tıklayın. Betik Python ortamını ve bağımlılıkları kontrol ederek sunucuyu otomatik başlatır ve masaüstü arayüzünü tarayıcınızda açar.

### 2. Manuel Başlatma (Geliştirici Modu)
```bash
# 1. Depoyu klonlayın veya proje klasörüne geçin
cd "Etiket Yazdırıcı"

# 2. Gerekli Python paketlerini yükleyin
pip install -r requirements.txt

# 3. Sunucuyu başlatın
python main.py
```

> [!TIP]
> **HTTPS Canlı Mobil Kamera (`Port 8001`):** `data/sertifikalar/cert.pem` ve `data/sertifikalar/key.pem` dosyaları mevcut olduğunda `main.py` otomatik olarak paralel HTTPS sunucusunu `port + 1` (varsayılan `8001`) üzerinde başlatır. Port `8000` doluysa sistem otomatik olarak bir sonraki boş portu seçer.

---

## ⌨️ Klavye Kısayolları

| Kısayol | Açıklama |
| :--- | :--- |
| **`F2`** | Hızlı Fiyat Gör & Barkod / Stok Sorgulama penceresini açar. |
| **`Ctrl + K`** | Doğrudan ürün arama çubuğuna odaklanır. |
| **`Shift + Tık`** | Ürün tablosunda seçilen iki satır arasındaki tüm ürünleri toplu seçer (Aralık Seçimi). |
| **`Ctrl + Tık`** | Ürün tablosunda istenen satırları tek tek çoklu seçime ekler veya çıkarır. |
| **`ESC`** | Açık olan modal, önizleme, düzenleme penceresini veya çoklu seçimi kapatır/temizler. |

---

## 🌐 Ağ ve Cihaz Portalı

| Modül | Adres | Açıklama |
| :--- | :--- | :--- |
| 🖥️ **Masaüstü Kontrol Merkezi** | `http://localhost:8000/` | Ürünler, fiyat grupları, fiyat güncelleme, raporlama, stüdyo ve yönetici ayarları. |
| 💻 **Veri Aktarım Masası** | `http://[IP_ADRESI]:8000/sync` | Yerel ağdaki diğer bilgisayarlardan dosya ve pano aktarımı. |
| 📱 **Reyon Mobil Terminali (HTTP)** | `http://[IP_ADRESI]:8000/mobile` | Telefon üzerinden hızlı fiyat sorgulama, kuyruk ve günlük değişim takibi. |
| 🔒 **Canlı Mobil Kamera (HTTPS)** | `https://[IP_ADRESI]:8001/mobile` | iOS/Android tarayıcılarında tam ekran canlı barkod tarayıcı (0°/90° + dikey kilit). |

---

## 📸 Ekran Görüntüleri ve Panel Galerisi

### 🖥️ 1. Masaüstü Kontrol Merkezi Panelleri

| Ekran Önizlemesi | Modül & Özellik Açıklaması |
| :--- | :--- |
| <img src="docs/images/desktop_dashboard.png" width="540" alt="Masaüstü Ana Kontrol Paneli"> | ### 🏠 Ana Kontrol Paneli (Dashboard)<br><br>• **Genel Stok Özeti:** 4.900+ ürünlük katalog durumu, fiyatı değişenler ve yeni eklenenlerin canlı sayaçları.<br>• **Canlı Yazıcı & Sistem Sağlığı:** Seçili termal yazıcının bağlantı durumu ve yerel ağ adresleri.<br>• **Hızlı Geçiş Kartları:** Tek tıkla ürün masasına, fiyat aktarımına, raporlara veya stüdyoya erişim. |
| <img src="docs/images/desktop_products.png" width="540" alt="Masaüstü Ürünler ve Hızlı Etiket Masası"> | ### 📦 Ürünler & Hızlı Etiket Masası<br><br>• **Ayrıştırılmış Filtre Çubuğu:** `Tüm Stok`, `⚠️ Fiyatı Değişenler`, `✨ Yeni Eklenenler`, `⏸️ Satışı Durdurulanlar` ve `🚫 Kara Liste`.<br>• **Çoklu Seçim & Toplu Baskı:** `Shift + Tık` / `Ctrl + Tık` ile seçili ürünleri anında yazdırma.<br>• **Hızlı Dışa Aktarım:** Tek tıkla Excel (`.xlsx`), CSV, JSON ve Değişenler PDF çıktısı. |
| <img src="docs/images/desktop_price_update.png" width="540" alt="Fiyat Güncelleme Masası"> | ### ⚡ Fiyat Güncelleme Masası (`Ctrl+V` & Excel)<br><br>• **Panodan Doğrudan Yapıştırma:** Muhasebe/POS yazılımlarından kopyalanan listeleri saniyeler içinde ayrıştırır.<br>• **Renk Kodlu 2 Aşamalı Onay:** Zam gelenler, indirimler ve yeni ürünler kayıt öncesi net biçimde incelenir.<br>• **Geri Alma (Rollback / Undo):** Hatalı aktarımlarda tek tıkla önceki fiyatlara güvenli dönüş. |
| <img src="docs/images/desktop_price_reports.png" width="540" alt="Fiyat Değişim Raporları ve A4 Barkod PDF"> | ### 📊 Günlük Değişim Raporları & A4 Barkod PDF<br><br>• **Kaynak Bazlı Filtreleme:** Mobil terminal, masaüstü düzenleme ve toplu aktarım kaynaklarına göre süzme.<br>• **A4 Büyük Barkodlu PDF:** Reyonda el terminali veya telefonla taramaya uygun büyük barkodlu çıktı.<br>• **Otomatik Etiket Eşitleme:** Baskı sonrası tek tıkla raf etiket fiyatlarını güncel fiyata eşitleme. |
| <img src="docs/images/desktop_studio.png" width="540" alt="Etiket Tasarım Stüdyosu"> | ### 🎨 Etiket Tasarım Stüdyosu & Şablonlar<br><br>• **Standart Raf Ölçüleri:** 76×40 mm, 60×40 mm, 40×20 mm ve özelleştirilebilir şablonlar.<br>• **Yasal Bileşenler:** Resmi Yerli Üretim Logosu, 1 KG / 1 LT birim fiyat kutusu ve reyon kodu.<br>• **Birebir Canlı Önizleme:** Yazdırma öncesi piksel hassasiyetinde tasarım kontrolü. |

---

### 📱 2. Mobil Reyon Terminali (Telefon Arayüzü)

| Ekran Önizlemesi | Modül & Özellik Açıklaması |
| :--- | :--- |
| <img src="docs/images/mobile_scan_active.png" width="280" alt="Mobil Fiyat Gör ve 0/90 Derece Barkod Tarayıcı"> | ### 🏷️ Fiyat Gör & 0°/90° Canlı Tarayıcı<br><br>• **Dikey Kilit & 0°/90° Tarama:** Telefon dik tutulurken hem yatay hem dikey barkodları anında yakalar (`HTTPS :8001`).<br>• **Kasa & Raf Karşılaştırması:** Satış fiyatı ile basılı etiket fiyatını yan yana gösterir.<br>• **Anlık Güncelleme & Piyasa Radarı:** Reyondan fiyat düzenleme ve zincir market kıyaslaması. |
| <img src="docs/images/mobile_queue.png" width="280" alt="Mobil Kablosuz Basım Kuyruğu"> | ### 📋 Kablosuz Basım Kuyruğu<br><br>• **Ters Kronolojik Liste:** En son okutulan ürün daima en üstte yer alır.<br>• **Tek Dokunuşla Kasaya Gönder:** Reyonda toplanan etiketler kablosuz olarak kasadaki termal yazıcıya iletilir.<br>• **Adet & Fiyat Düzenleme:** Baskı öncesi etiket adedi veya fiyat bilgisi anında revize edilebilir. |
| <img src="docs/images/mobile_changes.png" width="280" alt="Mobil Günlük Değişenler ve PDF Döküm"> | ### 📊 Günlük Değişenler & Mobil PDF<br><br>• **Günün Fiyat Hareketleri:** Gün içinde fiyatı değişen tüm ürünler zam/indirim oranlarıyla listelenir.<br>• **Ekrandan Barkod Okutma:** Kasa veya el tipi okuyucu için ekranda büyük barkod görünümü açar.<br>• **Mobil PDF İndirme:** Günlük değişim listesini doğrudan telefona PDF olarak indirir. |

---

## 📄 Lisans

Bu proje **MIT Lisansı** ile lisanslanmıştır. Ayrıntılar için [LICENSE](LICENSE) dosyasına göz atabilirsiniz.
