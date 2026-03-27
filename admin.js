// ==============================
// ShopEase Enterprise Admin JS v3
// Full Enterprise SaaS Platform
// ==============================
const API = '';
let adminToken = sessionStorage.getItem('se_admin_token') || null;
let adminUser = JSON.parse(sessionStorage.getItem('se_admin_user') || 'null');
let adminPerms = JSON.parse(sessionStorage.getItem('se_admin_perms') || '[]');
let allProducts = [];
let editColors = [];
let editSizes = [];
let deleteId = null;

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ---- Currency ----
let adminCurrency = localStorage.getItem('se_admin_currency') || 'USD';
const EXCHANGE_RATE = 280;
function formatPrice(val) {
    if (val === null || val === undefined) return '';
    if (adminCurrency === 'USD') return `$${parseFloat(val).toFixed(2)}`;
    return `Rs ${Math.round(parseFloat(val) * EXCHANGE_RATE).toLocaleString()}`;
}

function adminToast(msg, type = 'success') {
    const w = $('#adminToast'); const t = document.createElement('div');
    t.className = `admin-toast ${type}`;
    t.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i><span>${msg}</span>`;
    w.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3500);
}

async function apiCall(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (adminToken) headers['x-admin-token'] = adminToken;
    if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    try {
        const fetchUrl = API + url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
        const res = await fetch(fetchUrl, { ...options, headers, cache: 'no-store' });
        const data = await res.json();
        if (res.status === 401) { logout(); return null; }
        if (res.status === 403) { adminToast(data.error || 'Insufficient permissions', 'error'); return null; }
        if (res.status === 429) { adminToast(data.error || 'Rate limited', 'error'); return null; }
        return data;
    } catch (err) { adminToast('Network error: ' + err.message, 'error'); return null; }
}

function hasPermission(perm) {
    if (adminPerms.includes('*')) return true;
    return adminPerms.includes(perm);
}

function updateUserUI() {
    if (!adminUser) return;
    const roleLabels = { super_admin: 'Super Admin', manager: 'Manager', support_agent: 'Support Agent' };
    const name = adminUser.displayName || adminUser.username;
    const role = roleLabels[adminUser.role] || adminUser.role;
    if ($('#headerUserName')) $('#headerUserName').textContent = name;
    if ($('#headerUserRole')) $('#headerUserRole').textContent = role;
    if ($('#sidebarUserName')) $('#sidebarUserName').textContent = name;
    if ($('#sidebarUserRole')) $('#sidebarUserRole').textContent = role;
    if ($('#welcomeGreeting')) $('#welcomeGreeting').textContent = `Welcome back, ${name}! 👋`;
    // Hide enterprise-only nav items for non-admins
    if (!hasPermission('*')) {
        document.querySelectorAll('[data-page="security"],[data-page="webhooks"]').forEach(el => el.style.display = 'none');
    }
    if (!hasPermission('products.write') && !hasPermission('*')) {
        document.querySelectorAll('[data-page="add"]').forEach(el => el.style.display = 'none');
    }
}

// ---- Auth ----
async function login(username, password, totpCode) {
    const btn = $('#loginForm button[type=submit]');
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Authenticating...'; btn.disabled = true;
    const body = { username, password };
    if (totpCode) body.totpCode = totpCode;
    const data = await apiCall('/api/admin/login', { method: 'POST', body: JSON.stringify(body) });
    btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Authenticate & Enter'; btn.disabled = false;
    if (data && data.mfaRequired) {
        $('#mfaField').style.display = 'block';
        $('#loginTOTP').focus();
        adminToast('Please enter your 2FA code', 'error');
        return;
    }
    if (data && data.success) {
        adminToken = data.token;
        adminUser = data.user;
        adminPerms = data.permissions || [];
        sessionStorage.setItem('se_admin_token', adminToken);
        sessionStorage.setItem('se_admin_user', JSON.stringify(adminUser));
        sessionStorage.setItem('se_admin_perms', JSON.stringify(adminPerms));
        $('#loginScreen').style.display = 'none';
        $('#adminApp').style.display = 'flex';
        updateUserUI();
        loadDashboard(); loadSettings();
        adminToast(`Welcome back, ${adminUser.displayName}! 🎉`);
        addActivity('Admin Login', `${adminUser.displayName} signed in`, 'green');
    } else {
        $('#loginError').textContent = data?.error || 'Invalid credentials';
        const box = $('.login-box');
        box.style.animation = 'shake .4s ease'; setTimeout(() => box.style.animation = '', 400);
    }
}

async function verifyToken() {
    if (!adminToken) return false;
    const data = await apiCall('/api/admin/verify');
    if (data && data.success) {
        adminUser = data.user; adminPerms = data.permissions || [];
        sessionStorage.setItem('se_admin_user', JSON.stringify(adminUser));
        sessionStorage.setItem('se_admin_perms', JSON.stringify(adminPerms));
        return true;
    }
    return false;
}

function logout() {
    apiCall('/api/admin/logout', { method: 'POST' });
    adminToken = null; adminUser = null; adminPerms = [];
    sessionStorage.removeItem('se_admin_token');
    sessionStorage.removeItem('se_admin_user');
    sessionStorage.removeItem('se_admin_perms');
    $('#loginScreen').style.display = 'flex';
    $('#adminApp').style.display = 'none';
    $('#mfaField').style.display = 'none';
}

// ---- Clock ----
function updateClock() {
    const now = new Date();
    const el = $('#headerClock');
    if (el) el.textContent = `🕐 ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    const dateEl = $('#welcomeDate');
    if (dateEl) dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

// ---- Activity Feed ----
function addActivity(title, desc, type = 'blue') {
    const feed = $('#activityFeed'); if (!feed) return;
    const icons = { green: 'check', blue: 'info-circle', orange: 'bolt', red: 'times' };
    const item = document.createElement('div'); item.className = 'activity-item';
    item.innerHTML = `<div class="activity-icon ${type}"><i class="fas fa-${icons[type] || 'info-circle'}"></i></div><div class="activity-info"><strong>${title}</strong><span>${desc}</span></div><span class="activity-time">Just now</span>`;
    feed.insertBefore(item, feed.firstChild);
    while (feed.children.length > 10) feed.removeChild(feed.lastChild);
}

// ---- Dashboard ----
async function loadDashboard() {
    const data = await apiCall('/api/admin/stats');
    if (data && data.success) {
        const s = data.stats;
        $('#liveCount').textContent = s.liveClients || 0;
        $('#statsGrid').innerHTML = `
            <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-box"></i></div><div class="stat-info"><h4>${s.totalProducts}</h4><span>Total Products</span></div></div>
            <div class="stat-card"><div class="stat-icon green"><i class="fas fa-cubes"></i></div><div class="stat-info"><h4>${s.totalStock.toLocaleString()}</h4><span>Stock Units</span></div></div>
            <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-dollar-sign"></i></div><div class="stat-info"><h4>${formatPrice(s.avgPrice)}</h4><span>Avg Price</span></div></div>
            <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-tags"></i></div><div class="stat-info"><h4>${s.categories}</h4><span>Categories</span></div></div>
            <div class="stat-card"><div class="stat-icon red"><i class="fas fa-exclamation-triangle"></i></div><div class="stat-info"><h4>${s.lowStock}</h4><span>Low Stock</span></div></div>
            <div class="stat-card"><div class="stat-icon cyan"><i class="fas fa-broadcast-tower"></i></div><div class="stat-info"><h4>${s.liveClients}</h4><span>Live Visitors</span></div></div>
            <div class="stat-card"><div class="stat-icon yellow"><i class="fas fa-coins"></i></div><div class="stat-info"><h4>${formatPrice(s.totalValue)}</h4><span>Inventory Value</span></div></div>
            <div class="stat-card"><div class="stat-icon pink"><i class="fas fa-history"></i></div><div class="stat-info"><h4>${s.auditCount || 0}</h4><span>Audit Entries</span></div></div>`;
    }
}

// ---- Analytics ----
async function loadAnalytics() {
    const data = await apiCall('/api/admin/products');
    if (!data || !data.success) return;
    const products = data.products; allProducts = products;
    const cats = {}; products.forEach(p => { cats[p.cat] = (cats[p.cat] || 0) + 1; });
    const maxCat = Math.max(...Object.values(cats), 1);
    const catColors = { electronics: '#3b82f6', fashion: '#8b5cf6', accessories: '#f59e0b', home: '#10b981', sports: '#ef4444', beauty: '#ec4899' };
    $('#categoryBars').innerHTML = Object.entries(cats).map(([cat, count]) => `<div class="cat-bar-item"><span class="cat-bar-label">${cat.charAt(0).toUpperCase() + cat.slice(1)}</span><div class="cat-bar-track"><div class="cat-bar-fill" style="width:${(count / maxCat * 100)}%;background:${catColors[cat] || '#6b7280'}">${count}</div></div><span class="cat-bar-count">${Math.round(count / products.length * 100)}%</span></div>`).join('');
    const healthy = products.filter(p => p.stock >= 50).length;
    const medium = products.filter(p => p.stock >= 20 && p.stock < 50).length;
    const low = products.filter(p => p.stock < 20).length;
    $('#stockHealth').innerHTML = `<div class="stock-ring"><div class="stock-ring-circle" style="background:conic-gradient(var(--green) 0% ${healthy/products.length*100}%,var(--yellow) ${healthy/products.length*100}% ${(healthy+medium)/products.length*100}%,var(--red) ${(healthy+medium)/products.length*100}% 100%)">${products.length}</div><div class="stock-ring-info"><strong>Stock Distribution</strong><span>Total products</span></div></div><div class="stock-ring"><div class="stock-ring-circle" style="background:var(--green-light);color:var(--green);font-size:1.1rem">${healthy}</div><div class="stock-ring-info"><strong>Healthy (50+)</strong><span style="color:var(--green)">Good levels</span></div></div><div class="stock-ring"><div class="stock-ring-circle" style="background:var(--yellow-light);color:var(--yellow);font-size:1.1rem">${medium}</div><div class="stock-ring-info"><strong>Medium (20-49)</strong><span style="color:var(--yellow)">Restock soon</span></div></div><div class="stock-ring"><div class="stock-ring-circle" style="background:var(--red-light);color:var(--red);font-size:1.1rem">${low}</div><div class="stock-ring-info"><strong>Low (<20)</strong><span style="color:var(--red)">Urgent restock</span></div></div>`;
    const top = [...products].sort((a, b) => b.rating - a.rating).slice(0, 8);
    $('#topProducts').innerHTML = top.map((p, i) => `<div class="top-product-item"><div class="top-product-rank ${i===0?'gold':i===1?'silver':i===2?'bronze':''}">${i+1}</div><div class="top-product-info"><strong>${p.name}</strong><span>${p.cat} · ${p.stock} in stock · ${formatPrice(p.price)}</span></div><div class="top-product-rating"><i class="fas fa-star"></i> ${p.rating}</div></div>`).join('');
    const ranges = [{label:'$0-$25',min:0,max:25,color:'#10b981'},{label:'$25-$50',min:25,max:50,color:'#3b82f6'},{label:'$50-$100',min:50,max:100,color:'#8b5cf6'},{label:'$100-$200',min:100,max:200,color:'#f59e0b'},{label:'$200+',min:200,max:Infinity,color:'#ef4444'}];
    const maxRange = Math.max(...ranges.map(r => products.filter(p => p.price >= r.min && p.price < r.max).length), 1);
    $('#priceDist').innerHTML = ranges.map(r => { const count = products.filter(p => p.price >= r.min && p.price < r.max).length; return `<div class="price-bar-row"><span class="price-bar-label">${r.label}</span><div class="price-bar-track"><div class="price-bar-fill" style="width:${count/maxRange*100}%;background:${r.color}"></div></div><span class="price-bar-count">${count}</span></div>`; }).join('');
    // Customer LTV
    loadLTV();
}

async function loadLTV() {
    const data = await apiCall('/api/admin/analytics/ltv');
    if (!data || !data.success) return;
    const { cohorts, totalCustomers, avgLTV, categoryRevenue } = data;
    let ltvHTML = `<div class="ltv-stats"><div class="ltv-stat-card"><h4>${totalCustomers.toLocaleString()}</h4><span>Total Customers</span></div><div class="ltv-stat-card"><h4>${formatPrice(avgLTV)}</h4><span>Average LTV</span></div><div class="ltv-stat-card"><h4>${cohorts.length}</h4><span>Cohorts Tracked</span></div></div>`;
    ltvHTML += '<table class="cohort-table"><thead><tr><th>Cohort</th><th>New Users</th><th>LTV</th>';
    for (let i = 0; i < 6; i++) ltvHTML += `<th>Month ${i}</th>`;
    ltvHTML += '</tr></thead><tbody>';
    cohorts.forEach(c => {
        ltvHTML += `<tr><td style="font-weight:600;color:var(--text-primary)">${c.month}</td><td>${c.newCustomers}</td><td style="color:var(--green);font-weight:700">${formatPrice(c.ltv)}</td>`;
        for (let i = 0; i < 6; i++) {
            const val = c.retention[i];
            if (val !== undefined) {
                const pct = Math.round((val / c.newCustomers) * 100);
                const hue = Math.min(120, pct * 1.2);
                ltvHTML += `<td><span class="cohort-cell" style="background:hsla(${hue},60%,40%,.2);color:hsl(${hue},60%,60%)">${pct}%</span></td>`;
            } else ltvHTML += '<td>—</td>';
        }
        ltvHTML += '</tr>';
    });
    ltvHTML += '</tbody></table>';
    $('#ltvSection').innerHTML = ltvHTML;
}

// ---- Settings ----
async function loadSettings() {
    const data = await apiCall('/api/admin/settings');
    if (data && data.success) {
        $('#maintenanceToggle').checked = !!data.settings.maintenance;
        if ($('#geminiApiKey')) $('#geminiApiKey').value = data.settings.geminiApiKey || '';
    }
}
async function toggleMaintenance(enabled) {
    const data = await apiCall('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ maintenance: enabled }) });
    if (data && data.success) {
        adminToast(enabled ? '🔧 Maintenance ON' : '✅ Maintenance OFF');
        addActivity(enabled ? 'Maintenance ON' : 'Maintenance OFF', enabled ? 'Store hidden' : 'Store live', enabled ? 'orange' : 'green');
    }
}

// ---- Products ----
async function loadProducts() {
    const data = await apiCall('/api/admin/products');
    if (data && data.success) { allProducts = data.products; renderProductsTable(allProducts); $('#tableInfo').textContent = `Showing ${allProducts.length} products`; }
}
function renderProductsTable(products) {
    $('#productsBody').innerHTML = products.map(p => {
        const stockClass = p.stock < 20 ? 'stock-low' : '';
        const badgeClass = p.badge === 'sale' ? 'badge-sale' : p.badge === 'new' ? 'badge-new' : 'badge-hot';
        const imgContent = p.image ? `<img src="${p.image}" alt="${p.name}">` : p.emoji;
        return `<tr><td><span style="color:var(--text-muted)">#</span>${p.id}</td><td><div class="table-img">${imgContent}</div></td><td><strong>${p.name}</strong></td><td>${p.cat}</td><td>${formatPrice(p.price)}${p.old ? ` <s style="color:var(--text-muted);font-size:.68rem">${formatPrice(p.old)}</s>` : ''}</td><td class="${stockClass}">${p.stock}</td><td><span class="badge ${badgeClass}">${p.badge}</span></td><td><span style="color:var(--yellow)">⭐</span> ${p.rating}</td><td style="font-size:.7rem;color:var(--text-muted)">${p.sku || '-'}</td><td><div class="table-actions"><button class="admin-btn outline icon-btn" title="Barcode" onclick="showBarcode('${p.sku||''}')"><i class="fas fa-barcode"></i></button><button class="admin-btn outline icon-btn" title="Edit" onclick="editProduct(${p.id})"><i class="fas fa-edit"></i></button>${hasPermission('products.write')||hasPermission('*')?`<button class="admin-btn danger icon-btn" title="Delete" onclick="confirmDelete(${p.id})"><i class="fas fa-trash"></i></button>`:''}</div></td></tr>`;
    }).join('');
    $('#tableInfo').textContent = `Showing ${products.length} of ${allProducts.length} products`;
}

// ---- Barcode/QR ----
async function showBarcode(sku) {
    if (!sku) { adminToast('No SKU assigned', 'error'); return; }
    const qrData = await apiCall(`/api/admin/qrcode/${sku}`);
    let html = `<p style="color:var(--text-secondary);font-size:.82rem;margin-bottom:10px">SKU: <strong style="color:var(--primary)">${sku}</strong></p>`;
    if (qrData && qrData.qrCode) html += `<img src="${qrData.qrCode}" alt="QR Code" style="max-width:180px;border-radius:12px;background:#fff;padding:10px">`;
    html += `<p style="font-size:.72rem;color:var(--text-muted);margin-top:8px">Scan to identify product</p>`;
    $('#barcodeDisplay').innerHTML = html;
    $('#barcodeModal').classList.add('open');
}
function closeBarcodeModal() { $('#barcodeModal').classList.remove('open'); }

// ---- Add/Edit Product ----
async function submitProduct(formData, isEdit) {
    const url = isEdit ? `/api/admin/products/${$('#editId').value}` : '/api/admin/products';
    const data = await apiCall(url, { method: isEdit ? 'PUT' : 'POST', body: formData });
    if (data && data.success) {
        adminToast(data.message); addActivity(isEdit ? 'Product Updated' : 'Product Added', data.product?.name || 'Saved', 'green');
        resetForm(); showPage('products'); loadProducts(); loadDashboard();
    } else adminToast(data?.error || 'Failed to save', 'error');
}
function editProduct(id) {
    const p = allProducts.find(x => x.id === id); if (!p) return;
    showPage('add');
    $('#formTitle').innerHTML = '<i class="fas fa-edit" style="color:var(--primary)"></i> Edit Product';
    $('#submitBtn').innerHTML = '<i class="fas fa-save"></i> Update Product';
    $('#editId').value = p.id; $('#fName').value = p.name; $('#fCat').value = p.cat; $('#fSku').value = p.sku || '';
    $('#fDesc').value = p.desc;
    $('#fPrice').value = adminCurrency === 'PKR' ? Math.round((p.price||0)*EXCHANGE_RATE) : (p.price||0).toFixed(2);
    $('#fOld').value = p.old ? (adminCurrency === 'PKR' ? Math.round(p.old*EXCHANGE_RATE) : p.old.toFixed(2)) : '';
    $('#fStock').value = p.stock; $('#fBadge').value = p.badge; $('#fRating').value = p.rating; $('#fRevs').value = p.revs; $('#fEmoji').value = p.emoji;
    editColors = [...(p.colors||[])]; editSizes = [...(p.sizes||[])]; renderColorTags(); renderSizeTags();
    if (p.image) { if (p.image.startsWith('http')) { switchImageTab('url'); $('#fImageUrl').value = p.image; $('#urlPreview').src = p.image; $('#urlPreview').style.display = 'block'; } else { switchImageTab('upload'); $('#imagePreview').src = p.image; $('#imagePreview').style.display = 'block'; $('#uploadPlaceholder').style.display = 'none'; } }
    // Multi-image gallery prefill
    if (p.image2) { $('#fImage2Url').value = p.image2; $('#img2Preview').src = p.image2; $('#img2Preview').style.display = 'block'; } else { $('#fImage2Url').value = ''; $('#img2Preview').style.display = 'none'; }
    if (p.image3) { $('#fImage3Url').value = p.image3; $('#img3Preview').src = p.image3; $('#img3Preview').style.display = 'block'; } else { $('#fImage3Url').value = ''; $('#img3Preview').style.display = 'none'; }
    if (p.video) { $('#fVideoUrl').value = p.video; } else { $('#fVideoUrl').value = ''; }
}
function resetForm() {
    $('#productForm').reset(); $('#editId').value = '';
    $('#formTitle').innerHTML = '<i class="fas fa-plus-circle" style="color:var(--primary)"></i> Add New Product';
    $('#submitBtn').innerHTML = '<i class="fas fa-save"></i> Save Product';
    editColors=[]; editSizes=[]; renderColorTags(); renderSizeTags();
    $('#imagePreview').style.display='none'; $('#uploadPlaceholder').style.display='block'; $('#urlPreview').style.display='none'; $('#fImageUrl').value='';
    $('#fImage2Url').value=''; $('#fImage3Url').value=''; $('#fVideoUrl').value='';
    if($('#img2Preview')){$('#img2Preview').style.display='none';}
    if($('#img3Preview')){$('#img3Preview').style.display='none';}
    switchImageTab('upload'); $('#fEmoji').value='📦'; $('#fRating').value='4.0'; $('#fRevs').value='0';
    $('#aiSeoFields').style.display='none';
}
function renderColorTags() { $('#colorTags').innerHTML = editColors.map((c,i) => `<div class="color-tag"><span class="swatch" style="background:${c}"></span>${c}<span class="rm" onclick="rmColor(${i})"><i class="fas fa-times"></i></span></div>`).join(''); }
function rmColor(i) { editColors.splice(i,1); renderColorTags(); }
function renderSizeTags() { $('#sizeTags').innerHTML = editSizes.map((s,i) => `<div class="size-tag">${s}<span class="rm" onclick="rmSize(${i})"><i class="fas fa-times"></i></span></div>`).join(''); }
function rmSize(i) { editSizes.splice(i,1); renderSizeTags(); }

// ---- AI Generate Description ----
async function aiGenerateDescription() {
    const name = $('#fName').value; const cat = $('#fCat').value;
    if (!name && !$('#fImage').files.length) { adminToast('Enter a product name or upload an image first', 'error'); return; }
    
    let imageBase64 = null;
    const imgPreview = $('#imagePreview');
    if (imgPreview.style.display !== 'none' && imgPreview.src.startsWith('data:')) {
        imageBase64 = imgPreview.src;
    }
    
    const btn = $('#aiGenBtn'); btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...'; btn.disabled = true;
    const data = await apiCall('/api/admin/ai/generate-description', { method: 'POST', body: JSON.stringify({ title: name, category: cat, imageBase64 }) });
    btn.innerHTML = '<i class="fas fa-magic"></i> AI Generate'; btn.disabled = false;
    
    if (data && data.success) {
        if (data.name) $('#fName').value = data.name;
        if (data.category && $('#fCat').querySelector(`option[value="${data.category}"]`)) $('#fCat').value = data.category;
        if (data.price) $('#fPrice').value = data.price;
        if (data.stock) $('#fStock').value = data.stock;
        if (data.emoji) $('#fEmoji').value = data.emoji;
        if (data.description) $('#fDesc').value = data.description;
        
        $('#aiSeoFields').style.display = 'block';
        $('#fMetaTitle').value = data.metaTitle || '';
        $('#fMetaDesc').value = data.metaDesc || '';
        $('#fAltText').value = data.altText || '';
        if (data.tags) $('#fTags').value = data.tags.join(', ');
        
        if (data.colors && data.colors.length) { editColors = data.colors; renderColorTags(); }
        adminToast('✨ AI generated complete product details!');
    }
}

// ---- Delete ----
function confirmDelete(id) { deleteId = id; $('#deleteModal').classList.add('open'); }
function closeDeleteModal() { deleteId = null; $('#deleteModal').classList.remove('open'); }

// ---- Navigation ----
function showPage(page) {
    $$('.page').forEach(p => p.style.display = 'none');
    $$('.nav-item').forEach(n => n.classList.remove('active'));
    const navItem = $(`.nav-item[data-page="${page}"]`);
    if (navItem) navItem.classList.add('active');
    const titles = { dashboard:'Dashboard',products:'Products',add:($('#editId').value?'Edit Product':'Add Product'),analytics:'Analytics',settings:'Settings',promotions:'Promotions',abtests:'A/B Testing',forecasting:'Forecasting',audit:'Audit Logs',security:'Security & RBAC',webhooks:'Webhooks',banners:'Storefront Banners',layout:'Storefront Layout Arranger',giftcards:'Digital Gift Cards',pos:'Omnichannel POS',crm:'VIP Customer Segments' };
    $('#pageTitle').textContent = titles[page] || page;
    const pageMap = { dashboard:'pageDashboard',products:'pageProducts',add:'pageAdd',analytics:'pageAnalytics',settings:'pageSettings',promotions:'pagePromotions',abtests:'pageAbtests',forecasting:'pageForecasting',audit:'pageAudit',security:'pageSecurity',webhooks:'pageWebhooks',banners:'pageBanners',layout:'pageLayout',giftcards:'pageGiftCards',pos:'pagePOS',crm:'pageCRM' };
    const el = $(`#${pageMap[page]}`);
    if (el) el.style.display = 'block';
    if (page==='dashboard') loadDashboard();
    else if (page==='products') loadProducts();
    else if (page==='analytics') loadAnalytics();
    else if (page==='settings') loadSettings();
    else if (page==='promotions') loadPromotions();
    else if (page==='abtests') loadABTests();
    else if (page==='forecasting') loadForecasting();
    else if (page==='audit') loadAudit();
    else if (page==='security') { loadUsers(); loadBackups(); }
    else if (page==='webhooks') loadWebhooks();
    else if (page==='banners') loadBanners();
    else if (page==='layout') loadLayout();
    else if (page==='giftcards') loadGiftCards();
    else if (page==='pos') initPOS();
    // crm is static dummy for visual right now
}
function switchImageTab(tab) {
    document.querySelectorAll('.img-tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`.img-tab[data-target="${tab}"]`)?.classList.add('active');
    $('#uploadArea').style.display = tab === 'upload' ? 'block' : 'none';
    $('#imageUrlArea').style.display = tab === 'url' ? 'block' : 'none';
}

// ---- Promotions ----
async function loadPromotions() {
    const data = await apiCall('/api/admin/promotions');
    if (!data || !data.success) return;
    const promos = data.promotions;
    if (promos.length === 0) { $('#promoList').innerHTML = '<div class="empty-state"><i class="fas fa-tag"></i><p>No promotions yet.</p></div>'; return; }
    $('#promoList').innerHTML = promos.map(p => `<div class="promo-item"><div class="promo-item-icon" style="background:var(--primary-light);color:var(--primary)"><i class="fas fa-percent"></i></div><div class="promo-item-info"><h4>${p.name}</h4><p>${p.discountType === 'percentage' ? p.discountValue+'% off' : p.discountType === 'fixed' ? '$'+p.discountValue+' off' : 'BOGO'} · Min $${p.minTotal} ${p.freeShipping?'· Free Shipping':''} ${p.expiresAt?'· Expires: '+p.expiresAt:''}</p></div><span class="status-pill active">Active</span><button class="admin-btn danger sm" onclick="deletePromotion('${p.id}')"><i class="fas fa-trash"></i></button></div>`).join('');
}
async function deletePromotion(id) {
    const data = await apiCall(`/api/admin/promotions/${id}`, { method: 'DELETE' });
    if (data && data.success) { adminToast('Promotion deleted'); loadPromotions(); }
}

// ---- A/B Tests ----
async function loadABTests() {
    const data = await apiCall('/api/admin/abtests');
    if (!data || !data.success) return;
    const tests = data.tests;
    if (tests.length === 0) { $('#abTestsList').innerHTML = '<div class="empty-state"><i class="fas fa-flask"></i><p>No A/B tests.</p></div>'; return; }
    $('#abTestsList').innerHTML = tests.map(t => {
        const totalA = t.impressionsA || 1; const totalB = t.impressionsB || 1;
        const crA = ((t.conversionsA/totalA)*100).toFixed(1); const crB = ((t.conversionsB/totalB)*100).toFixed(1);
        return `<div class="ab-test-item"><div class="ab-test-icon" style="background:var(--purple-light);color:var(--purple)"><i class="fas fa-flask"></i></div><div class="ab-test-info"><h4>Product #${t.productId}</h4><p>A: ${t.variantA?.name||'Control'} (${crA}% CR) vs B: ${t.variantB?.name||'Test'} (${crB}% CR)</p></div><span class="status-pill active">${t.status}</span><button class="admin-btn danger sm" onclick="deleteABTest('${t.id}')"><i class="fas fa-trash"></i></button></div>`;
    }).join('');
}
async function deleteABTest(id) {
    const data = await apiCall(`/api/admin/abtests/${id}`, { method: 'DELETE' });
    if (data && data.success) { adminToast('A/B test deleted'); loadABTests(); }
}

// ---- Forecasting ----
async function loadForecasting() {
    const data = await apiCall('/api/admin/forecasting');
    if (!data || !data.success) return;
    const forecasts = data.forecasts;
    $('#forecastGrid').innerHTML = forecasts.map(f => `<div class="forecast-item"><div class="forecast-status ${f.status}"></div><div class="forecast-info"><h4>${f.name}</h4><p>SKU: ${f.sku} · Category: ${f.category} · Current Stock: ${f.currentStock} · Avg Daily: ${f.avgDailySales}</p></div><div class="forecast-metric"><h4 style="color:var(--${f.status==='critical'?'red':f.status==='warning'?'yellow':f.status==='moderate'?'blue':'green'})">${f.daysUntilOOS}</h4><span>days until OOS</span></div></div>`).join('');
}
async function applyDynamicPricing(strategy) {
    if (!confirm(`Apply "${strategy}" pricing strategy? This will adjust product prices.`)) return;
    const data = await apiCall('/api/admin/dynamic-pricing', { method: 'POST', body: JSON.stringify({ strategy }) });
    if (data && data.success) {
        adminToast(`🤖 ${data.message}`);
        addActivity('Dynamic Pricing', `Applied "${strategy}" strategy`, 'orange');
        loadProducts(); loadDashboard(); loadForecasting();
    }
}

// ---- Audit Logs ----
async function loadAudit() {
    const data = await apiCall('/api/admin/audit?limit=200');
    if (!data || !data.success) return;
    const roleLabels = { super_admin:'Super Admin', manager:'Manager', support_agent:'Support' };
    $('#auditBody').innerHTML = data.logs.map(l => `<tr><td style="font-size:.72rem;color:var(--text-muted);white-space:nowrap">${new Date(l.timestamp).toLocaleString()}</td><td style="font-weight:600">${l.username||'System'}</td><td><span class="role-badge ${l.role||''}">${roleLabels[l.role]||l.role||'-'}</span></td><td style="font-weight:500;color:var(--primary)">${l.action}</td><td style="font-size:.72rem;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${(l.details||'').replace(/"/g,'&quot;')}">${l.details||'-'}</td><td style="font-size:.7rem;color:var(--text-muted)">${l.ip||'-'}</td></tr>`).join('');
    $('#auditInfo').textContent = `Showing ${data.logs.length} of ${data.total} entries`;
}

// ---- Security / RBAC ----
async function loadUsers() {
    const data = await apiCall('/api/admin/users');
    if (!data || !data.success) { if ($('#rbacCard')) $('#rbacCard').style.display = 'none'; return; }
    const roleLabels = { super_admin:'Super Admin', manager:'Manager', support_agent:'Support Agent' };
    $('#usersBody').innerHTML = data.users.map(u => `<tr><td style="font-weight:600">${u.displayName}</td><td style="color:var(--text-muted)">${u.username}</td><td><span class="role-badge ${u.role}">${roleLabels[u.role]||u.role}</span></td><td>${u.mfaEnabled?'<span style="color:var(--green)"><i class="fas fa-check-circle"></i> Enabled</span>':'<span style="color:var(--text-muted)">Disabled</span>'}</td><td style="font-size:.72rem;color:var(--text-muted)">${new Date(u.createdAt).toLocaleDateString()}</td><td>${u.username!=='admin'?`<button class="admin-btn danger sm" onclick="deleteUser('${u.id}')"><i class="fas fa-trash"></i></button>`:'-'}</td></tr>`).join('');
}
async function deleteUser(id) {
    if (!confirm('Delete this user?')) return;
    const data = await apiCall(`/api/admin/users/${id}`, { method: 'DELETE' });
    if (data && data.success) { adminToast('User deleted'); loadUsers(); }
}

// ---- Backups ----
async function createBackup() {
    const data = await apiCall('/api/admin/backup', { method: 'POST' });
    if (data && data.success) {
        adminToast(`💾 ${data.message}`);
        addActivity('Backup Created', data.backup, 'green');
        if ($('#pageSecuriy')?.style.display === 'block') loadBackups();
    }
}
async function loadBackups() {
    const data = await apiCall('/api/admin/backups');
    if (!data || !data.success || data.backups.length === 0) { $('#backupList').innerHTML = '<div class="empty-state"><i class="fas fa-database"></i><p>No backups found.</p></div>'; return; }
    $('#backupList').innerHTML = data.backups.map(b => `<div class="backup-item"><div class="backup-item-icon" style="background:var(--blue-light);color:var(--blue)"><i class="fas fa-archive"></i></div><div class="backup-item-info"><h4>${b.name}</h4><p>${new Date(b.date).toLocaleString()}</p></div><button class="admin-btn primary sm" onclick="restoreBackup('${b.name}')"><i class="fas fa-undo"></i> Restore</button></div>`).join('');
}
async function restoreBackup(name) {
    if (!confirm(`Restore from backup "${name}"? Current data will be overwritten.`)) return;
    const data = await apiCall(`/api/admin/restore/${name}`, { method: 'POST' });
    if (data && data.success) { adminToast(`✅ ${data.message}`); loadDashboard(); loadProducts(); }
}

// ---- Webhooks ----
async function loadWebhooks() {
    const data = await apiCall('/api/admin/webhooks');
    if (!data || !data.success || data.webhooks.length === 0) { $('#webhookList').innerHTML = '<div class="empty-state"><i class="fas fa-plug"></i><p>No webhooks configured.</p></div>'; return; }
    $('#webhookList').innerHTML = data.webhooks.map(h => `<div class="webhook-item"><div class="webhook-item-icon" style="background:var(--cyan-light);color:var(--cyan)"><i class="fas fa-plug"></i></div><div class="webhook-item-info"><h4>${h.url}</h4><p>Events: ${h.events.join(', ')} · Secret: ${h.secret.slice(0,8)}...</p></div><span class="status-pill active">Active</span><button class="admin-btn danger sm" onclick="deleteWebhook('${h.id}')"><i class="fas fa-trash"></i></button></div>`).join('');
}
async function deleteWebhook(id) {
    const data = await apiCall(`/api/admin/webhooks/${id}`, { method: 'DELETE' });
    if (data && data.success) { adminToast('Webhook deleted'); loadWebhooks(); }
}

// ==== BANNERS ====
let allBanners = [];
let editingBannerId = null;

async function loadBanners() {
    const data = await apiCall('/api/admin/banners');
    if (data && data.success) {
        allBanners = data.banners;
        renderBannersTable(allBanners);
    }
}

function renderBannersTable(banners) {
    const tbody = document.getElementById('bannersTableBody');
    if (!tbody) return;
    if (!banners.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text-muted)"><i class="fas fa-image" style="font-size:2rem;margin-bottom:10px;display:block"></i>No banners configured yet. Click "+ Add New Banner" to create one.</td></tr>';
        return;
    }
    tbody.innerHTML = banners.map(b => {
        const titleClean = (b.title || '').replace(/<[^>]+>/g, ' ').trim();
        return `<tr style="transition:background 0.2s">
        <td><div style="width:50px;height:50px;border-radius:8px;background:${b.bg};display:flex;align-items:center;justify-content:center;font-size:1.5rem;box-shadow:0 2px 8px rgba(0,0,0,0.1)">${b.emoji || '✨'}</div></td>
        <td><strong style="font-size:0.9rem">${b.tag}</strong><br><small style="color:var(--text-muted);font-size:0.75rem">${titleClean.substring(0, 60)}${titleClean.length > 60 ? '...' : ''}</small></td>
        <td>${b.btn1Text ? `<a href="${b.btn1Link}" target="_blank" style="color:var(--primary);text-decoration:none;font-size:0.8rem"><i class="fas fa-external-link-alt"></i> ${b.btn1Link}</a>` : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td>
            <label style="cursor:pointer;display:flex;align-items:center;gap:8px;">
                <input type="checkbox" ${b.active ? 'checked' : ''} onchange="toggleBanner(${b.id}, this.checked)" style="accent-color:var(--green);width:18px;height:18px;cursor:pointer">
                <span class="status-pill ${b.active ? 'active' : 'pending'}" style="font-size:0.7rem">${b.active ? 'Active' : 'Paused'}</span>
            </label>
        </td>
        <td style="font-size:0.75rem;color:var(--text-muted)">${b.createdAt ? new Date(b.createdAt).toLocaleDateString() : '—'}</td>
        <td>
            <div style="display:flex;gap:6px">
                <button class="admin-btn primary icon-btn" onclick="editBanner(${b.id})" title="Edit"><i class="fas fa-edit"></i></button>
                <button class="admin-btn danger icon-btn" onclick="deleteBanner(${b.id})" title="Delete"><i class="fas fa-trash"></i></button>
            </div>
        </td>
    </tr>`;
    }).join('');
}

function editBanner(id) {
    const b = allBanners.find(x => x.id === id);
    if (!b) return;
    editingBannerId = id;
    // Prefill form
    if ($('#banTag')) $('#banTag').value = b.tag || '';
    if ($('#banTitle')) $('#banTitle').value = b.title || '';
    if ($('#banDesc')) $('#banDesc').value = b.desc || '';
    if ($('#banBtn1Text')) $('#banBtn1Text').value = b.btn1Text || '';
    if ($('#banBtn1Link')) $('#banBtn1Link').value = b.btn1Link || '';
    if ($('#banBtn2Text')) $('#banBtn2Text').value = b.btn2Text || '';
    if ($('#banBtn2Link')) $('#banBtn2Link').value = b.btn2Link || '';
    if ($('#banEmoji')) $('#banEmoji').value = b.emoji || '';
    
    // Reverse-parse background for prefill
    if ($('#banBg')) $('#banBg').value = b.bg || '';
    if (b.bg) {
        if (b.bg.includes('linear-gradient')) {
            $('#banBgType').value = 'linear-gradient';
            const m = b.bg.match(/#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})/g);
            if(m && m.length >= 2){ $('#banColor1').value = m[0]; $('#banColor2').value = m[1]; }
        } else if (b.bg.includes('radial-gradient')) {
            $('#banBgType').value = 'radial-gradient';
            const m = b.bg.match(/#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})/g);
            if(m && m.length >= 2){ $('#banColor1').value = m[0]; $('#banColor2').value = m[1]; }
        } else {
            $('#banBgType').value = 'solid';
            $('#banColor1').value = b.bg;
        }
    }
    
    if ($('#banActive')) $('#banActive').checked = b.active !== false;
    // Show form
    if ($('#bannerFormCard')) {
        $('#bannerFormCard').style.display = 'block';
        const heading = $('#bannerFormCard .card-head h3');
        if (heading) heading.innerHTML = '<i class="fas fa-edit" style="color:var(--primary)"></i> Edit Banner';
    }
    // Scroll to form
    $('#bannerFormCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function toggleBanner(id, active) {
    const data = await apiCall('/api/admin/banners/' + id, {
        method: 'PUT',
        body: JSON.stringify({ active })
    });
    if (data && data.success) {
        adminToast(active ? '✅ Banner activated on storefront!' : '⏸️ Banner paused');
        loadBanners();
    } else {
        adminToast(data?.error || 'Failed to toggle', 'error');
    }
}

async function deleteBanner(id) {
    if (!confirm('Delete this banner permanently? This cannot be undone.')) return;
    const data = await apiCall('/api/admin/banners/' + id, { method: 'DELETE' });
    if (data && data.success) {
        adminToast('🗑️ Banner deleted successfully');
        loadBanners();
    }
}

async function saveBannerForm() {
    // Calculate Background Logic before saving
    let builtBg = '';
    const type = $('#banBgType')?.value || 'linear-gradient';
    const c1 = $('#banColor1')?.value || '#e0f2fe';
    const c2 = $('#banColor2')?.value || '#bae6fd';
    if(type === 'solid') builtBg = c1;
    else if(type === 'linear-gradient') builtBg = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
    else if(type === 'radial-gradient') builtBg = `radial-gradient(circle, ${c1} 0%, ${c2} 100%)`;
    
    const body = {
        tag: $('#banTag')?.value || '',
        title: $('#banTitle')?.value || '',
        desc: $('#banDesc')?.value || '',
        btn1Text: $('#banBtn1Text')?.value || '',
        btn1Link: $('#banBtn1Link')?.value || '#products',
        btn2Text: $('#banBtn2Text')?.value || '',
        btn2Link: $('#banBtn2Link')?.value || '#deals',
        emoji: $('#banEmoji')?.value || '🛍️',
        bg: builtBg || $('#banBg')?.value || 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
        active: $('#banActive')?.checked !== false
    };

    if (!body.tag) { adminToast('Tagline is required', 'error'); return; }
    if (!body.title) { adminToast('Headline is required', 'error'); return; }

    const saveBtn = $('#bannerFormCard .form-actions button') || $('#bannerFormCard button[type="submit"]');
    if (saveBtn) { saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...'; saveBtn.disabled = true; }

    let data;
    if (editingBannerId) {
        // Update existing
        data = await apiCall('/api/admin/banners/' + editingBannerId, { method: 'PUT', body: JSON.stringify(body) });
    } else {
        // Create new
        data = await apiCall('/api/admin/banners', { method: 'POST', body: JSON.stringify(body) });
    }

    if (saveBtn) { saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Banner'; saveBtn.disabled = false; }

    if (data && data.success) {
        adminToast(editingBannerId ? '✅ Banner updated!' : '🎉 New banner created and live on storefront!');
        resetBannerForm();
        loadBanners();
    } else {
        adminToast(data?.error || 'Failed to save banner', 'error');
    }
}

function resetBannerForm() {
    editingBannerId = null;
    if ($('#bannerFormCard')) $('#bannerFormCard').style.display = 'none';
    const heading = $('#bannerFormCard .card-head h3');
    if (heading) heading.innerHTML = '<i class="fas fa-plus-circle" style="color:var(--primary)"></i> Add New Banner';
    if ($('#banTag')) $('#banTag').value = '';
    if ($('#banTitle')) $('#banTitle').value = '';
    if ($('#banDesc')) $('#banDesc').value = '';
    if ($('#banBtn1Text')) $('#banBtn1Text').value = '';
    if ($('#banBtn1Link')) $('#banBtn1Link').value = '';
    if ($('#banBtn2Text')) $('#banBtn2Text').value = '';
    if ($('#banBtn2Link')) $('#banBtn2Link').value = '';
    if ($('#banEmoji')) $('#banEmoji').value = '';
    
    if ($('#banBgType')) $('#banBgType').value = 'linear-gradient';
    if ($('#banColor1')) $('#banColor1').value = '#e0f2fe';
    if ($('#banColor2')) $('#banColor2').value = '#bae6fd';
    if ($('#banBg')) $('#banBg').value = 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)';
    
    if ($('#banActive')) $('#banActive').checked = true;
}

// ==== LAYOUT BUILDER ====
let storeLayout = [];
const layoutLabels = {
    hero: {icon:'fa-image', name:'Hero Banners Slider'},
    categories: {icon:'fa-th-large', name:'Category Bubbles'},
    deals: {icon:'fa-bolt', name:'Today\'s Deals'},
    products: {icon:'fa-box', name:'All Products Grid'},
    vendors: {icon:'fa-handshake', name:'Enterprise Partners'},
    trending: {icon:'fa-fire', name:'Trending Now List'},
    reviews: {icon:'fa-star', name:'Customer Reviews Wall'}
};

async function loadLayout() {
    const data = await apiCall('/api/admin/layout');
    if (data && data.success) {
        storeLayout = data.layout;
        renderLayoutCards();
    }
}

function renderLayoutCards() {
    const cont = $('#layoutContainer');
    if(!cont) return;
    cont.innerHTML = storeLayout.map((id, index) => {
        const info = layoutLabels[id] || {icon:'fa-layer-group', name:id};
        return `<div class="layout-card" style="display:flex;align-items:center;background:var(--bg-card);border:1px solid var(--border);padding:15px;border-radius:10px;box-shadow:0 4px 6px rgba(0,0,0,0.05)">
            <div style="font-size:1.5rem;color:var(--text-muted);width:40px;text-align:center;cursor:grab"><i class="fas fa-grip-vertical"></i></div>
            <div style="width:40px;height:40px;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;border-radius:8px;font-size:1.2rem;margin-right:15px"><i class="fas ${info.icon}"></i></div>
            <div style="flex:1">
                <strong style="font-size:1.1rem">${info.name}</strong>
                <p style="color:var(--text-muted);font-size:0.8rem;margin:0">Position: ${index + 1}</p>
            </div>
            <div style="display:flex;flex-direction:column;gap:5px">
                <button class="admin-btn outline sm" style="padding:5px 10px" onclick="moveLayoutItem(${index}, -1)" ${index === 0 ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
                <button class="admin-btn outline sm" style="padding:5px 10px" onclick="moveLayoutItem(${index}, 1)" ${index === storeLayout.length - 1 ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
            </div>
        </div>`;
    }).join('');
}

function moveLayoutItem(index, direction) {
    if (index + direction < 0 || index + direction >= storeLayout.length) return;
    const temp = storeLayout[index];
    storeLayout[index] = storeLayout[index + direction];
    storeLayout[index + direction] = temp;
    renderLayoutCards();
}

async function saveLayoutManager() {
    const btn = $('#saveLayoutBtn');
    if(btn) { btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving'; btn.disabled = true; }
    const data = await apiCall('/api/admin/layout', { method: 'PUT', body: JSON.stringify({ layout: storeLayout }) });
    if(btn) { btn.innerHTML = '<i class="fas fa-save"></i> Save Layout Live'; btn.disabled = false; }
    
    if (data && data.success) {
        adminToast('✅ Layout updated live on storefront!');
    } else {
        adminToast(data?.error || 'Failed to update', 'error');
    }
}

// ==== GIFT CARDS ====
async function loadGiftCards() {
    const data = await apiCall('/api/admin/giftcards');
    if (data && data.success) renderGiftCardsTable(data.giftcards);
}

function renderGiftCardsTable(cards) {
    const tb = $('#giftCardsTableBody');
    if(!tb) return;
    if(!cards.length) {
        tb.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:2rem;color:var(--text-muted)">No gift cards exist. Click "Generate Gift Card" to create one.</td></tr>';
        return;
    }
    tb.innerHTML = cards.map(c => `
    <tr>
        <td>
            <div style="width:120px;height:70px;background:linear-gradient(135deg, ${c.bg1}, ${c.bg2});border-radius:8px;position:relative;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.1)">
                <div style="position:absolute;top:8px;left:8px;display:flex;align-items:center;gap:5px">
                    <img src="https://www.google.com/s2/favicons?sz=64&domain=${c.providerUrl}" style="width:14px;height:14px;border-radius:50%;background:#fff;padding:2px">
                    <span style="color:${c.textColor};font-size:0.5rem;font-weight:bold">${c.providerName.substring(0,10)}</span>
                </div>
                <div style="position:absolute;bottom:8px;right:8px;color:${c.textColor};font-weight:bold;font-size:0.9rem">$${c.value}</div>
                ${c.badge ? `<div style="position:absolute;top:0;right:0;background:var(--red);color:#fff;font-size:0.4rem;padding:2px 5px;border-bottom-left-radius:5px">${c.badge}</div>` : ''}
            </div>
        </td>
        <td><strong>${c.name}</strong><br><small style="color:var(--text-muted)"><i class="fas fa-globe"></i> ${c.providerUrl}</small></td>
        <td><div style="display:flex;flex-direction:column"><span style="color:var(--text-primary);font-weight:bold">Buy: $${c.price}</span><span style="color:var(--green);font-size:0.8rem">Value: $${c.value}</span></div></td>
        <td>${c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : '<span style="color:var(--green)">No Expiry</span>'}</td>
        <td><button class="admin-btn sm outline" onclick="editGiftCard('${c.id}')"><i class="fas fa-edit"></i> Edit</button> <button class="admin-btn danger sm" onclick="deleteGiftCard('${c.id}')"><i class="fas fa-trash"></i> Delete</button></td>
    </tr>
    `).join('');
}

async function deleteGiftCard(id) {
    if(!confirm('Permanently delete this Gift Card?')) return;
    const data = await apiCall('/api/admin/giftcards/' + id, { method: 'DELETE' });
    if(data && data.success) { adminToast('Gift Card deleted successfully'); loadGiftCards(); }
}

function editGiftCard(id) {
    apiCall('/api/admin/giftcards').then(data => {
        if(!data || !data.success) return;
        const card = data.giftcards.find(x => x.id === id);
        if(!card) return;
        
        $('#gcEditId').value = card.id;
        $('#gcName').value = card.name || '';
        $('#gcProviderUrl').value = card.providerUrl || '';
        $('#gcPrice').value = card.price || '';
        $('#gcValue').value = card.value || '';
        $('#gcExpiry').value = card.expiresAt || '';
        $('#gcBg1').value = card.bg1 || '#0f172a';
        $('#gcBg2').value = card.bg2 || '#334155';
        $('#gcTextColor').value = card.textColor || '#ffffff';
        $('#gcProviderName').value = card.providerName || '';
        $('#gcBadge').value = card.badge || '';
        
        $('#gcSubmitBtn').innerHTML = '<i class="fas fa-save"></i> Save Changes';
        
        $('#giftCardFormCard').style.display = 'block';
        $('#giftCardFormCard').scrollIntoView({ behavior: 'smooth' });
    });
}

// ==== OMNICHANNEL POS ====
let posCart = [];
function initPOS() {
    $('#posScannerInput').value = '';
    $('#posScannerInput').focus();
    renderPosCatalog();
    renderPosCart();
}
function renderPosCatalog() {
    const quick = allProducts.filter(p => p.stock > 0).slice(0, 12);
    $('#posQuickCatalog').innerHTML = quick.map(p => `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:10px;text-align:center;cursor:pointer;transition:transform 0.2s" onclick="addPosItem(${p.id})" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
            <div style="font-size:2rem;margin-bottom:5px">${p.emoji||'📦'}</div>
            <div style="font-size:0.75rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${p.name}">${p.name}</div>
            <div style="color:var(--primary);font-size:0.8rem">${formatPrice(p.price)}</div>
        </div>
    `).join('');
}
function addPosItem(id) {
    const product = allProducts.find(p => p.id === id);
    if (!product) { adminToast('Product not found', 'error'); return; }
    if (product.stock <= 0) { adminToast('Out of stock!', 'error'); return; }
    
    const ex = posCart.find(c => c.id === id);
    if (ex) ex.qty++; else posCart.push({ ...product, qty: 1 });
    renderPosCart();
    $('#posScannerInput').value = '';
    $('#posScannerInput').focus();
    
    // Quick success animation
    const audio = new Audio('data:audio/wav;base64,UklGRlIAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YTEAAAAA/wD/AP8A/wD/AP8A');
    audio.play().catch(e=>{});
}
function renderPosCart() {
    const wrap = $('#posCartItems');
    if (!posCart.length) {
        wrap.innerHTML = `<div class="empty-state" style="padding:2rem 0; font-size:0.8rem;"><i class="fas fa-shopping-basket"></i><p>Scan items to begin sale</p></div>`;
        $('#posSubtotal').textContent = '$0.00'; $('#posTax').textContent = '$0.00'; $('#posTotal').textContent = '$0.00';
        return;
    }
    
    wrap.innerHTML = posCart.map((c, i) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border-bottom:1px solid var(--border)">
            <div style="flex:1">
                <div style="font-size:0.85rem;font-weight:600">${c.name}</div>
                <div style="font-size:0.75rem;color:var(--text-muted)">${formatPrice(c.price)} x ${c.qty}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
                <div style="font-weight:bold">${formatPrice(c.price * c.qty)}</div>
                <button class="btn btn-sm btn-outline" style="padding:2px 8px;border-color:var(--red);color:var(--red)" onclick="posCart.splice(${i},1);renderPosCart()"><i class="fas fa-times"></i></button>
            </div>
        </div>
    `).join('');
    
    const sub = posCart.reduce((sum, c) => sum + (c.price * c.qty), 0);
    const tax = sub * 0.08;
    const total = sub + tax;
    $('#posSubtotal').textContent = formatPrice(sub);
    $('#posTax').textContent = formatPrice(tax);
    $('#posTotal').textContent = formatPrice(total);
}

// ---- 2FA ----
let mfaTempSecret = null;
async function setup2FA() {
    const data = await apiCall('/api/admin/mfa/setup', { method: 'POST' });
    if (data && data.success) {
        mfaTempSecret = data.secret;
        $('#mfaQRImage').src = data.qrCode;
        $('#mfaSecretKey').textContent = data.secret;
        $('#mfaSetupArea').style.display = 'block';
    }
}
async function verify2FA() {
    const code = $('#mfaVerifyCode').value;
    if (!code || code.length !== 6) { adminToast('Enter 6-digit code', 'error'); return; }
    const data = await apiCall('/api/admin/mfa/enable', { method: 'POST', body: JSON.stringify({ secret: mfaTempSecret, totpCode: code }) });
    if (data && data.success) {
        adminToast('🔐 2FA enabled successfully!');
        $('#mfaSetupArea').style.display = 'none';
        $('#mfaStatusTag').textContent = 'Enabled';
        $('#mfaStatusTag').className = 'setting-tag green';
    } else adminToast(data?.error || '2FA verification failed', 'error');
}

// ---- Command Palette ----
function openCmdPalette() { $('#cmdPalette').classList.add('open'); $('#cmdInput').value = ''; $('#cmdInput').focus(); filterCmdResults(''); }
function closeCmdPalette() { $('#cmdPalette').classList.remove('open'); }
function filterCmdResults(q) {
    const items = $$('#cmdResults .cmd-item');
    items.forEach(item => {
        const text = item.querySelector('span').textContent.toLowerCase();
        item.style.display = text.includes(q.toLowerCase()) ? 'flex' : 'none';
    });
}
function executeCmdAction(action) {
    closeCmdPalette();
    if (action.startsWith('nav:')) showPage(action.replace('nav:', ''));
    else if (action === 'backup:create') createBackup();
    else if (action === 'chatbot:open') openChatbot();
}

// ---- AI Chatbot ----
function openChatbot() { $('#chatbotOverlay').classList.add('open'); }
function closeChatbot() { $('#chatbotOverlay').classList.remove('open'); }
async function sendChatMessage(query) {
    const msgs = $('#chatbotMessages');
    msgs.innerHTML += `<div class="chat-msg user"><div class="chat-msg-avatar"><i class="fas fa-user"></i></div><div class="chat-msg-content"><p>${query}</p></div></div>`;
    msgs.innerHTML += `<div class="chat-msg bot" id="chatLoading"><div class="chat-msg-avatar"><i class="fas fa-robot"></i></div><div class="chat-msg-content"><p><i class="fas fa-spinner fa-spin"></i> Analyzing...</p></div></div>`;
    msgs.scrollTop = msgs.scrollHeight;
    const data = await apiCall('/api/admin/chatbot', { method: 'POST', body: JSON.stringify({ query }) });
    const loading = $('#chatLoading'); if (loading) loading.remove();
    if (data && data.success) {
        let formattedAnswer = (data.answer || '').replace(/#(PRODUCT_)?(\d+)#/g, (match, prefix, idStr) => {
            const pid = parseInt(idStr);
            const p = allProducts.find(x => x.id === pid) || (data.products || []).find(x => x.id === pid);
            if (!p) return `<strong style="color:var(--primary)">#${pid}</strong>`;
            return `<a href="#" onclick="editProduct(${pid}); closeChatbot(); return false;" style="background:var(--primary-light);color:var(--primary);text-decoration:none;padding:2px 6px;border-radius:4px;font-weight:600">${p.name}</a>`;
        });
        let html = `<p>${formattedAnswer}</p>`;
        if (data.products && data.products.length > 0) {
            html += '<div style="margin-top:8px;font-size:.72rem">';
            data.products.slice(0, 5).forEach(p => {
                html += `<div style="padding:6px;margin:4px 0;background:var(--bg-card);border:1px solid var(--border);border-radius:6px;display:flex;justify-content:space-between"><span style="font-weight:600">${p.name}</span><span style="color:var(--primary)">${formatPrice(p.price)} · Stock: ${p.stock}</span></div>`;
            });
            if (data.products.length > 5) html += `<p style="color:var(--text-muted);margin-top:4px">...and ${data.products.length - 5} more</p>`;
            html += '</div>';
        }
        msgs.innerHTML += `<div class="chat-msg bot"><div class="chat-msg-avatar"><i class="fas fa-robot"></i></div><div class="chat-msg-content">${html}</div></div>`;
    }
    msgs.scrollTop = msgs.scrollHeight;
}

// ================================
// INIT
// ================================
document.addEventListener('DOMContentLoaded', async () => {
    updateClock(); setInterval(updateClock, 1000);
    // Verify existing session
    if (adminToken) {
        const valid = await verifyToken();
        if (valid) {
            $('#loginScreen').style.display = 'none'; $('#adminApp').style.display = 'flex';
            updateUserUI(); loadDashboard(); loadSettings();
        } else { adminToken = null; sessionStorage.removeItem('se_admin_token'); }
    }

    // Currency Toggle
    const curBtn = $('#currencyToggle');
    if (curBtn) {
        const updateCurBtn = () => { curBtn.innerHTML = adminCurrency === 'USD' ? '<i class="fas fa-dollar-sign"></i> <span>USD</span>' : '<i class="fas fa-money-bill-wave"></i> <span>PKR</span>'; const pl = $('#lblPrice'); const ol = $('#lblOldPrice'); if(pl)pl.textContent=`Price (${adminCurrency}) *`; if(ol)ol.textContent=`Old Price (${adminCurrency})`; };
        updateCurBtn();
        curBtn.addEventListener('click', () => {
            adminCurrency = adminCurrency === 'USD' ? 'PKR' : 'USD';
            localStorage.setItem('se_admin_currency', adminCurrency); updateCurBtn();
            const pv=parseFloat($('#fPrice').value);const ov=parseFloat($('#fOld').value);
            if(!isNaN(pv))$('#fPrice').value=adminCurrency==='PKR'?Math.round(pv*EXCHANGE_RATE):(pv/EXCHANGE_RATE).toFixed(2);
            if(!isNaN(ov))$('#fOld').value=adminCurrency==='PKR'?Math.round(ov*EXCHANGE_RATE):(ov/EXCHANGE_RATE).toFixed(2);
            if($('#pageDashboard').style.display==='block')loadDashboard();
            if($('#pageProducts').style.display==='block')renderProductsTable(allProducts);
            if($('#pageAnalytics').style.display==='block')loadAnalytics();
        });
    }

    // Login
    $('#loginForm').addEventListener('submit', e => { e.preventDefault(); login($('#loginUsername').value, $('#loginPassword').value, $('#loginTOTP')?.value); });
    $('#togglePw').addEventListener('click', () => { const inp=$('#loginPassword'); inp.type=inp.type==='password'?'text':'password'; $('#togglePw i').className=inp.type==='text'?'fas fa-eye-slash':'fas fa-eye'; });
    $('#logoutBtn').addEventListener('click', e => { e.preventDefault(); logout(); });

    // Nav
    $$('.nav-item[data-page]').forEach(item => { item.addEventListener('click', e => { e.preventDefault(); showPage(item.dataset.page); $('#sidebar').classList.remove('open'); }); });
    $('#menuToggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

    // Product search
    $('#prodSearch').addEventListener('input', e => { const q = e.target.value.toLowerCase(); renderProductsTable(allProducts.filter(p => p.name.toLowerCase().includes(q) || p.cat.includes(q) || (p.sku||'').toLowerCase().includes(q))); });

    // Image upload
    const uploadArea = $('#uploadArea'); const fileInput = $('#fImage');
    uploadArea.addEventListener('click', () => fileInput.click());
    uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.style.borderColor = 'var(--primary)'; });
    uploadArea.addEventListener('dragleave', () => { uploadArea.style.borderColor = ''; });
    uploadArea.addEventListener('drop', e => { e.preventDefault(); uploadArea.style.borderColor = ''; if (e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; previewImage(e.dataTransfer.files[0]); } });
    fileInput.addEventListener('change', () => { if (fileInput.files.length) previewImage(fileInput.files[0]); });
    function previewImage(file) { const r = new FileReader(); r.onload = e => { $('#imagePreview').src = e.target.result; $('#imagePreview').style.display = 'block'; $('#uploadPlaceholder').style.display = 'none'; }; r.readAsDataURL(file); }

    // Colors & Sizes
    $('#addColorBtn').addEventListener('click', () => { const c=$('#colorInput').value; if(!editColors.includes(c)){editColors.push(c);renderColorTags();} });
    $('#addSizeBtn').addEventListener('click', () => { const s=$('#sizeInput').value.trim(); if(s&&!editSizes.includes(s)){editSizes.push(s);$('#sizeInput').value='';renderSizeTags();} });
    $('#previewUrlBtn').addEventListener('click', () => { const url=$('#fImageUrl').value.trim(); if(!url){adminToast('Enter URL','error');return;} const p=$('#urlPreview');p.src=url;p.style.display='block';p.onerror=()=>{p.style.display='none';adminToast('Could not load image','error');}; });

    // Image 2/3 live preview on blur
    ['fImage2Url','fImage3Url'].forEach(fid => {
        const el = $('#'+fid);
        if(el) el.addEventListener('blur', () => {
            const url = el.value.trim();
            const pId = fid === 'fImage2Url' ? 'img2Preview' : 'img3Preview';
            const prev = $('#'+pId);
            if(url && prev) { prev.src = url; prev.style.display = 'block'; prev.onerror = () => { prev.style.display='none'; }; }
            else if(prev) { prev.style.display = 'none'; }
        });
    });

    // AI Generate button
    $('#aiGenBtn')?.addEventListener('click', aiGenerateDescription);

    // Submit product
    $('#productForm').addEventListener('submit', async e => {
        e.preventDefault(); const formData = new FormData();
        formData.append('name',$('#fName').value);formData.append('cat',$('#fCat').value);formData.append('desc',$('#fDesc').value);
        let rawPrice=parseFloat($('#fPrice').value)||0;let rawOld=$('#fOld').value?parseFloat($('#fOld').value):'';
        if(adminCurrency==='PKR'){rawPrice=rawPrice/EXCHANGE_RATE;if(rawOld!=='')rawOld=rawOld/EXCHANGE_RATE;}
        formData.append('price',rawPrice);formData.append('old',rawOld);formData.append('stock',$('#fStock').value);formData.append('badge',$('#fBadge').value);
        formData.append('rating',$('#fRating').value);formData.append('revs',$('#fRevs').value);formData.append('emoji',$('#fEmoji').value);formData.append('sku',$('#fSku').value);
        formData.append('colors',JSON.stringify(editColors));formData.append('sizes',JSON.stringify(editSizes));
        if($('#fImage').files.length)formData.append('image',$('#fImage').files[0]);
        else if($('#fImageUrl').value.trim())formData.append('image',$('#fImageUrl').value.trim());
        // Multi-image gallery
        if($('#fImage2Url').value.trim()) formData.append('image2', $('#fImage2Url').value.trim());
        if($('#fImage3Url').value.trim()) formData.append('image3', $('#fImage3Url').value.trim());
        if($('#fVideoUrl').value.trim()) formData.append('video', $('#fVideoUrl').value.trim());
        await submitProduct(formData,!!$('#editId').value);
    });

    // Delete confirm
    $('#confirmDelete').addEventListener('click', async () => { if(!deleteId)return; const data=await apiCall(`/api/admin/products/${deleteId}`,{method:'DELETE'}); if(data&&data.success){adminToast('Product deleted');addActivity('Product Deleted','Removed from inventory','red');closeDeleteModal();loadProducts();loadDashboard();}else adminToast(data?.error||'Delete failed','error'); });
    $('#maintenanceToggle').addEventListener('change', e => toggleMaintenance(e.target.checked));
    $('#saveGeminiBtn')?.addEventListener('click', async () => {
        const key = $('#geminiApiKey').value.trim();
        const data = await apiCall('/api/admin/settings', { method: 'PUT', body: JSON.stringify({ geminiApiKey: key }) });
        if (data && data.success) { adminToast('✨ Gemini API Key saved!', 'success'); addActivity('Settings Updated', 'Gemini API Key saved', 'green'); }
    });

    // Promotions
    $('#addPromoBtn')?.addEventListener('click', () => $('#promoFormCard').style.display = 'block');
    $('#savePromoBtn')?.addEventListener('click', async () => {
        const data = await apiCall('/api/admin/promotions', { method: 'POST', body: JSON.stringify({ name: $('#promoName').value, discountType: $('#promoType').value, discountValue: $('#promoValue').value, minTotal: $('#promoMin').value, freeShipping: $('#promoFreeShip')?.checked, expiresAt: $('#promoExpiry').value, rules: $('#promoRules').value }) });
        if (data && data.success) { adminToast('🎉 Promotion created!'); $('#promoFormCard').style.display = 'none'; loadPromotions(); }
    });

    // A/B Tests
    $('#addABTestBtn')?.addEventListener('click', () => $('#abTestFormCard').style.display = 'block');
    $('#saveABTestBtn')?.addEventListener('click', async () => {
        const data = await apiCall('/api/admin/abtests', { method: 'POST', body: JSON.stringify({ productId: $('#abProductId').value, variantA: { name: $('#abVariantA').value }, variantB: { name: $('#abVariantB').value } }) });
        if (data && data.success) { adminToast('🧪 A/B test created!'); $('#abTestFormCard').style.display = 'none'; loadABTests(); }
    });

    // Forecasting
    $('#dynamicPricingBtn')?.addEventListener('click', () => { const card = $('#dynamicPricingCard'); card.style.display = card.style.display === 'none' ? 'block' : 'none'; });

    // Security
    $('#setup2FABtn')?.addEventListener('click', setup2FA);
    $('#verify2FABtn')?.addEventListener('click', verify2FA);
    $('#addUserBtn')?.addEventListener('click', () => $('#addUserForm').style.display = 'block');
    $('#saveUserBtn')?.addEventListener('click', async () => {
        const data = await apiCall('/api/admin/users', { method: 'POST', body: JSON.stringify({ displayName: $('#newUserName').value, username: $('#newUserUsername').value, password: $('#newUserPassword').value, role: $('#newUserRole').value }) });
        if (data && data.success) { adminToast('👤 User created!'); $('#addUserForm').style.display = 'none'; loadUsers(); }
        else adminToast(data?.error || 'Failed', 'error');
    });

    // Webhooks
    $('#addWebhookBtn')?.addEventListener('click', () => $('#webhookFormCard').style.display = 'block');
    $('#saveWebhookBtn')?.addEventListener('click', async () => {
        const events = []; $$('.webhook-events-grid input:checked').forEach(cb => events.push(cb.value));
        const data = await apiCall('/api/admin/webhooks', { method: 'POST', body: JSON.stringify({ url: $('#webhookUrl').value, events }) });
        if (data && data.success) { adminToast('🔗 Webhook registered!'); $('#webhookFormCard').style.display = 'none'; loadWebhooks(); }
    });

    // ---- Banners ----
    $('#addBannerBtn')?.addEventListener('click', () => {
        editingBannerId = null;
        resetBannerForm();
        $('#bannerFormCard').style.display = 'block';
        const heading = $('#bannerFormCard .card-head h3');
        if (heading) heading.innerHTML = '<i class="fas fa-plus-circle" style="color:var(--primary)"></i> Add New Banner';
        $('#banTag')?.focus();
        $('#bannerFormCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#bannerForm')?.addEventListener('submit', e => {
        e.preventDefault();
        saveBannerForm();
    });
    $('#banBgType')?.addEventListener('change', e => {
        const c2 = $('#banColor2');
        if(c2) c2.style.display = e.target.value === 'solid' ? 'none' : 'block';
    });

    // ---- Layout ----
    $('#saveLayoutBtn')?.addEventListener('click', saveLayoutManager);

    // ---- Gift Cards ----
    $('#addGiftCardBtn')?.addEventListener('click', () => {
        $('#gcEditId').value = '';
        $('#gcSubmitBtn').innerHTML = '<i class="fas fa-magic"></i> Generate Digital Card';
        $('#giftCardForm').reset();
        $('#giftCardFormCard').style.display='block';
        $('#giftCardFormCard').scrollIntoView({ behavior: 'smooth' });
    });
    $('#giftCardForm')?.addEventListener('submit', async(e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...'; btn.disabled = true;
        
        const body = {
            name: $('#gcName').value, providerUrl: $('#gcProviderUrl').value, 
            price: $('#gcPrice').value, value: $('#gcValue').value || $('#gcPrice').value,
            expiresAt: $('#gcExpiry').value, bg1: $('#gcBg1').value, bg2: $('#gcBg2').value,
            textColor: $('#gcTextColor').value, providerName: $('#gcProviderName').value, badge: $('#gcBadge').value
        };
        const editId = $('#gcEditId').value;
        const method = editId ? 'PUT' : 'POST';
        const url = editId ? `/api/admin/giftcards/${editId}` : '/api/admin/giftcards';
        
        const data = await apiCall(url, { method, body: JSON.stringify(body) });
        btn.innerHTML = editId ? '<i class="fas fa-save"></i> Save Changes' : '<i class="fas fa-magic"></i> Generate Digital Card'; btn.disabled = false;
        
        if(data && data.success) {
            adminToast(editId ? '🎁 Gift Card updated successfully!' : '🎁 Digital Gift Card generated active!');
            $('#giftCardForm').reset();
            $('#gcEditId').value = '';
            $('#giftCardFormCard').style.display='none';
            loadGiftCards();
        } else {
            adminToast(data?.error || 'Failed to save card', 'error');
        }
    });

    // ---- POS Events ----
    $('#posScannerInput')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            const v = e.target.value.trim().toLowerCase();
            if (!v) return;
            const p = allProducts.find(x => (x.sku || '').toLowerCase() === v || x.id.toString() === v || x.name.toLowerCase().includes(v));
            if (p) addPosItem(p.id);
            else adminToast('Product not found in catalog', 'error');
            e.target.value = '';
        }
    });
    $('#posClearBtn')?.addEventListener('click', () => { if (confirm('Clear current order?')) { posCart = []; renderPosCart(); } });
    $('#posCheckoutBtn')?.addEventListener('click', async () => {
        if (!posCart.length) { adminToast('Cart is empty', 'error'); return; }
        const btn = $('#posCheckoutBtn'); btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        await new Promise(r => setTimeout(r, 1000));
        adminToast('💳 Payment Accepted! Printing Receipt...');
        addActivity('POS Sale completed', `Order Total: ${$('#posTotal').textContent}`, 'green');
        posCart = []; renderPosCart();
        btn.innerHTML = '<i class="fas fa-credit-card"></i> Pay & Print Receipt';
    });

    // Audit search
    $('#auditSearch')?.addEventListener('input', e => {
        const q = e.target.value.toLowerCase();
        $$('#auditBody tr').forEach(row => { row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    });

    // Print barcode
    $('#printBarcode')?.addEventListener('click', () => { const w = window.open('', '_blank'); w.document.write(`<html><body style="text-align:center;padding:40px">${$('#barcodeDisplay').innerHTML}</body></html>`); w.document.close(); w.print(); });

    // Command Palette
    $('#cmdKBtn')?.addEventListener('click', openCmdPalette);
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); openCmdPalette(); }
        if (e.key === 'Escape') { closeCmdPalette(); closeDeleteModal(); closeBarcodeModal(); closeChatbot(); }
    });
    $('#cmdInput')?.addEventListener('input', e => filterCmdResults(e.target.value));
    $('#cmdInput')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') { const active = $('#cmdResults .cmd-item:not([style*="display: none"])'); if (active) executeCmdAction(active.dataset.action); }
    });
    $$('#cmdResults .cmd-item').forEach(item => { item.addEventListener('click', () => executeCmdAction(item.dataset.action)); });
    $('#cmdPalette').addEventListener('click', e => { if (e.target === $('#cmdPalette')) closeCmdPalette(); });

    // Chatbot
    $('#openChatbot')?.addEventListener('click', e => { e.preventDefault(); openChatbot(); });
    $('#chatbotClose')?.addEventListener('click', closeChatbot);
    $('#chatbotSend')?.addEventListener('click', () => { const v=$('#chatbotInput').value.trim(); if(v){sendChatMessage(v);$('#chatbotInput').value='';} });
    $('#chatbotInput')?.addEventListener('keydown', e => { if(e.key==='Enter'){const v=$('#chatbotInput').value.trim();if(v){sendChatMessage(v);$('#chatbotInput').value='';}} });
    $$('.chat-suggest-btn').forEach(btn => { btn.addEventListener('click', () => { sendChatMessage(btn.dataset.query); }); });

    // Refresh live count
    setInterval(async () => { if(adminToken){const d=await apiCall('/api/admin/stats');if(d&&d.success)$('#liveCount').textContent=d.stats.liveClients||0;} }, 10000);

    // Shake animation
    const style = document.createElement('style');
    style.textContent = `@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`;
    document.head.appendChild(style);
});
