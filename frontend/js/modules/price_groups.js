// ==========================================================================
// OYMAPOS - STAND & FİYAT GRUPLARI KONTROL MODÜLÜ
// ==========================================================================

let cachedPriceGroups = [];
let selectedPriceGroupId = null;

function openPriceGroupsModal() {
  const modal = document.getElementById('priceGroupsModal');
  if (!modal) return;
  modal.style.display = 'flex';
  loadPriceGroups(true);
}

function closePriceGroupsModal() {
  const modal = document.getElementById('priceGroupsModal');
  if (modal) modal.style.display = 'none';
}

async function loadPriceGroups(preserveSelection = false) {
  const sidebar = document.getElementById('priceGroupsSidebar');
  if (sidebar && !cachedPriceGroups.length) {
    sidebar.innerHTML = '<div style="color:#94a3b8; font-size:12px; text-align:center; padding:30px 10px;">⏳ Gruplar analiz ediliyor...</div>';
  }

  try {
    const res = await fetch('/api/price-groups');
    const json = await res.json();
    const data = json.data || json;
    cachedPriceGroups = data.groups || [];

    if (!preserveSelection || !selectedPriceGroupId || !cachedPriceGroups.some(g => g.id === selectedPriceGroupId)) {
      // Varsayılan olarak ilk grup (Parti Boy Cipsler) seçilsin
      selectedPriceGroupId = cachedPriceGroups.length ? cachedPriceGroups[0].id : null;
    }

    renderPriceGroupsSidebar();
    renderSelectedPriceGroup();
  } catch (err) {
    if (sidebar) {
      const msg = typeof escapeHtml === 'function' ? escapeHtml(err.message || '') : String(err.message || '');
      sidebar.innerHTML = `<div style="color:#f87171; font-size:12px; padding:16px;">Gruplar yüklenemedi: ${msg}</div>`;
    }
  }
}

function renderPriceGroupsSidebar() {
  const sidebar = document.getElementById('priceGroupsSidebar');
  if (!sidebar) return;

  const esc = (v) => (typeof escapeHtml === 'function' ? escapeHtml(String(v ?? '')) : String(v ?? ''));
  const byCategory = {};
  cachedPriceGroups.forEach(g => {
    const cat = g.category || 'Diğer';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(g);
  });

  let html = '';
  Object.keys(byCategory).forEach(cat => {
    html += `<div style="font-size:10.5px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.6px; margin:10px 4px 6px;">${esc(cat)}</div>`;
    byCategory[cat].forEach(g => {
      const isSelected = g.id === selectedPriceGroupId;
      const bg = isSelected ? 'rgba(56,189,248,0.16)' : 'rgba(255,255,255,0.02)';
      const border = isSelected ? '1px solid rgba(56,189,248,0.55)' : '1px solid rgba(148,163,184,0.12)';
      const diffBadge = g.diff_count > 0
        ? `<span style="background:rgba(244,63,94,0.2); color:#fb7185; border:1px solid rgba(244,63,94,0.35); padding:1px 6px; border-radius:99px; font-size:10.5px; font-weight:800;">⚠️ ${g.diff_count} fark</span>`
        : `<span style="background:rgba(16,185,129,0.16); color:#34d399; border:1px solid rgba(16,185,129,0.3); padding:1px 6px; border-radius:99px; font-size:10.5px; font-weight:700;">✅ Aynı</span>`;

      html += `
        <div onclick="selectPriceGroup('${esc(g.id)}')" style="cursor:pointer; padding:9px 11px; border-radius:9px; margin-bottom:6px; background:${bg}; border:${border}; transition:all 0.15s;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <span style="font-size:12.5px; font-weight:800; color:#f8fafc;">${esc(g.name)}</span>
            ${diffBadge}
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; margin-top:4px; font-size:11px; color:#94a3b8;">
            <span>${g.count} ürün</span>
            <span style="color:#38bdf8; font-weight:700; font-family:var(--font-mono);">Yaygın: ₺${Number(g.mode_price || 0).toFixed(2)}</span>
          </div>
        </div>
      `;
    });
  });

  sidebar.innerHTML = html;
}

function selectPriceGroup(groupId) {
  selectedPriceGroupId = groupId;
  const chkAll = document.getElementById('pgSelectAllCheckbox');
  if (chkAll) chkAll.checked = false;
  renderPriceGroupsSidebar();
  renderSelectedPriceGroup();
}

function renderSelectedPriceGroup() {
  const group = cachedPriceGroups.find(g => g.id === selectedPriceGroupId);
  const titleEl = document.getElementById('pgSelectedTitle');
  const metaEl = document.getElementById('pgSelectedMeta');
  const controlsEl = document.getElementById('pgActionControls');
  const targetInput = document.getElementById('pgTargetPriceInput');
  const tbody = document.getElementById('pgItemsTableBody');
  const onlyDiff = document.getElementById('pgOnlyDiffCheckbox')?.checked || false;

  if (!group || !tbody) return;

  const esc = (v) => (typeof escapeHtml === 'function' ? escapeHtml(String(v ?? '')) : String(v ?? ''));
  if (titleEl) titleEl.textContent = `${group.name} (${group.count} Ürün)`;
  if (metaEl) {
    metaEl.textContent = `${group.desc} • Yaygın Fiyat: ₺${group.mode_price.toFixed(2)} • Aralık: ₺${group.min_price.toFixed(2)} – ₺${group.max_price.toFixed(2)} • Farklı Fiyatlı: ${group.diff_count} ürün`;
  }
  if (controlsEl) controlsEl.style.display = 'flex';
  if (targetInput && (!targetInput.dataset.groupId || targetInput.dataset.groupId !== group.id)) {
    targetInput.value = group.mode_price > 0 ? group.mode_price.toFixed(2) : '';
    targetInput.dataset.groupId = group.id;
  }

  const list = onlyDiff ? group.items.filter(it => it.is_diff) : group.items;
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#34d399; padding:36px; font-weight:700;">✅ Bu grupta farklı fiyatlı ürün bulunmuyor! Tüm ürünler ₺${group.mode_price.toFixed(2)}.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(it => {
    const blBadge = it.is_blacklisted
      ? '<span style="margin-left:6px; font-size:10px; padding:1px 6px; border-radius:4px; background:rgba(239,68,68,0.18); color:#fca5a5; border:1px solid rgba(239,68,68,0.35); font-weight:700;">🚫 Kara Liste</span>'
      : '';
    let statusBadge = '<span style="background:rgba(16,185,129,0.15); color:#34d399; border:1px solid rgba(16,185,129,0.3); padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700;">✅ Uyumlu</span>';
    let rowBg = 'transparent';

    if (it.is_diff) {
      const sign = it.diff_from_mode > 0 ? '+' : '';
      const isLower = it.diff_from_mode < 0;
      const color = isLower ? '#fb7185' : '#fbbf24';
      const bg = isLower ? 'rgba(244,63,94,0.18)' : 'rgba(245,158,11,0.16)';
      const border = isLower ? 'rgba(244,63,94,0.4)' : 'rgba(245,158,11,0.4)';
      rowBg = isLower ? 'rgba(244,63,94,0.06)' : 'rgba(245,158,11,0.04)';
      statusBadge = `<span style="background:${bg}; color:${color}; border:1px solid ${border}; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:800;">⚠️ ${sign}${it.diff_from_mode.toFixed(2)} ₺</span>`;
    }

    const preChecked = it.is_diff && it.diff_from_mode < 0 ? 'checked' : '';

    return `
      <tr style="border-bottom:1px solid rgba(148,163,184,0.1); background:${rowBg};">
        <td style="padding:9px 12px; text-align:center;">
          <input type="checkbox" class="pg-item-checkbox" value="${esc(it.barcode)}" ${preChecked} style="cursor:pointer;">
        </td>
        <td style="padding:9px 12px; font-family:var(--font-mono); color:#93c5fd; font-size:12px;">${esc(it.barcode)}</td>
        <td style="padding:9px 12px; font-weight:700; color:#f8fafc;">${esc(it.title)}${blBadge}</td>
        <td style="padding:9px 12px; text-align:right; font-family:var(--font-mono); font-weight:800; font-size:13px; color:${it.is_diff ? '#fbbf24' : '#34d399'};">₺ ${it.price.toFixed(2)}</td>
        <td style="padding:9px 12px; text-align:center;">${statusBadge}</td>
      </tr>
    `;
  }).join('');
}

function toggleSelectAllPriceGroup(checked) {
  document.querySelectorAll('.pg-item-checkbox').forEach(cb => {
    cb.checked = checked;
  });
}

async function applyPriceGroupBulkUpdate() {
  const group = cachedPriceGroups.find(g => g.id === selectedPriceGroupId);
  const targetInput = document.getElementById('pgTargetPriceInput');
  const newPrice = parseFloat(targetInput?.value || '0');
  const selected = Array.from(document.querySelectorAll('.pg-item-checkbox:checked')).map(cb => cb.value);

  if (!selected.length) {
    if (typeof showToast === 'function') showToast('Lütfen güncellenecek en az bir ürün seçin.', 'warning');
    return;
  }
  if (!newPrice || newPrice <= 0) {
    if (typeof showToast === 'function') showToast('Lütfen geçerli bir hedef fiyat girin.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/price-groups/bulk-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        barcodes: selected,
        new_price: newPrice,
        group_name: group ? group.name : 'Fiyat Grubu'
      })
    });
    const json = await res.json();
    if (json.status === 'success') {
      if (typeof showToast === 'function') showToast(json.message || 'Fiyatlar güncellendi.', 'success');
      await loadPriceGroups(true);
      if (typeof searchProducts === 'function') {
        const q = document.getElementById('productSearchInput')?.value || '';
        searchProducts(q);
      }
    } else {
      if (typeof showToast === 'function') showToast(json.message || 'Güncelleme başarısız.', 'error');
    }
  } catch (err) {
    if (typeof showToast === 'function') showToast('Bağlantı hatası: ' + err.message, 'error');
  }
}
