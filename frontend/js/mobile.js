/**
 * =========================================================================
 * 📱 OYMAPOS MOBİL KAMERA & BARKOD TARAMA MOTORU (1-1 BİREBİR KODLAR)
 * Donanım BarcodeDetector, ZXing, Kırmızı Lazer Çizgisi, Fener & Zoom
 * =========================================================================
 */

// Paylaşılan Global Değişkenler
let isScanningLive = false;
let isGlareModeActive = false;
let currentBarcode = "";
let currentProduct = null;
let isNewProduct = false;
let mobileQueue = [];
let mediaStreamObj = null;
let frameDetectionInterval = null;
let html5QrCode = null;
let zxingReader = null;
let activeVideoTrack = null;
let isTorchOn = false;
// Zoom seviyesini localStorage'dan yükle (Varsayılan 1.0)
let currentZoomLevel = parseFloat(localStorage.getItem('oymapos_camera_zoom') || '1.0');
if (isNaN(currentZoomLevel) || currentZoomLevel < 1.0) currentZoomLevel = 1.0;

let isDecodingServerFrame = false;
const roiCanvas = document.createElement('canvas');
const roiCtx = roiCanvas.getContext('2d');

/**
 * 🔊 Bip ve Titreşim Sinyali
 */
function playBeepSound() {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(90);
    }
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.09);
  } catch(e) {}
}

/**
 * 🎯 BARKOD GEÇERLİLİK KONTROLÜ
 */
function validateBarcodeChecksum(barcode) {
  if (!barcode) return false;
  const b = String(barcode).trim();
  if (b.length < 2) return false;
  return true;
}

/**
 * 🍞 Toast Bildirim Gösterici
 */
function showToast(msg, type = "info") {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.className = `toast-box toast-${type}`;
  toast.innerText = msg;
  toast.style.display = "block";
  setTimeout(() => {
    toast.style.display = "none";
  }, 3500);
}

/**
 * 🛡️ Parlama & Yuvarlak Yüzey Filtresi Aç / Kapa
 */
function toggleGlareMode() {
  isGlareModeActive = !isGlareModeActive;
  const btn = document.getElementById('btn-fs-glare');
  const txt = document.getElementById('txt-fs-glare');
  if (btn && txt) {
    if (isGlareModeActive) {
      btn.classList.add('active');
      txt.textContent = 'Parlama & Eğri: AÇIK';
    } else {
      btn.classList.remove('active');
      txt.textContent = 'Parlama & Eğri: KAPALI';
    }
  }
}

/**
 * 🔍 Kamera Zoom Kontrolü (Donanım Seviyesi + Fallback & Hafızada Tutma)
 */
async function setCameraZoom(zoomVal) {
  currentZoomLevel = parseFloat(zoomVal) || 1.0;
  try {
    localStorage.setItem('oymapos_camera_zoom', currentZoomLevel.toString());
  } catch(e) {}
  
  // UI Butonlarını Güncelle
  document.querySelectorAll('.fs-btn-zoom').forEach(b => b.classList.remove('active'));
  const activeBtnId = currentZoomLevel === 1.0 ? 'btn-zoom-1x' : (currentZoomLevel === 1.5 ? 'btn-zoom-15x' : (currentZoomLevel === 2.0 ? 'btn-zoom-2x' : 'btn-zoom-3x'));
  const activeBtn = document.getElementById(activeBtnId);
  if (activeBtn) activeBtn.classList.add('active');

  const videoElem = document.getElementById('fullscreen-video');

  // 1. Donanım Seviyesi Optik/Dijital Zoom
  if (activeVideoTrack && typeof activeVideoTrack.applyConstraints === 'function') {
    try {
      const caps = activeVideoTrack.getCapabilities ? activeVideoTrack.getCapabilities() : {};
      if (caps.zoom) {
        const minZ = caps.zoom.min || 1.0;
        const maxZ = caps.zoom.max || 5.0;
        const targetZ = Math.min(Math.max(currentZoomLevel, minZ), maxZ);
        await activeVideoTrack.applyConstraints({
          advanced: [{ zoom: targetZ }]
        });
        if (videoElem) videoElem.style.transform = "none";
        return;
      }
    } catch (e) {
      console.warn("Donanım zoom uygulanamadı:", e);
    }
  }

  // 2. Yazılımsal Dijital Zoom (Scale Fallback)
  if (videoElem) {
    videoElem.style.transform = currentZoomLevel > 1.0 ? `scale(${currentZoomLevel})` : "none";
    videoElem.style.transformOrigin = "center center";
  }
}

/**
 * 💡 Fener (Flashlight) Aç / Kapa
 */
async function toggleFlashlight() {
  if (!activeVideoTrack) return;
  try {
    isTorchOn = !isTorchOn;
    await activeVideoTrack.applyConstraints({
      advanced: [{ torch: isTorchOn }]
    });
    const btnTorch = document.getElementById('btn-fs-torch');
    if (btnTorch) {
      if (isTorchOn) {
        btnTorch.classList.add('active');
        btnTorch.style.background = "rgba(245, 158, 11, 0.4)";
        btnTorch.style.borderColor = "#f59e0b";
        btnTorch.style.color = "#fbbf24";
      } else {
        btnTorch.classList.remove('active');
        btnTorch.style.background = "rgba(30, 41, 59, 0.8)";
        btnTorch.style.borderColor = "rgba(255, 255, 255, 0.2)";
        btnTorch.style.color = "#e2e8f0";
      }
    }
  } catch (e) {
    console.warn("Fener kontrolü desteklenmiyor:", e);
  }
}

let barcodeCandidateBuffer = { text: '', count: 0, lastTime: 0 };

/**
 * 📷 Tam Ekran Canlı Kamerayı Aç (Hibrit ZXing + BarcodeDetector + OpenCV Backend - OYMAPOS 1-1)
 */
async function openFullscreenCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (location.protocol === 'http:') {
      const httpsPort = location.port ? (parseInt(location.port) + 1) : 8001;
      const ok = confirm("🔒 Canlı video kamera için Apple/Chrome güvenlik kuralı gereği HTTPS bağlantısı gereklidir.\n\nHTTPS canlı kamera sayfasına geçmek istiyor musunuz?");
      if (ok) {
        location.href = `https://${location.hostname}:${httpsPort}/mobile`;
      }
      return;
    }
  }

  const modal = document.getElementById('fullscreen-camera-overlay');
  const videoElem = document.getElementById('fullscreen-video');
  const btnTorch = document.getElementById('btn-fs-torch');

  if (modal) modal.style.display = 'flex';
  if (videoElem) videoElem.style.display = 'block';
  const fsReader = document.getElementById('fullscreen-reader');
  if (fsReader) fsReader.style.display = 'none';

  isScanningLive = true;
  isTorchOn = false;
  if (btnTorch) btnTorch.style.display = 'none';
  setCameraZoom(currentZoomLevel);

  // 1. ZXING & MEDIADEVICES (OYMAPOS STANDART)
  try {
    if (typeof ZXing !== 'undefined') {
      if (!zxingReader) {
        const hints = new Map();
        const formats = [
          ZXing.BarcodeFormat.EAN_13,
          ZXing.BarcodeFormat.EAN_8,
          ZXing.BarcodeFormat.CODE_128,
          ZXing.BarcodeFormat.CODE_39,
          ZXing.BarcodeFormat.UPC_A,
          ZXing.BarcodeFormat.UPC_E,
          ZXing.BarcodeFormat.ITF,
          ZXing.BarcodeFormat.QR_CODE
        ];
        hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formats);
        hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
        zxingReader = new ZXing.BrowserMultiFormatReader(hints, 30);
      }

      const videoInputDevices = await zxingReader.listVideoInputDevices().catch(() => []);
      let selectedDeviceId = undefined;
      if (videoInputDevices && videoInputDevices.length > 0) {
        const backCam = videoInputDevices.find(d => 
          d.label.toLowerCase().includes('back') || 
          d.label.toLowerCase().includes('arka') || 
          d.label.toLowerCase().includes('rear') ||
          d.label.toLowerCase().includes('environment')
        ) || videoInputDevices[videoInputDevices.length - 1];
        selectedDeviceId = backCam.deviceId;
      }

      // HD ve Sürekli Odak Kısıtlamaları
      const constraints = {
        video: selectedDeviceId ? {
          deviceId: { exact: selectedDeviceId },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          focusMode: { ideal: "continuous" }
        } : {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          focusMode: { ideal: "continuous" }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints).catch(() => {
        return navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      });

      mediaStreamObj = stream;
      if (videoElem) {
        videoElem.srcObject = stream;
        await videoElem.play().catch(() => {});
      }

      // Fener yeteneği var mı kontrol et
      const track = stream.getVideoTracks()[0];
      if (track) {
        activeVideoTrack = track;
        const capabilities = track.getCapabilities ? track.getCapabilities() : {};
        if (capabilities.torch && btnTorch) {
          btnTorch.style.display = 'flex';
        }
        // Kamera başladığında kullanıcının hafızadaki zoom seviyesini uygula
        setCameraZoom(currentZoomLevel);
      }

      // Donanım BarcodeDetector ve Sunucu Hibrit Çözücüyü Başlat
      startContinuousBarcodeEngine(videoElem);
      return;
    }
  } catch (err) {
    console.warn("ZXing başlatma hatası, fallback deneniyor:", err);
  }

  // 2. FALLBACK: Html5Qrcode Fullscreen
  try {
    if (!html5QrCode) {
      html5QrCode = new Html5Qrcode("fullscreen-reader", {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.ITF,
          Html5QrcodeSupportedFormats.QR_CODE
        ],
        verbose: false
      });
    }

    const fsReader = document.getElementById('fullscreen-reader');
    if (fsReader) fsReader.style.display = 'block';
    if (videoElem) videoElem.style.display = 'none';

    await html5QrCode.start(
      { facingMode: "environment" },
      { fps: 30, qrbox: { width: 260, height: 260 } },
      onLiveBarcodeDetected,
      () => {}
    );
    isScanningLive = true;

  } catch (err) {
    console.error("Kamera açılamadı:", err);
    closeFullscreenCamera();
    
    if (location.protocol === 'http:') {
      const httpsPort = location.port ? (parseInt(location.port) + 1) : 8001;
      const ok = confirm("🔒 Canlı video kamera için Apple/Chrome güvenlik kuralı gereği HTTPS bağlantısı gereklidir.\n\nHTTPS canlı kamera sayfasına geçmek istiyor musunuz?");
      if (ok) {
        location.href = `https://${location.hostname}:${httpsPort}/mobile`;
      }
    } else {
      showToast("⚠️ Kamera izni verilmedi. Lütfen tarayıcı ayarlarından kamera iznini onaylayın.", "error");
    }
  }
}

let cachedBarcodeDetector = null;
const rotCanvas = document.createElement('canvas');
const rotCtx = rotCanvas.getContext('2d', { willReadFrequently: true });

function lockPortraitOrientation() {
  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      screen.orientation.lock('portrait-primary').catch(() => {
        screen.orientation.lock('portrait').catch(() => {});
      });
    }
  } catch (e) {}
}

// İlk kullanıcı etkileşiminde dikey kilidi uygula
window.addEventListener('load', lockPortraitOrientation);
document.addEventListener('touchstart', lockPortraitOrientation, { once: true, passive: true });

/**
 * 📷 30 FPS Canlı Barkod Algılama Motoru (Dikey + 90° Yatay Otomatik Okuma: Donanım + ZXing Canvas + OpenCV)
 */
function startContinuousBarcodeEngine(videoElem) {
  if (frameDetectionInterval) clearInterval(frameDetectionInterval);
  if (!videoElem) return;
  lockPortraitOrientation();

  if ('BarcodeDetector' in window && !cachedBarcodeDetector) {
    try {
      cachedBarcodeDetector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code', 'itf'] });
    } catch (e) {
      cachedBarcodeDetector = null;
    }
  }

  let frameCounter = 0;

  frameDetectionInterval = setInterval(async () => {
    if (!isScanningLive || videoElem.readyState < 2) return;
    frameCounter++;

    const vw = videoElem.videoWidth || 720;
    const vh = videoElem.videoHeight || 1280;
    // En-boy oranını bozmadan ölçekle (dikey kamerada görüntüyü ezme!)
    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const cw = Math.max(160, Math.round(vw * scale));
    const ch = Math.max(160, Math.round(vh * scale));

    // 1. İstemci Donanım BarcodeDetector (0° normal + her 2 karede bir 90° döndürülmüş)
    if (cachedBarcodeDetector) {
      try {
        const barcodes = await cachedBarcodeDetector.detect(videoElem);
        if (barcodes && barcodes.length > 0 && barcodes[0].rawValue && isScanningLive) {
          const raw = barcodes[0].rawValue.trim();
          if (validateBarcodeChecksum(raw)) {
            onLiveBarcodeDetected(raw);
            return;
          }
        }
      } catch(e) {}
    }

    // 2. İstemci Tarafı ZXing Canvas Çözücü (0° Yatay + 90° Dikey Otomatik Okuma)
    if (typeof ZXing !== 'undefined' && zxingReader && isScanningLive) {
      try {
        roiCanvas.width = cw;
        roiCanvas.height = ch;
        roiCtx.drawImage(videoElem, 0, 0, vw, vh, 0, 0, cw, ch);

        // 2a. Normal açı (0°)
        try {
          const lumSource = new ZXing.HTMLCanvasElementLuminanceSource(roiCanvas);
          const binBitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(lumSource));
          const zxResult = zxingReader.decodeBitmap(binBitmap);
          if (zxResult && zxResult.getText() && isScanningLive) {
            const raw = zxResult.getText().trim();
            if (validateBarcodeChecksum(raw)) {
              onLiveBarcodeDetected(raw);
              return;
            }
          }
        } catch(e) {}

        // 2b. 90° Saat Yönünde Döndürülmüş (Telefon dikeyken yatay/yan duran etiketleri otomatik okur!)
        try {
          rotCanvas.width = ch;
          rotCanvas.height = cw;
          rotCtx.save();
          rotCtx.translate(ch, 0);
          rotCtx.rotate(Math.PI / 2);
          rotCtx.drawImage(roiCanvas, 0, 0);
          rotCtx.restore();

          if (cachedBarcodeDetector && frameCounter % 2 === 0) {
            const rotBarcodes = await cachedBarcodeDetector.detect(rotCanvas);
            if (rotBarcodes && rotBarcodes.length > 0 && rotBarcodes[0].rawValue && isScanningLive) {
              const raw = rotBarcodes[0].rawValue.trim();
              if (validateBarcodeChecksum(raw)) {
                onLiveBarcodeDetected(raw);
                return;
              }
            }
          }

          const rotLum = new ZXing.HTMLCanvasElementLuminanceSource(rotCanvas);
          const rotBin = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(rotLum));
          const rotRes = zxingReader.decodeBitmap(rotBin);
          if (rotRes && rotRes.getText() && isScanningLive) {
            const raw = rotRes.getText().trim();
            if (validateBarcodeChecksum(raw)) {
              onLiveBarcodeDetected(raw);
              return;
            }
          }
        } catch(e) {}
      } catch(e) {}
    }

    // 3. OpenCV + PyZBar Sunucu Hibrit Çözücü (En-boy oranı korunmuş kare — sunucu 0° ve 90° birlikte dener)
    if (!isDecodingServerFrame && isScanningLive) {
      isDecodingServerFrame = true;
      try {
        roiCanvas.width = cw;
        roiCanvas.height = ch;
        roiCtx.drawImage(videoElem, 0, 0, vw, vh, 0, 0, cw, ch);

        if (isGlareModeActive) {
          const imgData = roiCtx.getImageData(0, 0, cw, ch);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2];
            if (lum > 225) {
              d[i] = 190;
              d[i+1] = 190;
              d[i+2] = 190;
            }
          }
          roiCtx.putImageData(imgData, 0, 0);
        }

        const b64 = roiCanvas.toDataURL('image/jpeg', 0.82);
        const res = await fetch('/api/scanner/decode-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: b64, glare_mode: isGlareModeActive })
        });
        const data = await res.json();
        if (data.status === 'success' && data.barcode && isScanningLive) {
          const raw = data.barcode.trim();
          if (validateBarcodeChecksum(raw)) {
            onLiveBarcodeDetected(raw);
          }
        }
      } catch(e) {
      } finally {
        isDecodingServerFrame = false;
      }
    }
  }, 45);
}

/**
 * 🛑 Kamerayı Güvenli Şekilde Kapat
 */
function closeFullscreenCamera() {
  if (frameDetectionInterval) {
    clearInterval(frameDetectionInterval);
    frameDetectionInterval = null;
  }

  if (zxingReader) {
    try {
      zxingReader.reset();
    } catch(e) {}
  }

  if (mediaStreamObj) {
    mediaStreamObj.getTracks().forEach(track => track.stop());
    mediaStreamObj = null;
  }

  activeVideoTrack = null;
  isTorchOn = false;

  const videoElem = document.getElementById('fullscreen-video');
  if (videoElem) {
    videoElem.srcObject = null;
    videoElem.style.transform = "none";
  }

  if (html5QrCode && isScanningLive) {
    try {
      html5QrCode.stop();
    } catch(e) {}
  }

  isScanningLive = false;
  const overlay = document.getElementById('fullscreen-camera-overlay');
  if (overlay) overlay.style.display = 'none';
}

/**
 * 🔴 Barkod Algılandığında Tetiklenen Olay (Anında Hızlı Algılama)
 */
function onLiveBarcodeDetected(decodedText) {
  if (!decodedText || !isScanningLive) return;
  const raw = String(decodedText).trim();

  if (!validateBarcodeChecksum(raw)) {
    return;
  }

  // Anında tetikle ve kamerayı kapatıp ürünü ekrana getir
  playBeepSound();
  if (navigator.vibrate) navigator.vibrate([100]);

  closeFullscreenCamera();
  lookupBarcode(raw);
}

/**
 * 📸 Tek Çekimlik Kamera Çekimi Fallback'i
 */
function triggerNativeCaptureFallback() {
  let fileInput = document.getElementById('inp-native-camera-fallback');
  if (!fileInput) {
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.id = 'inp-native-camera-fallback';
    fileInput.accept = 'image/*';
    fileInput.capture = 'environment';
    fileInput.style.display = 'none';
    fileInput.onchange = handleGalleryImage;
    document.body.appendChild(fileInput);
  }
  fileInput.click();
}

/**
 * 🖼️ Galeriden veya Anlık Fotoğraftan Barkod Çözme
 */
async function handleGalleryImage(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  showToast("⏳ Fotoğraftaki barkod taranıyor...", "info");

  // 1. BarcodeDetector
  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'] });
      const bitmap = await createImageBitmap(file);
      const barcodes = await detector.detect(bitmap);
      if (barcodes && barcodes.length > 0) {
        const raw = barcodes[0].rawValue.trim();
        if (validateBarcodeChecksum(raw)) {
          playBeepSound();
          if (navigator.vibrate) navigator.vibrate([80]);
          event.target.value = '';
          lookupBarcode(raw);
          return;
        }
      }
    } catch (e) {}
  }

  // 2. ZXing Image Reader
  try {
    if (typeof ZXing !== 'undefined') {
      const imgReader = new ZXing.BrowserMultiFormatReader();
      const imgUrl = URL.createObjectURL(file);
      const imgElem = new Image();
      imgElem.src = imgUrl;
      await new Promise(r => { imgElem.onload = r; });
      try {
        const result = await imgReader.decodeFromImageElement(imgElem);
        URL.revokeObjectURL(imgUrl);
        if (result && result.getText()) {
          const raw = result.getText().trim();
          if (validateBarcodeChecksum(raw)) {
            playBeepSound();
            if (navigator.vibrate) navigator.vibrate([80]);
            lookupBarcode(raw);
            return;
          }
        }
      } catch (errZX) {
        URL.revokeObjectURL(imgUrl);
      }
    }
  } catch (err) {}

  // 3. Fallback: Sunucu tarafı CLAHE & OpenCV ile fotoğraftan tara
  try {
    const reader = new FileReader();
    reader.onload = async () => {
      const b64 = reader.result;
      const res = await fetch('/api/scanner/decode-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: b64, aggressive: true })
      });
      const data = await res.json();
      if (data.status === 'success' && data.barcode && validateBarcodeChecksum(data.barcode)) {
        playBeepSound();
        if (navigator.vibrate) navigator.vibrate([80]);
        lookupBarcode(data.barcode);
      } else {
        showToast("❌ Fotoğrafta net bir barkod algılanamadı. Lütfen barkodu daha net ve yakından çekin.", "error");
      }
    };
    reader.readAsDataURL(file);
  } catch (e) {
    showToast("❌ Fotoğraf okuma hatası.", "error");
  } finally {
    event.target.value = '';
  }
}

// Window Global Tanımlamaları
window.toggleGlareMode = toggleGlareMode;
window.setCameraZoom = setCameraZoom;
window.toggleFlashlight = toggleFlashlight;
window.openFullscreenCamera = openFullscreenCamera;
window.closeFullscreenCamera = closeFullscreenCamera;
window.startContinuousBarcodeEngine = startContinuousBarcodeEngine;
window.onLiveBarcodeDetected = onLiveBarcodeDetected;
window.triggerNativeCaptureFallback = triggerNativeCaptureFallback;
window.handleGalleryImage = handleGalleryImage;


/**
 * 📅 Tarih Formatlayıcı
 */
function formatDateTime(dtStr) {
  if (!dtStr) return 'Yok / Henüz Yok';
  try {
    const s = String(dtStr).trim();
    if (!s) return 'Yok / Henüz Yok';
    const d = new Date(s);
    if (!isNaN(d.getTime()) && s.length >= 10) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${day}.${month}.${year} ${hours}:${minutes}`;
    }
    return s.substring(0, 19);
  } catch(e) {
    return String(dtStr);
  }
}

let pendingDuplicateBarcode = null;

/**
 * ⚠️ Basım Listesinde Zaten Mevcut Olan Ürün İçin Uyarı Modalı Göster
 */
function showDuplicateWarningModal(barcode, queueItem) {
  pendingDuplicateBarcode = barcode;
  const modal = document.getElementById('duplicate-warning-modal');
  const titleEl = document.getElementById('dup-modal-title');
  const barcodeEl = document.getElementById('dup-modal-barcode');
  const priceEl = document.getElementById('dup-modal-price');

  if (titleEl) titleEl.textContent = queueItem?.title || 'Kayıtlı Ürün';
  if (barcodeEl) barcodeEl.textContent = `Barkod: ${barcode}`;
  if (priceEl) priceEl.textContent = `₺ ${Number(queueItem?.price || 0).toFixed(2)}`;

  if (modal) {
    modal.style.display = 'flex';
  } else {
    // Fallback if modal DOM element is not found
    const ok = confirm(
      `⚠️ DİKKAT: Bu ürün zaten basım listenizde bulunuyor!\n\n` +
      `Ürün: ${queueItem?.title || barcode}\n` +
      `Fiyat: ₺${Number(queueItem?.price || 0).toFixed(2)}\n\n` +
      `Bu ürün henüz yazdırılmadı. Yine de açmak ve düzenlemek istiyor musunuz?`
    );
    if (ok) {
      lookupBarcode(barcode, true);
    } else {
      prepareForNextScan();
    }
  }

  try {
    if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
  } catch(e) {}
}

function closeDuplicateModal() {
  const modal = document.getElementById('duplicate-warning-modal');
  if (modal) modal.style.display = 'none';
}

function confirmDuplicateOpen() {
  closeDuplicateModal();
  if (pendingDuplicateBarcode) {
    const code = pendingDuplicateBarcode;
    pendingDuplicateBarcode = null;
    lookupBarcode(code, true);
  }
}

function goToQueueFromDuplicate() {
  closeDuplicateModal();
  pendingDuplicateBarcode = null;
  switchMobileTab('queue');
}

function cancelDuplicateScan() {
  closeDuplicateModal();
  pendingDuplicateBarcode = null;
  prepareForNextScan();
}

window.showDuplicateWarningModal = showDuplicateWarningModal;
window.closeDuplicateModal = closeDuplicateModal;
window.confirmDuplicateOpen = confirmDuplicateOpen;
window.goToQueueFromDuplicate = goToQueueFromDuplicate;
window.cancelDuplicateScan = cancelDuplicateScan;

/**
 * 🔎 Barkod Sorgulama & Ekrana Getirme (OYMAPOS Standart)
 */
async function lookupBarcode(barcode, forceOpen = false) {
  barcode = (barcode || '').trim();
  if (!barcode) return;

  // 1. Eğer ürün basım listesinde zaten varsa ve kullanıcı henüz onaylamadıysa uyarı modalını göster!
  const existingQueueItem = mobileQueue.find(x => x.barcode === barcode);
  if (existingQueueItem && !forceOpen) {
    showDuplicateWarningModal(barcode, existingQueueItem);
    return;
  }

  // Scan sekmesini aktif yap
  switchMobileTab('scan');

  currentBarcode = barcode;
  const emptyState = document.getElementById('empty-state');
  const addedCard = document.getElementById('added-success-card');
  const productCard = document.getElementById('product-card');
  const txtBarcode = document.getElementById('txt-barcode');
  const badge = document.getElementById('badge-status');
  const inpTitle = document.getElementById('inp-title');
  const inpPrice = document.getElementById('inp-price');
  const txtPriceDate = document.getElementById('txt-price-updated-at');
  const txtPrintDate = document.getElementById('txt-last-printed-at');
  const queueAlert = document.getElementById('product-in-queue-alert');
  const btnAddQueue = document.getElementById('btn-add-queue');

  if (queueAlert) {
    queueAlert.style.display = existingQueueItem ? 'flex' : 'none';
  }
  if (btnAddQueue) {
    if (existingQueueItem) {
      btnAddQueue.innerHTML = '<span style="font-size: 18px;">🔄</span><span>LİSTEYİ GÜNCELLE</span>';
    } else {
      btnAddQueue.innerHTML = '<span style="font-size: 18px;">➕</span><span>LİSTEYE EKLE</span>';
    }
  }

  if (txtBarcode) txtBarcode.innerText = barcode;
  const manualInp = document.getElementById('inp-manual-barcode');
  if (manualInp) manualInp.value = barcode;

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(barcode)}`);
    const data = await res.json();

    if (data.status === 'success' && data.data && data.data.product) {
      const p = data.data.product;
      currentProduct = p;
      isNewProduct = false;

      if (inpTitle) inpTitle.value = p.title || "";
      
      const posPrice = (typeof p.price === 'number') ? p.price : Number(p.price || 0);
      if (inpPrice) inpPrice.value = posPrice.toFixed(2);

      // Tarih alanlarını göster
      const priceDateStr = p.price_updated_at || p.updated_at || p.created_at;
      const printDateStr = p.last_printed_at;

      if (txtPriceDate) txtPriceDate.textContent = formatDateTime(priceDateStr);
      if (txtPrintDate) txtPrintDate.textContent = printDateStr ? formatDateTime(printDateStr) : 'Henüz Basılmadı';

      if (badge) {
        badge.className = "product-status-pill found";
        badge.innerText = "✓ Kayıtlı Ürün";
      }

      // Değişenler durum butonunu ayarla
      setChangesButtonState(!!p.is_in_today_changes);

      if (existingQueueItem) {
        showToast(`⚠️ "${p.title}" basım listenizde de mevcut!`, "info");
      } else {
        showToast(`✓ "${p.title}" getirildi.`, "success");
      }
    } else {
      isNewProduct = true;
      currentProduct = { barcode: barcode, price: 0, title: '' };
      if (inpTitle) inpTitle.value = "";
      if (inpPrice) inpPrice.value = "";

      if (txtPriceDate) txtPriceDate.textContent = 'Yeni Kayıt';
      if (txtPrintDate) txtPrintDate.textContent = 'Yok';

      if (badge) {
        badge.className = "product-status-pill new";
        badge.innerText = "➕ Yeni Ürün";
      }
      setChangesButtonState(false);
      showToast("Ürün kayıtlı değil. Bilgilerini yazıp listeye ekleyin.", "info");
    }

    if (emptyState) emptyState.style.display = 'none';
    if (addedCard) addedCard.style.display = 'none';
    if (productCard) {
      productCard.style.display = 'flex';
    }

    // 🏪 Canlı Piyasa Fiyat & Görsel Taramasını Başlat (Rüyam Market + Migros + CarrefourSA)
    const searchTitle = (data.status === 'success' && data.data && data.data.product) ? (data.data.product.title || '') : (inpTitle?.value || '');
    fetchMarketRadarLivePrices(barcode, searchTitle);
  } catch (err) {
    showToast("Bağlantı hatası: " + err.message, "error");
  }
}

let currentMarketScanAbortCtrl = null;

/**
 * 🏪 Canlı Piyasa Fiyat & Görsel Sorgulama (Rüyam Market + Migros + CarrefourSA)
 */
async function fetchMarketRadarLivePrices(barcode, title = "") {
  const badgeEl = document.getElementById('market-status-badge');
  const titleEl = document.getElementById('market-product-title');
  const imgEl = document.getElementById('market-product-img');
  const phEl = document.getElementById('market-img-placeholder');
  const ruyamBox = document.getElementById('price-box-ruyam');
  const migrosBox = document.getElementById('price-box-migros');
  const carrefourLink = document.getElementById('link-box-carrefour');

  if (currentMarketScanAbortCtrl) {
    try { currentMarketScanAbortCtrl.abort(); } catch(e) {}
  }
  currentMarketScanAbortCtrl = new AbortController();

  if (badgeEl) {
    badgeEl.textContent = "⏳ Taranıyor...";
    badgeEl.style.background = "rgba(56, 189, 248, 0.15)";
    badgeEl.style.color = "#38bdf8";
  }
  if (titleEl) titleEl.textContent = "Piyasa fiyatları taranıyor...";
  if (ruyamBox) { ruyamBox.textContent = "..."; ruyamBox.style.color = "#94a3b8"; }
  if (migrosBox) { migrosBox.textContent = "..."; migrosBox.style.color = "#94a3b8"; }
  if (imgEl) {
    imgEl.style.display = "none";
    imgEl.src = "";
  }
  if (phEl) phEl.style.display = "block";

  const safeQ = encodeURIComponent(title || barcode || "");
  if (carrefourLink) {
    carrefourLink.href = `https://www.carrefoursa.com/search/?text=${safeQ}`;
  }

  try {
    const res = await fetch('/api/market-radar/scan-single', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode: barcode, title: title || "" }),
      signal: currentMarketScanAbortCtrl.signal
    });
    const json = await res.json();
    const data = json.data || {};
    const details = data.market_details || {};

    let hasAnyPrice = false;

    const ruyamLink = document.getElementById('link-box-ruyam');
    const migrosLink = document.getElementById('link-box-migros');

    // 1. Rüyam Market Fiyatı & Linki
    if (details.ruyam && details.ruyam.price && details.ruyam.price > 0) {
      hasAnyPrice = true;
      if (ruyamBox) {
        ruyamBox.textContent = `₺ ${Number(details.ruyam.price).toFixed(2)}`;
        ruyamBox.style.color = "#10b981";
      }
      if (ruyamLink && details.ruyam.url) {
        ruyamLink.href = details.ruyam.url;
      }
    } else {
      if (ruyamBox) {
        ruyamBox.textContent = "Yok";
        ruyamBox.style.color = "#64748b";
      }
      if (ruyamLink) {
        ruyamLink.href = `https://www.ruyammarket.com/arama?q=${encodeURIComponent(barcode || title)}`;
      }
    }

    // 2. Migros Fiyatı & Linki
    if (details.migros && details.migros.price && details.migros.price > 0) {
      hasAnyPrice = true;
      if (migrosBox) {
        migrosBox.textContent = `₺ ${Number(details.migros.price).toFixed(2)}`;
        migrosBox.style.color = "#10b981";
      }
      if (migrosLink && details.migros.url) {
        migrosLink.href = details.migros.url;
      }
    } else {
      if (migrosBox) {
        migrosBox.textContent = "Yok";
        migrosBox.style.color = "#64748b";
      }
      if (migrosLink) {
        migrosLink.href = `https://www.migros.com.tr/arama?q=${encodeURIComponent(title || barcode)}`;
      }
    }

    // 3. Ürün Başlığı & Görsel
    const foundTitle = (details.ruyam && details.ruyam.title) || (details.migros && details.migros.title) || data.found_title || (data.sources && data.sources[0]?.title) || title || "Piyasa Ürünü";
    if (titleEl) titleEl.textContent = foundTitle;

    // CarrefourSA Arama Linkini Bulunan Net Ürün Adına Göre Güncelle
    if (carrefourLink) {
      const bestSearchQ = foundTitle && foundTitle !== "Piyasa Ürünü" ? foundTitle : (title || barcode);
      carrefourLink.href = details.carrefour?.url || `https://www.carrefoursa.com/search/?text=${encodeURIComponent(bestSearchQ)}`;
    }

    // Yeni taranan bir ürünse ve başlık kutusu boşsa otomatik doldur
    const inpTitle = document.getElementById('inp-title');
    if (inpTitle && (!inpTitle.value || inpTitle.value.trim() === '') && foundTitle && foundTitle !== "Piyasa Ürünü") {
      inpTitle.value = foundTitle;
      if (currentProduct) currentProduct.title = foundTitle;
    }

    // Görseli Göster
    if (data.image_url) {
      if (imgEl) {
        imgEl.src = data.image_url;
        imgEl.style.display = "block";
      }
      if (phEl) phEl.style.display = "none";
    } else {
      if (imgEl) imgEl.style.display = "none";
      if (phEl) phEl.style.display = "block";
    }

    // 4. Durum Rozeti
    if (badgeEl) {
      if (hasAnyPrice) {
        badgeEl.textContent = "✓ Canlı Fiyat";
        badgeEl.style.background = "rgba(16, 185, 129, 0.2)";
        badgeEl.style.color = "#34d399";
      } else {
        badgeEl.textContent = "Bulunamadı";
        badgeEl.style.background = "rgba(148, 163, 184, 0.15)";
        badgeEl.style.color = "#94a3b8";
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (badgeEl) {
      badgeEl.textContent = "Hata";
      badgeEl.style.background = "rgba(239, 68, 68, 0.15)";
      badgeEl.style.color = "#f87171";
    }
    if (titleEl) titleEl.textContent = "Piyasa fiyatı sorgulanamadı";
    if (ruyamBox) ruyamBox.textContent = "-";
    if (migrosBox) migrosBox.textContent = "-";
  }
}

window.fetchMarketRadarLivePrices = fetchMarketRadarLivePrices;

/**
 * 📌 Değişenlere Ekle / Kaldır Butonunun Durumunu Ayarla
 */
function setChangesButtonState(isInChanges) {
  const btn = document.getElementById('btn-toggle-changes');
  const icon = document.getElementById('btn-toggle-changes-icon');
  const text = document.getElementById('btn-toggle-changes-text');
  if (!btn) return;

  btn.dataset.inChanges = isInChanges ? 'true' : 'false';

  if (isInChanges) {
    btn.style.background = 'linear-gradient(135deg, #059669 0%, #047857 100%)';
    btn.style.borderColor = '#10b981';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 4px 12px rgba(16, 185, 129, 0.35)';
    if (icon) icon.textContent = '✓';
    if (text) text.textContent = 'Değişenlere Eklendi (Kaldırmak için dokunun)';
  } else {
    btn.style.background = '#1e293b';
    btn.style.borderColor = 'rgba(56, 189, 248, 0.35)';
    btn.style.color = '#38bdf8';
    btn.style.boxShadow = 'none';
    if (icon) icon.textContent = '📌';
    if (text) text.textContent = 'Değişenlere Ekle';
  }
}

/**
 * 🔄 Ürünü Değişenler Listesine Ekle / Kaldır (Toggle)
 */
async function toggleCurrentProductPriceChange() {
  if (!currentBarcode) {
    showToast("Önce bir barkod okutun veya seçin.", "error");
    return;
  }

  const title = (document.getElementById('inp-title')?.value || '').trim() || (currentProduct?.title || `Ürün (${currentBarcode})`);
  const price = parseFloat(document.getElementById('inp-price')?.value) || (currentProduct?.price || 0.0);

  const btn = document.getElementById('btn-toggle-changes');
  if (btn) btn.style.opacity = '0.6';

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(currentBarcode)}/toggle-price-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        price: price,
        device_name: "Mobil Reyon Terminali"
      })
    });
    const data = await res.json();

    if (btn) btn.style.opacity = '1';

    if (data.status === 'success') {
      const isNowIn = !!data.data?.is_in_changes;
      setChangesButtonState(isNowIn);
      showToast(data.message, isNowIn ? "success" : "info");
      if (navigator.vibrate) navigator.vibrate(isNowIn ? [60, 40, 60] : [40]);

      // Eğer Değişenler sekmesiyse arka planda orayı da güncelle
      const secChanges = document.getElementById('section-changes');
      if (secChanges && secChanges.style.display !== 'none') {
        const selDate = document.getElementById('sel-report-date');
        const selSource = document.getElementById('sel-report-source');
        loadMobilePriceChanges(selDate?.value, selSource?.value);
      }
    } else {
      showToast("İşlem başarısız: " + (data.message || 'Hata'), "error");
    }
  } catch (err) {
    if (btn) btn.style.opacity = '1';
    showToast("Bağlantı hatası: " + err.message, "error");
  }
}

window.toggleCurrentProductPriceChange = toggleCurrentProductPriceChange;
window.setChangesButtonState = setChangesButtonState;

function getSelectedMobilePrinter() {
  const sel = document.getElementById('mobilePrinterSelect');
  if (sel && sel.value) return sel.value;
  return localStorage.getItem('selected_printer') || null;
}

async function loadMobilePrinters() {
  try {
    const res = await fetch('/api/printers');
    const json = await res.json();
    const data = json.data || {};
    const printers = data.printers || [];
    const printerDetails = data.printer_details || [];
    const activeFromBackend = data.active_printer || (printers[0] || 'Termal Etiket Yazici');
    
    let chosen = localStorage.getItem('selected_printer') || activeFromBackend;
    const sel = document.getElementById('mobilePrinterSelect');
    const dot = document.getElementById('mobile-printer-dot');

    if (sel && printers.length > 0) {
      sel.innerHTML = '';
      printers.forEach(p => {
        const d = printerDetails.find(item => item.name === p);
        const isConn = d ? d.connected : false;
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = `${isConn ? '🟢' : '🔴'} ${p}`;
        opt.style.background = '#0f172a';
        opt.style.color = '#f8fafc';
        if (p === chosen) opt.selected = true;
        sel.appendChild(opt);
      });
      if (!printers.includes(chosen)) {
        chosen = printers[0];
        sel.value = chosen;
      }
    }

    const stRes = await fetch(`/api/printer/status?printer=${encodeURIComponent(chosen)}`);
    const stJson = await stRes.json();
    const stData = stJson.data || {};
    const isConnected = !!stData.connected;

    if (dot) {
      dot.style.background = isConnected ? '#10b981' : '#ef4444';
      dot.style.boxShadow = isConnected ? '0 0 6px #10b981' : '0 0 6px #ef4444';
    }
  } catch(e) {
    const dot = document.getElementById('mobile-printer-dot');
    if (dot) dot.style.background = '#ef4444';
  }
}

function handleMobilePrinterChange(newPrinter) {
  if (!newPrinter) return;
  localStorage.setItem('selected_printer', newPrinter);
  loadMobilePrinters();
  showToast(`Yazıcı seçildi: "${newPrinter}"`, 'info');
}

/**
 * 💾 Ürün Adı veya Fiyatı Değiştiğinde Otomatik Sunucuya Kaydet
 */
async function autoSaveCurrentProduct() {
  if (!currentBarcode) return;
  const title = (document.getElementById('inp-title')?.value || '').trim();
  const price = parseFloat(document.getElementById('inp-price')?.value) || 0;

  if (!title) return;

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(currentBarcode)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        price: price,
        brand: currentProduct?.brand || "",
        unit: currentProduct?.unit || "ADET",
        device_name: "Mobil Reyon Terminali"
      })
    });
    const data = await res.json();
    if (data.status === 'success') {
      isNewProduct = false;
      if (currentProduct) {
        currentProduct.title = title;
        currentProduct.price = price;
      }
      const badge = document.getElementById('badge-status');
      if (badge) {
        badge.className = "product-status-pill found";
        badge.innerText = "✓ Kayıtlı Ürün";
      }
    }
  } catch(e) {
    console.warn("Otomatik kaydetme hatası:", e);
  }
}

window.autoSaveCurrentProduct = autoSaveCurrentProduct;

/**
 * ➕ Basım Listesine Ekle (OYMAPOS 1-1 Kuyruk)
 */
async function addItemToQueue() {
  const title = (document.getElementById('inp-title')?.value || '').trim();
  const price = parseFloat(document.getElementById('inp-price')?.value) || 0;
  const targetBarcode = currentBarcode || (currentProduct?.barcode || "8690000000000");

  if (!title) {
    showToast("Lütfen Ürün Adı girin!", "error");
    return;
  }

  // Veritabanına kesin kaydet
  try {
    const res = await fetch(`/api/products/${encodeURIComponent(targetBarcode)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        price: price,
        brand: currentProduct?.brand || "",
        unit: currentProduct?.unit || "ADET",
        device_name: "Mobil Reyon Terminali"
      })
    });
    const data = await res.json();
    if (data.status === 'success') {
      isNewProduct = false;
      if (currentProduct) {
        currentProduct.title = title;
        currentProduct.price = price;
      }
    }
  } catch(e) {
    console.error("Ürün kaydetme hatası:", e);
  }

  const existingIdx = mobileQueue.findIndex(x => x.barcode === currentBarcode);
  if (existingIdx !== -1) {
    mobileQueue[existingIdx].title = title;
    mobileQueue[existingIdx].price = price;
    // Güncellenen ürünü en üste taşı
    const item = mobileQueue.splice(existingIdx, 1)[0];
    mobileQueue.unshift(item);
    showToast(`✓ "${title}" güncellendi.`, "success");
  } else {
    mobileQueue.unshift({
      barcode: currentBarcode || "8690000000000",
      title: title,
      price: price,
      copies: 1
    });
    showToast(`➕ "${title}" basım listesine eklendi!`, "success");
  }

  saveQueueToStorage();
  if (navigator.vibrate) navigator.vibrate([60, 40, 60]);

  // Kart durumunu güncelle
  const prodCard = document.getElementById('product-card');
  if (prodCard) prodCard.style.display = 'none';
  if (document.getElementById('empty-state')) document.getElementById('empty-state').style.display = 'none';

  const successCard = document.getElementById('added-success-card');
  const successTitle = document.getElementById('added-success-title');
  const successDesc = document.getElementById('added-success-desc');
  const badgeCountText = document.getElementById('added-badge-count-text');

  if (successTitle) successTitle.innerText = `"${title}" başarıyla listeye eklendi!`;
  if (successDesc) successDesc.innerHTML = `<strong>Barkod:</strong> ${currentBarcode || '-'} &nbsp;|&nbsp; <strong>Fiyat:</strong> ₺ ${price.toFixed(2)}`;
  if (badgeCountText) badgeCountText.innerText = `Listeyi Gör (${mobileQueue.length})`;
  if (successCard) successCard.style.display = 'flex';

  const manualInp = document.getElementById('inp-manual-barcode');
  if (manualInp) manualInp.value = '';
  currentBarcode = '';
}

/**
 * 📷 Sıradaki Okutmaya Hazırlan
 */
function prepareForNextScan() {
  closeDuplicateModal();
  pendingDuplicateBarcode = null;
  if (document.getElementById('empty-state')) document.getElementById('empty-state').style.display = 'none';
  if (document.getElementById('product-card')) document.getElementById('product-card').style.display = 'none';
  if (document.getElementById('added-success-card')) document.getElementById('added-success-card').style.display = 'none';
  const manualInp = document.getElementById('inp-manual-barcode');
  if (manualInp) manualInp.value = '';
  currentBarcode = '';
  openFullscreenCamera();
}

window.prepareForNextScan = prepareForNextScan;

function switchMobileTab(tabName) {
  const secScan = document.getElementById('section-scan');
  const secQueue = document.getElementById('section-queue');
  const secChanges = document.getElementById('section-changes');
  const btnScan = document.getElementById('tab-btn-scan');
  const btnQueue = document.getElementById('tab-btn-queue');
  const btnChanges = document.getElementById('tab-btn-changes');

  if (tabName === 'scan') {
    if (secScan) secScan.style.display = 'flex';
    if (secQueue) secQueue.style.display = 'none';
    if (secChanges) secChanges.style.display = 'none';
    if (btnScan) btnScan.classList.add('active');
    if (btnQueue) btnQueue.classList.remove('active');
    if (btnChanges) btnChanges.classList.remove('active');
  } else if (tabName === 'queue') {
    if (secScan) secScan.style.display = 'none';
    if (secQueue) secQueue.style.display = 'flex';
    if (secChanges) secChanges.style.display = 'none';
    if (btnScan) btnScan.classList.remove('active');
    if (btnQueue) btnQueue.classList.add('active');
    if (btnChanges) btnChanges.classList.remove('active');
    renderQueueList();
  } else if (tabName === 'changes') {
    if (secScan) secScan.style.display = 'none';
    if (secQueue) secQueue.style.display = 'none';
    if (secChanges) secChanges.style.display = 'flex';
    if (btnScan) btnScan.classList.remove('active');
    if (btnQueue) btnQueue.classList.remove('active');
    if (btnChanges) btnChanges.classList.add('active');
    loadReportDates();
  }
}

function loadQueueFromStorage() {
  try {
    const saved = localStorage.getItem('mobile_label_queue');
    if (saved) mobileQueue = JSON.parse(saved);
  } catch(e) {
    mobileQueue = [];
  }
}

function saveQueueToStorage() {
  try {
    localStorage.setItem('mobile_label_queue', JSON.stringify(mobileQueue));
  } catch(e) {}
  updateQueueUI();
}

function updateQueueUI() {
  const count = mobileQueue.length;
  const badge = document.getElementById('badge-queue-count');
  const btnText = document.getElementById('btn-batch-print-text');
  const countLabel = document.getElementById('queue-total-count');
  if (badge) badge.innerText = count;
  if (btnText) btnText.innerText = `Toplu Yazdır (${count} Etiket)`;
  if (countLabel) countLabel.innerText = `${count} ürün`;
}

function renderQueueList() {
  const container = document.getElementById('queue-items-list');
  const emptyState = document.getElementById('queue-empty-state');
  if (!container) return;

  if (mobileQueue.length === 0) {
    if (emptyState) emptyState.style.display = 'flex';
    container.innerHTML = '';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';
  let html = '';
  mobileQueue.forEach((item, idx) => {
    const pVal = Number(item.price || 0).toFixed(2);
    html += `
      <div class="queue-card" onclick="openProductEditFromQueue(${idx})" style="cursor:pointer;" title="Detayları açmak ve düzenlemek için dokunun">
        <div class="queue-card-top">
          <span class="queue-card-title">${item.title}</span>
          <div style="display:flex; align-items:center; gap:6px;">
            <button class="btn-print-item" onclick="event.stopPropagation(); printSingleQueueItem(${idx})" title="Bu ürünü yazdır ve listeden kaldır">🖨️ Yazdır</button>
            <button class="btn-remove-item" onclick="event.stopPropagation(); removeItemFromQueue(${idx})" title="Listeden kaldır">🗑️ Sil</button>
          </div>
        </div>
        <div class="queue-card-bottom">
          <span class="queue-barcode">${item.barcode}</span>
          <div style="display:flex; align-items:center; gap:6px;" onclick="event.stopPropagation()">
            <span style="font-size:12px; color:#38bdf8; font-weight:800;">₺</span>
            <input type="number" step="0.01" inputmode="decimal" class="queue-price-inp" value="${pVal}" 
                   onclick="this.select()" 
                   onchange="updateQueuePrice(${idx}, this.value)">
          </div>
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
}

/**
 * 🖨️ Basım Listesinden Tekil (Bireysel) Ürün Yazdırma
 * Yazdırma başarılı olduğunda ürünü basım listesinden kaldırır.
 */
async function printSingleQueueItem(idx) {
  if (!mobileQueue || !mobileQueue[idx]) return;
  const item = mobileQueue[idx];
  const chosenPrinter = getSelectedMobilePrinter();

  showToast(`"${item.title}" yazıcıya gönderiliyor...`, "info");

  try {
    const payload = {
      products: [{
        barcode: item.barcode,
        title: item.title,
        price: item.price
      }],
      copies: 1
    };
    if (chosenPrinter) payload.printer = chosenPrinter;

    const res = await fetch('/api/print/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.status === 'success') {
      showToast(`✓ "${item.title}" başarıyla yazdırıldı ve listeden çıkarıldı.`, "success");
      // Listeden çıkar
      mobileQueue.splice(idx, 1);
      saveQueueToStorage();
      renderQueueList();
    } else {
      showToast("Yazdırma hatası: " + (data.message || 'Bilinmeyen hata'), "error");
    }
  } catch(e) {
    showToast("Yazdırma bağlantı hatası: " + e.message, "error");
  }
}

async function updateQueuePrice(idx, val) {
  if (mobileQueue[idx]) {
    const newP = parseFloat(val) || 0;
    mobileQueue[idx].price = newP;
    saveQueueToStorage();
    
    // Veritabanını da güncelle
    try {
      await fetch(`/api/products/${encodeURIComponent(mobileQueue[idx].barcode)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: mobileQueue[idx].title,
          price: newP,
          device_name: "Mobil Reyon Terminali"
        })
      });
    } catch(e) {}
  }
}

function removeItemFromQueue(idx) {
  mobileQueue.splice(idx, 1);
  saveQueueToStorage();
  renderQueueList();
}

function clearQueueWithConfirm() {
  if (mobileQueue.length === 0) return;
  if (confirm("Basım listesini temizlemek istediğinize emin misiniz?")) {
    mobileQueue = [];
    saveQueueToStorage();
    renderQueueList();
  }
}

let lastBatchPrintedCount = 0;
let isSubmittingBatch = false;

/**
 * 🖨️ Toplu Kuyruk Yazdırma (Çift Tıklama Kilidi & Canlı İlerleme Çubuğu)
 */
async function submitQueueBatchPrint() {
  if (isSubmittingBatch) {
    return; // Zaten bir yazdırma işlemi devam ediyor, 2. veya 3. tıklamayı engelle
  }

  if (mobileQueue.length === 0) {
    showToast("Basım listesi boş!", "error");
    return;
  }

  isSubmittingBatch = true;
  const btnBatch = document.querySelector('.btn-batch-print-mobile');
  if (btnBatch) {
    btnBatch.disabled = true;
    btnBatch.style.opacity = '0.6';
    btnBatch.style.pointerEvents = 'none';
  }

  const itemsToPrint = [...mobileQueue];
  const totalCount = itemsToPrint.length;
  lastBatchPrintedCount = totalCount;

  // Çift tıklamayı ve mükerrer yazdırmayı önlemek için kuyruğu derhal yerelde sıfırla
  mobileQueue = [];
  saveQueueToStorage();
  renderQueueList();

  // İlerleme Modalını Aç
  const progModal = document.getElementById('batch-progress-modal');
  const progFill = document.getElementById('batch-progress-bar-fill');
  const progCount = document.getElementById('batch-progress-count');
  const progStatus = document.getElementById('batch-progress-status-text');
  const progTitle = document.getElementById('batch-progress-title');
  const progDesc = document.getElementById('batch-progress-desc');
  const progIcon = document.getElementById('batch-progress-icon');
  const progActions = document.getElementById('batch-progress-actions');
  const progInfoBox = document.getElementById('batch-changes-info-box');
  const progInfoText = document.getElementById('batch-changes-info-text');
  const btnErrClose = document.getElementById('btn-batch-error-close');

  if (progModal) {
    progModal.style.display = 'flex';
    if (progFill) progFill.style.width = '10%';
    if (progCount) progCount.textContent = `0 / ${totalCount}`;
    if (progStatus) progStatus.textContent = 'Hazırlanıyor...';
    if (progTitle) progTitle.textContent = 'Etiketler Yazdırılıyor...';
    if (progDesc) progDesc.textContent = `${totalCount} adet etiket yazıcıya gönderiliyor.`;
    if (progIcon) progIcon.textContent = '🖨️';
    if (progActions) progActions.style.display = 'none';
    if (progInfoBox) progInfoBox.style.display = 'none';
    if (btnErrClose) btnErrClose.style.display = 'none';
  }

  try {
    const chosenPrinter = getSelectedMobilePrinter();
    const payload = {
      products: itemsToPrint.map(item => ({
        barcode: item.barcode,
        title: item.title,
        price: item.price
      })),
      copies: 1
    };
    if (chosenPrinter) payload.printer = chosenPrinter;

    // Canlı İlerleme Animasyonu Simülasyonu
    let currentStep = 0;
    const progressTimer = setInterval(() => {
      if (currentStep < totalCount - 1) {
        currentStep++;
        const pct = Math.min(92, Math.floor((currentStep / totalCount) * 100));
        if (progFill) progFill.style.width = `${pct}%`;
        if (progCount) progCount.textContent = `${currentStep} / ${totalCount}`;
        if (progStatus) progStatus.textContent = `İletiliyor (${pct}%)...`;
      }
    }, Math.max(30, Math.floor(1000 / totalCount)));

    const res = await fetch('/api/print/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    clearInterval(progressTimer);

    if (data.status === 'success') {
      const printedCount = totalCount;
      if (progFill) progFill.style.width = '100%';
      if (progCount) progCount.textContent = `${printedCount} / ${totalCount}`;
      if (progStatus) progStatus.textContent = 'Baskı Tamamlandı! ✅';
      if (progTitle) progTitle.textContent = `${printedCount} Adet Etiket Yazdırıldı! ✅`;
      if (progDesc) progDesc.innerHTML = `<strong>${printedCount} adet</strong> ürün etiketi başarıyla yazıcıya aktarıldı.`;
      if (progIcon) progIcon.textContent = '🎉';

      // Bugün fiyatı değişen ürün sayısını arka planda çekip bilgi kutusuna yaz
      let todayChangesCount = 0;
      try {
        const todayStr = new Date().toISOString().split('T')[0];
        const repRes = await fetch(`/api/reports/price-changes?date=${todayStr}&source_filter=all`);
        const repData = await repRes.json();
        todayChangesCount = repData.data?.total_count || 0;
      } catch(e) {
        console.warn('Değişen ürün sayısı alınamadı:', e);
      }

      if (progInfoBox && progInfoText) {
        progInfoText.innerHTML = `ℹ️ Bugün fiyatı değişen <strong>${todayChangesCount} adet</strong> ürününüz bulunmaktadır.`;
        progInfoBox.style.display = 'block';
      }

      // 2 Butonlu yönlendirme panelini göster
      if (progActions) progActions.style.display = 'flex';
      if (btnErrClose) btnErrClose.style.display = 'none';

      mobileQueue = [];
      saveQueueToStorage();
      renderQueueList();

      playBeepSound();
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    } else {
      if (progTitle) progTitle.textContent = 'Yazdırma Hatası!';
      if (progDesc) progDesc.textContent = data.message || 'Yazıcıya ulaşılamadı.';
      if (progIcon) progIcon.textContent = '⚠️';
      if (progInfoBox) progInfoBox.style.display = 'none';
      if (progActions) progActions.style.display = 'none';
      if (btnErrClose) btnErrClose.style.display = 'block';
    }
  } catch(e) {
    if (progTitle) progTitle.textContent = 'Bağlantı Hatası!';
    if (progDesc) progDesc.textContent = e.message;
    if (progInfoBox) progInfoBox.style.display = 'none';
    if (progActions) progActions.style.display = 'none';
    if (btnErrClose) btnErrClose.style.display = 'block';
  }
}

/**
 * 🏁 İlerleme Modalından İstenen Ekrana Geçiş (Değişenler veya Fiyat Gör)
 */
function handleBatchNavigation(targetTab) {
  isSubmittingBatch = false;
  const btnBatch = document.querySelector('.btn-batch-print-mobile');
  if (btnBatch) {
    btnBatch.disabled = false;
    btnBatch.style.opacity = '1';
    btnBatch.style.pointerEvents = 'auto';
  }

  const progModal = document.getElementById('batch-progress-modal');
  if (progModal) progModal.style.display = 'none';

  if (targetTab === 'changes') {
    switchMobileTab('changes');
  } else {
    switchMobileTab('scan');
  }
}

function closeBatchProgressModal() {
  handleBatchNavigation('scan');
}

window.handleBatchNavigation = handleBatchNavigation;
window.closeBatchProgressModal = closeBatchProgressModal;

/**
 * =========================================================================
 * 📊 FİYATI DEĞİŞEN ÜRÜNLER RAPORU (MOBİL)
 * =========================================================================
 */
let availableReportDates = [];
let currentReportDate = "";
let currentReportSource = "all"; // Varsayılan: Tümü

function handleMobileReportDateChange(targetDate) {
  currentReportDate = targetDate;
  const selSource = document.getElementById('sel-report-source');
  if (selSource) currentReportSource = selSource.value;
  loadMobilePriceChanges(currentReportDate, currentReportSource);
}

function handleMobileReportSourceChange(source) {
  currentReportSource = source || "all";
  const selDate = document.getElementById('sel-report-date');
  const targetDate = selDate?.value || currentReportDate;
  loadMobilePriceChanges(targetDate, currentReportSource);
}

async function loadReportDates() {
  const selDate = document.getElementById('sel-report-date');
  const selSource = document.getElementById('sel-report-source');
  if (selSource) {
    currentReportSource = selSource.value || currentReportSource;
  }
  if (!selDate) return;
  
  try {
    const res = await fetch(`/api/reports/price-changes/dates?source_filter=${encodeURIComponent(currentReportSource)}`);
    const resData = await res.json();
    const dates = resData.data?.dates || [];
    availableReportDates = dates;

    const todayStr = new Date().toISOString().split('T')[0];
    if (!dates.includes(todayStr)) {
      dates.unshift(todayStr);
    }

    selDate.innerHTML = '';
    dates.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d === todayStr ? `Bugün (${d})` : d;
      selDate.appendChild(opt);
    });

    currentReportDate = selDate.value || todayStr;
    await loadMobilePriceChanges(currentReportDate, currentReportSource);
  } catch(e) {
    console.error("Rapor tarihleri yüklenemedi:", e);
    const todayStr = new Date().toISOString().split('T')[0];
    selDate.innerHTML = `<option value="${todayStr}">Bugün (${todayStr})</option>`;
    currentReportDate = todayStr;
    await loadMobilePriceChanges(currentReportDate, currentReportSource);
  }
}

async function loadMobilePriceChanges(targetDate, targetSource) {
  const selSource = document.getElementById('sel-report-source');
  currentReportSource = targetSource || (selSource?.value || currentReportSource);
  currentReportDate = targetDate || currentReportDate;

  const container = document.getElementById('report-items-container');
  const summaryText = document.getElementById('report-summary-text');
  const emptyState = document.getElementById('report-empty-state');
  if (!container) return;

  if (summaryText) summaryText.textContent = `${currentReportDate} için ürünler yükleniyor...`;
  container.innerHTML = '<div style="text-align:center; padding:20px; color:#64748b;">Yükleniyor...</div>';
  if (emptyState) emptyState.style.display = 'none';

  try {
    const res = await fetch(`/api/reports/price-changes?date=${encodeURIComponent(currentReportDate)}&source_filter=${encodeURIComponent(currentReportSource)}`);
    const data = await res.json();

    if (data.status === 'success') {
      const items = data.data?.items || [];
      const count = items.length;
      
      const filterLabels = {
        'all': '🌐 Tümü (Mobil + Masaüstü)',
        'mobile': '📱 Sadece Mobil QR Değişimleri',
        'desktop': '💻 Sadece Masaüstü Tekil Değişimleri'
      };
      const activeLabel = filterLabels[currentReportSource] || 'Fiyat Değişimleri';

      if (summaryText) {
        summaryText.innerHTML = `📅 <b>${currentReportDate}</b> &nbsp;|&nbsp; <span>${activeLabel}</span>: <b>${count}</b> Adet`;
      }

      if (count === 0) {
        container.innerHTML = '';
        if (emptyState) {
          emptyState.style.display = 'flex';
          const emptyDesc = emptyState.querySelector('.empty-desc');
          if (emptyDesc) {
            emptyDesc.textContent = currentReportSource === 'mobile'
              ? 'Seçilen tarihte mobilden QR okutularak fiyatı değiştirilen ürün bulunmuyor.'
              : (currentReportSource === 'desktop'
                ? 'Seçilen tarihte masaüstünde tekil olarak fiyatı değiştirilen ürün bulunmuyor.'
                : 'Seçilen tarihte herhangi bir fiyat değişimi kaydı bulunmuyor.');
          }
        }
        return;
      }

      if (emptyState) emptyState.style.display = 'none';
      window.currentReportItemsMap = items;
      let html = '';
      items.forEach((item, idx) => {
        const diffAmt = Number(item.diff_amount) || 0;
        const diffStr = diffAmt > 0 ? `+${diffAmt.toFixed(2)} TL` : `${diffAmt.toFixed(2)} TL`;
        const diffBadgeClass = diffAmt > 0 ? 'diff-up' : (diffAmt < 0 ? 'diff-down' : '');
        const oldP = Number(item.old_price) || 0;
        const newP = Number(item.new_price) || 0;

        const isMob = (item.source_type === 'mobile');
        const sourceBadge = isMob 
          ? '<span style="font-size:10px; background:rgba(2,132,199,0.18); color:#38bdf8; padding:2px 6px; border-radius:4px; font-weight:700; border:1px solid rgba(2,132,199,0.3);">📱 Mobil QR</span>'
          : '<span style="font-size:10px; background:rgba(99,102,241,0.18); color:#a5b4fc; padding:2px 6px; border-radius:4px; font-weight:700; border:1px solid rgba(99,102,241,0.3);">💻 Masaüstü</span>';

        const changeTimeStr = item.created_at || (item.time ? `${currentReportDate} ${item.time}` : '');

        html += `
          <div class="report-item-card">
            <div class="report-item-header">
              <div class="report-item-title">${idx + 1}. ${item.title}</div>
              <div style="display:flex; align-items:center; gap:6px;">
                ${sourceBadge}
                <span class="report-item-barcode">${item.barcode}</span>
              </div>
            </div>
            <div class="report-item-prices">
              <div class="price-col">
                <span class="price-label">Eski Fiyat</span>
                <span class="price-val-old">${oldP > 0 ? oldP.toFixed(2) + ' TL' : '0.00 TL <small style="font-size:10px; color:#38bdf8; font-weight:800;">(Yeni)</small>'}</span>
              </div>
              <div class="price-col" style="text-align:center;">
                <span class="price-label">Fark</span>
                <span class="price-diff-badge ${diffBadgeClass}">${diffStr}</span>
              </div>
              <div class="price-col" style="text-align:right;">
                <span class="price-label">Yeni Fiyat</span>
                <span class="price-val-new">${newP.toFixed(2)} TL</span>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; padding-top:6px; border-top:1px dashed rgba(255,255,255,0.08);">
              <span style="font-size:11px; color:#38bdf8; font-weight:700;">🕒 ${changeTimeStr || item.time || ''}</span>
              <button class="btn-action-camera" style="padding:6px 14px; font-size:12px; border-radius:8px; font-weight:800; background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%);" onclick="openBarcodeDisplayModalByIndex(${idx})">
                <span>🏷️</span>
                <span>Barkodu Aç</span>
              </button>
            </div>
          </div>
        `;
      });
      container.innerHTML = html;
    } else {
      if (summaryText) summaryText.textContent = "Veriler alınırken hata oluştu.";
      container.innerHTML = '';
      if (emptyState) emptyState.style.display = 'flex';
    }
  } catch(e) {
    if (summaryText) summaryText.textContent = "Bağlantı hatası: " + e.message;
    container.innerHTML = '';
    if (emptyState) emptyState.style.display = 'flex';
  }
}

/**
 * 🏷️ Değişenler Listesinden Index Üzerinden Detay & Düzenleme Modalı Açma
 */
function openBarcodeDisplayModalByIndex(index) {
  if (!window.currentReportItemsMap || !window.currentReportItemsMap[index]) return;
  const item = window.currentReportItemsMap[index];
  openBarcodeDisplayModal(item.barcode, item.title, item.old_price, item.new_price);
}

/**
 * 📋 Basım Listesinden (Queue) Detay & Düzenleme Modalı Açma
 */
function openProductEditFromQueue(index) {
  if (!mobileQueue || !mobileQueue[index]) return;
  const item = mobileQueue[index];
  openBarcodeDisplayModal(item.barcode, item.title, null, item.price);
}

let activeModalBarcode = null;

/**
 * 🏷️ Tekil Ürün Detay & Düzenleme Modalını Ekranda Açma
 */
function openBarcodeDisplayModal(barcode, title, oldPrice, newPrice) {
  const modal = document.getElementById('barcode-display-modal');
  const barcodeNumEl = document.getElementById('modal-barcode-num');
  const titleInp = document.getElementById('modal-edit-title');
  const priceInp = document.getElementById('modal-edit-price');
  const oldPriceRow = document.getElementById('modal-barcode-old-price-row');
  const oldPriceEl = document.getElementById('modal-barcode-old-price');
  const svgEl = document.getElementById('modal-barcode-svg');

  if (!modal) return;
  activeModalBarcode = barcode;

  // 1. Form Değerlerini Doldur
  if (barcodeNumEl) barcodeNumEl.textContent = barcode || '-';
  if (titleInp) titleInp.value = title || '';
  if (priceInp) priceInp.value = (Number(newPrice || 0)).toFixed(2);

  if (oldPrice !== null && oldPrice !== undefined && oldPriceRow && oldPriceEl) {
    oldPriceRow.style.display = 'flex';
    oldPriceEl.textContent = `${Number(oldPrice).toFixed(2)} TL`;
  } else if (oldPriceRow) {
    oldPriceRow.style.display = 'none';
  }

  // 2. Tarih Alanlarını Sıfırla ve API'den Bilgileri Getir
  const priceDateEl = document.getElementById('modal-barcode-price-date');
  const printDateEl = document.getElementById('modal-barcode-print-date');
  if (priceDateEl) priceDateEl.textContent = 'Yükleniyor...';
  if (printDateEl) printDateEl.textContent = 'Yükleniyor...';

  // API'den ürün detaylarını (fiyat değişme tarihi, son baskı tarihi vb.) çek
  if (barcode) {
    fetch(`/api/products/${encodeURIComponent(barcode)}`)
      .then(res => res.json())
      .then(res => {
        if (res.status === 'success' && res.data && res.data.product) {
          const p = res.data.product;
          if (priceDateEl) {
            const pDate = p.price_updated_at || p.updated_at || p.created_at;
            priceDateEl.textContent = pDate ? formatDateTime(pDate) : 'Bilinmiyor';
          }
          if (printDateEl) {
            const prDate = p.last_printed_at;
            printDateEl.textContent = prDate ? formatDateTime(prDate) : 'Henüz Basılmadı';
          }
        } else {
          if (priceDateEl) priceDateEl.textContent = '-';
          if (printDateEl) printDateEl.textContent = '-';
        }
      })
      .catch(() => {
        if (priceDateEl) priceDateEl.textContent = '-';
        if (printDateEl) printDateEl.textContent = '-';
      });
  }

  // 3. Modalı hemen görünür yap
  modal.style.display = 'flex';
  modal.classList.add('active');

  // 4. Barkod SVG'sini çiz
  if (svgEl) {
    try {
      const cleanCode = String(barcode || '').trim();
      if (cleanCode && typeof JsBarcode === 'function') {
        const isEan13 = /^\d{13}$/.test(cleanCode);
        const isEan8 = /^\d{8}$/.test(cleanCode);
        const format = isEan13 ? "EAN13" : (isEan8 ? "EAN8" : "CODE128");
        
        try {
          JsBarcode(svgEl, cleanCode, {
            format: format,
            lineColor: "#000000",
            width: 2.2,
            height: 65,
            displayValue: true,
            fontSize: 14,
            font: "JetBrains Mono",
            textMargin: 4,
            margin: 4
          });
        } catch (innerErr) {
          JsBarcode(svgEl, cleanCode, {
            format: "CODE128",
            lineColor: "#000000",
            width: 2.2,
            height: 65,
            displayValue: true,
            fontSize: 14,
            font: "JetBrains Mono",
            textMargin: 4,
            margin: 4
          });
        }
      }
    } catch (e) {
      console.warn("JsBarcode çizim hatası:", e);
    }
  }

  try {
    playBeepSound();
  } catch(e) {}
}

/**
 * 📅 Tarih formatlayıcı (YYYY-MM-DD HH:MM -> DD.MM.YYYY HH:MM)
 */
function formatDateTime(dtStr) {
  if (!dtStr) return '-';
  try {
    const d = new Date(dtStr);
    if (isNaN(d.getTime())) {
      // String formatında dönüştür (örn: "2026-09-15 14:30:00")
      const parts = String(dtStr).split(' ');
      if (parts[0]) {
        const ymd = parts[0].split('-');
        if (ymd.length === 3) {
          const timePart = parts[1] ? parts[1].substring(0, 5) : '';
          return `${ymd[2]}.${ymd[1]}.${ymd[0]} ${timePart}`.trim();
        }
      }
      return String(dtStr).substring(0, 16);
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}.${month}.${year} ${hours}:${mins}`;
  } catch(e) {
    return String(dtStr).substring(0, 16);
  }
}

/**
 * 💾 Modal İçerisinden Ürün Adı ve Fiyat Güncellemesini Kaydet
 */
async function saveModalProductEdit() {
  if (!activeModalBarcode) return;
  const newTitle = (document.getElementById('modal-edit-title')?.value || '').trim();
  const newPrice = parseFloat(document.getElementById('modal-edit-price')?.value) || 0;

  if (!newTitle) {
    showToast("Ürün adı boş olamaz!", "error");
    return;
  }

  showToast("Güncelleniyor...", "info");

  try {
    // 1. Veritabanına kaydet
    const res = await fetch(`/api/products/${encodeURIComponent(activeModalBarcode)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle,
        price: newPrice,
        device_name: "Mobil Reyon Terminali"
      })
    });
    const data = await res.json();

    if (data.status === 'success') {
      // 2. Basım listesinde (Queue) varsa orayı da güncelle
      const qIdx = mobileQueue.findIndex(x => x.barcode === activeModalBarcode);
      if (qIdx !== -1) {
        mobileQueue[qIdx].title = newTitle;
        mobileQueue[qIdx].price = newPrice;
        saveQueueToStorage();
        renderQueueList();
      }

      // 3. Fiyat Gör sekmesinde aktifse orayı güncelle
      if (currentBarcode === activeModalBarcode) {
        const inpTitle = document.getElementById('inp-title');
        const inpPrice = document.getElementById('inp-price');
        if (inpTitle) inpTitle.value = newTitle;
        if (inpPrice) inpPrice.value = newPrice.toFixed(2);
      }

      // 4. Değişenler listesindeyse raporu tazele
      const secChanges = document.getElementById('section-changes');
      if (secChanges && secChanges.style.display !== 'none') {
        const selDate = document.getElementById('sel-report-date');
        const selSource = document.getElementById('sel-report-source');
        loadMobilePriceChanges(selDate?.value, selSource?.value);
      }

      showToast(`✓ "${newTitle}" başarıyla güncellendi (₺${newPrice.toFixed(2)})`, "success");
      closeBarcodeDisplayModal();
    } else {
      showToast("Güncelleme hatası: " + (data.message || 'Hata oluştu'), "error");
    }
  } catch(e) {
    showToast("Bağlantı hatası: " + e.message, "error");
  }
}

function closeBarcodeDisplayModal() {
  const modal = document.getElementById('barcode-display-modal');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('active');
  }
  activeModalBarcode = null;
}

/**
 * 🖨️ Ürün Detay/Barkod Modalından Bireysel Yazdırma
 * Yazdırıldığında eğer ürün basım listesinde (kuyrukta) varsa listeden de kaldırılır.
 */
async function printFromDisplayModal() {
  if (!activeModalBarcode) return;
  const title = (document.getElementById('modal-edit-title')?.value || '').trim();
  const price = parseFloat(document.getElementById('modal-edit-price')?.value) || 0;
  const barcode = activeModalBarcode;
  const chosenPrinter = getSelectedMobilePrinter();

  showToast(`"${title || barcode}" yazdırılıyor...`, "info");

  try {
    const payload = {
      products: [{
        barcode: barcode,
        title: title,
        price: price
      }],
      copies: 1
    };
    if (chosenPrinter) payload.printer = chosenPrinter;

    const res = await fetch('/api/print/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.status === 'success') {
      showToast(`✓ "${title || barcode}" başarıyla yazdırıldı.`, "success");
      
      // Basım listesinde varsa oradan kaldır
      const qIdx = mobileQueue.findIndex(x => x.barcode === barcode);
      if (qIdx !== -1) {
        mobileQueue.splice(qIdx, 1);
        saveQueueToStorage();
        renderQueueList();
      }

      closeBarcodeDisplayModal();
    } else {
      showToast("Yazdırma hatası: " + (data.message || 'Bilinmeyen hata'), "error");
    }
  } catch(e) {
    showToast("Yazdırma bağlantı hatası: " + e.message, "error");
  }
}

let currentActivePdfUrl = "";
let currentActivePdfDate = "";
let currentActivePdfSource = "";

/**
 * 📄 Mobil PDF Önizleme Modalını Açma
 */
function openMobilePdfPreviewModal() {
  const selDate = document.getElementById('sel-report-date');
  const selSource = document.getElementById('sel-report-source');
  const targetDate = (selDate && selDate.value) ? selDate.value : currentReportDate;
  const targetSource = (selSource && selSource.value) ? selSource.value : (currentReportSource || 'all');

  if (!targetDate) {
    showToast("Lütfen bir tarih seçin.", "error");
    return;
  }

  currentActivePdfDate = targetDate;
  currentActivePdfSource = targetSource;
  currentActivePdfUrl = `/api/reports/price-changes/pdf?date=${encodeURIComponent(targetDate)}&source_filter=${encodeURIComponent(targetSource)}&_t=${Date.now()}`;

  const modal = document.getElementById('pdf-preview-modal');
  const iframe = document.getElementById('pdf-preview-iframe');
  const spinner = document.getElementById('pdf-loading-spinner');
  const title = document.getElementById('pdf-modal-title');
  const subtitle = document.getElementById('pdf-modal-subtitle');

  if (title) title.textContent = `Fiyat Değişim Raporu (${targetDate})`;
  if (subtitle) subtitle.textContent = targetSource === 'mobile' ? 'Mobil Kaynaklı Değişimler' : (targetSource === 'desktop' ? 'Masaüstü Kaynaklı Değişimler' : 'Tüm Kaynaklar');

  if (spinner) spinner.style.display = 'flex';
  if (iframe) iframe.src = currentActivePdfUrl;
  if (modal) modal.style.display = 'flex';

  // Mobil tarayıcılar iframe onload eventini geciktirebileceği için spinner'ı otomatik kapat
  setTimeout(() => {
    const sp = document.getElementById('pdf-loading-spinner');
    if (sp) sp.style.display = 'none';
  }, 900);
}

/**
 * ❌ Mobil PDF Önizleme Modalını Kapatma
 */
function closeMobilePdfModal() {
  const modal = document.getElementById('pdf-preview-modal');
  const iframe = document.getElementById('pdf-preview-iframe');
  if (modal) modal.style.display = 'none';
  if (iframe) iframe.src = 'about:blank';
}

/**
 * 📤 PDF Paylaşma (Web Share API - WhatsApp, AirDrop, Mail vb.)
 * Açıklama veya blob linki eklenmeden yalnızca saf PDF dosyası olarak iletilir.
 */
async function shareCurrentPdfReport() {
  if (!currentActivePdfUrl) return;
  showToast("Paylaşım hazırlanıyor...", "info");

  try {
    const response = await fetch(currentActivePdfUrl);
    if (!response.ok) throw new Error('PDF alınamadı: ' + response.status);
    const blob = await response.blob();
    const fileName = `fiyat-degisim-raporu-${currentActivePdfDate || 'gunluk'}.pdf`;
    const file = new File([blob], fileName, { type: 'application/pdf' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `Fiyat Değişim Raporu (${currentActivePdfDate || ''})`,
        text: 'Günlük Fiyat Değişim Raporu',
        files: [file]
      });
      showToast("Paylaşıldı ✅", "success");
    } else {
      // Doğrudan dosya paylaşımı desteklenmiyorsa PDF'i cihaza indir ve yeni sekmede aç
      downloadCurrentPdfFile();
      window.open(currentActivePdfUrl, '_blank');
      showToast("PDF indirildi ve yeni sekmede açıldı.", "info");
    }
  } catch(e) {
    if (e.name !== 'AbortError') {
      window.open(currentActivePdfUrl, '_blank');
      showToast("Paylaşım desteklenmediği için PDF yeni sekmede açıldı.", "info");
    }
  }
}

/**
 * 📥 PDF İndirme (Cihaz Dosyalarına / İndirilenler Klasörüne)
 */
async function downloadCurrentPdfFile() {
  if (!currentActivePdfUrl) return;
  showToast("PDF indiriliyor...", "info");

  try {
    const response = await fetch(currentActivePdfUrl);
    if (!response.ok) throw new Error('PDF alınamadı: ' + response.status);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const fileName = `fiyat-raporu-${currentActivePdfDate || 'gunluk'}.pdf`;

    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      showToast("PDF başarıyla indirildi! 📥", "success");
    }, 1500);
  } catch(e) {
    window.open(currentActivePdfUrl, '_blank');
    showToast("PDF yeni sekmede açıldı.", "info");
  }
}

async function downloadMobileReportPdf() {
  openMobilePdfPreviewModal();
}

async function _promptMobileReportConfirm(targetDate, targetSource) {
  const ok = confirm(
    `🖨️ PDF Raporu Oluşturuldu (${targetDate})!\n\n` +
    `Baskı aldığınız bu ürünlerin sistemdeki etiket raf fiyatlarını güncel satış fiyatlarına eşitlemek ve basıldı olarak onaylamak istiyor musunuz?`
  );
  if (ok) {
    try {
      const res = await fetch('/api/reports/price-changes/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: targetDate, source_filter: targetSource })
      });
      const data = await res.json();
      if (data.status === 'success') {
        const updatedCount = data.data?.updated_count || 0;
        showToast(`✅ ${updatedCount} ürünün etiket fiyatı güncellendi & onaylandı!`, 'success');
        loadMobilePriceChanges(targetDate, targetSource);

        setTimeout(() => {
          alert(
            `🔔 DİKKAT & HATIRLATMA:\n\n` +
            `Bugün fiyatı değişen ${updatedCount} adet ürününüz var, bunların fiyatını düzeltin.`
          );
        }, 400);
      } else {
        showToast("Onaylama hatası: " + (data.message || 'Hata oluştu'), 'error');
      }
    } catch(e) {
      showToast("Bağlantı hatası: " + e.message, 'error');
    }
  }
}

window.loadReportDates = loadReportDates;
window.loadMobilePriceChanges = loadMobilePriceChanges;
window.handleMobileReportDateChange = handleMobileReportDateChange;
window.handleMobileReportSourceChange = handleMobileReportSourceChange;
window.openProductEditFromQueue = openProductEditFromQueue;
window.saveModalProductEdit = saveModalProductEdit;
window.downloadMobileReportPdf = downloadMobileReportPdf;
window.openMobilePdfPreviewModal = openMobilePdfPreviewModal;
window.closeMobilePdfModal = closeMobilePdfModal;
window.shareCurrentPdfReport = shareCurrentPdfReport;
window.downloadCurrentPdfFile = downloadCurrentPdfFile;
window.openBarcodeDisplayModal = openBarcodeDisplayModal;
window.openBarcodeDisplayModalByIndex = openBarcodeDisplayModalByIndex;
window.closeBarcodeDisplayModal = closeBarcodeDisplayModal;

// Başlatıcı
document.addEventListener('DOMContentLoaded', () => {
  loadQueueFromStorage();
  updateQueueUI();
  loadMobilePrinters();
  setInterval(loadMobilePrinters, 8000);
});

