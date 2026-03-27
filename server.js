// ================================
// ShopEase — Enterprise Backend Server v3
// Full Enterprise SaaS Platform
// ================================
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const crypto = require('crypto');
const CryptoJS = require('crypto-js');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const PORT = 3000;

// ---- Security Config ----
const SECRET_KEY = crypto.randomBytes(32).toString('hex');
const ENCRYPT_KEY = 'ShopEase_Secure_Key_2026!';
const activeSessions = new Map();

// ---- File Paths ----
const PRODUCTS_FILE = path.join(__dirname, 'products.json'); // Renamed DATA_FILE to PRODUCTS_FILE for consistency with diff
const SETTINGS_FILE = path.join(__dirname, 'settings.json');
const USERS_FILE = path.join(__dirname, 'users.json');
const AUDIT_FILE = path.join(__dirname, 'audit.json');
const BACKUPS_DIR = path.join(__dirname, 'backups');
const PROMOTIONS_FILE = path.join(__dirname, 'promotions.json');
const ABTESTS_FILE = path.join(__dirname, 'abtests.json');
const WEBHOOKS_FILE = path.join(__dirname, 'webhooks.json');
const SALES_FILE = path.join(__dirname, 'sales.json');
const BANNERS_FILE = path.join(__dirname, 'banners.json');
const GIFTCARDS_FILE = path.join(__dirname, 'giftcards.json'); // New

// Ensure dirs
if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });

// ---- File I/O Helpers ----
function loadJSON(file, defaultData) {
    try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { }
    return defaultData;
}
function saveJSON(file, data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }

// ---- Store Config ----
function loadSettings() { return loadJSON(SETTINGS_FILE, { maintenance: false }); }
function saveSettings(s) { saveJSON(SETTINGS_FILE, s); }

// ---- Products ----
function loadProducts() { return loadJSON(PRODUCTS_FILE, []); }
function saveProducts(p) { saveJSON(PRODUCTS_FILE, p); }

// ---- Banners ----
function loadBanners() { return loadJSON(BANNERS_FILE, []); }
function saveBanners(b) { saveJSON(BANNERS_FILE, b); }

// ---- Gift Cards ----
function loadGiftCards() { return loadJSON(GIFTCARDS_FILE, []); }
function saveGiftCards(g) { saveJSON(GIFTCARDS_FILE, g); }

// ---- Users & RBAC ----
const ROLES = {
    super_admin: { level: 100, label: 'Super Admin', permissions: ['*'] },
    manager: { level: 50, label: 'Manager', permissions: ['products.read', 'products.write', 'analytics.read', 'settings.read', 'audit.read', 'promotions.read', 'promotions.write'] },
    support_agent: { level: 10, label: 'Support Agent', permissions: ['products.read', 'analytics.read'] }
};

function initUsers() {
    if (!fs.existsSync(USERS_FILE)) {
        const defaultUsers = [
            { id: 'usr_001', username: 'admin', password: CryptoJS.SHA256('0000000000').toString(), role: 'super_admin', displayName: 'Super Administrator', mfaEnabled: false, mfaSecret: null, createdAt: new Date().toISOString() },
            { id: 'usr_002', username: 'manager', password: CryptoJS.SHA256('manager123').toString(), role: 'manager', displayName: 'Store Manager', mfaEnabled: false, mfaSecret: null, createdAt: new Date().toISOString() },
            { id: 'usr_003', username: 'support', password: CryptoJS.SHA256('support123').toString(), role: 'support_agent', displayName: 'Support Agent', mfaEnabled: false, mfaSecret: null, createdAt: new Date().toISOString() }
        ];
        saveJSON(USERS_FILE, defaultUsers);
    }
}
initUsers();

function loadUsers() { return loadJSON(USERS_FILE, []); }
function saveUsers(u) { saveJSON(USERS_FILE, u); }

// ---- Audit Logging ----
function addAudit(userId, username, role, action, details, ip) {
    const logs = loadJSON(AUDIT_FILE, []);
    logs.unshift({
        id: uuidv4(),
        userId, username, role, action, details,
        ip: ip || 'N/A',
        timestamp: new Date().toISOString()
    });
    // Keep last 1000 entries
    if (logs.length > 1000) logs.length = 1000;
    saveJSON(AUDIT_FILE, logs);
}

// ---- SSE Clients ----
let sseClients = [];
function broadcastUpdate(type, data) {
    const msg = JSON.stringify({ type, data, timestamp: Date.now() });
    sseClients = sseClients.filter(res => {
        try { res.write(`data: ${msg}\n\n`); return true; }
        catch { return false; }
    });
}

// ---- Middleware ----
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Disabled rate limiters for local development to prevent "Too many requests" errors
// const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 2000, message: { error: 'Too many requests.' } });
// const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, message: { error: 'Too many login attempts.' } });
// app.use('/api/', apiLimiter);
// app.use('/api/admin/login', authLimiter);

// Maintenance middleware
app.use((req, res, next) => {
    const settings = loadSettings();
    if (req.path.startsWith('/admin') || req.path.startsWith('/api/') || req.path === '/maintenance.html') return next();
    if (req.path.match(/\.(css|js|woff|woff2|ttf|ico|png|jpg|svg|webp)$/)) return next();
    if (settings.maintenance) return res.sendFile(path.join(__dirname, 'maintenance.html'));
    next();
});

// Static files
app.use(express.static(path.join(__dirname), {
    setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('X-XSS-Protection', '1; mode=block');
    }
}));

// Image uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, __dirname),
    filename: (req, file, cb) => cb(null, `prod_${Date.now()}_${Math.random().toString(36).slice(2,8)}${path.extname(file.originalname)}`)
});
const upload = multer({
    storage, limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (/jpeg|jpg|png|gif|webp|svg/.test(path.extname(file.originalname).toLowerCase())) cb(null, true);
        else cb(new Error('Only image files'));
    }
});

// ---- Helpers ----
function encrypt(data) { return CryptoJS.AES.encrypt(JSON.stringify(data), ENCRYPT_KEY).toString(); }
function sanitize(str) { return typeof str !== 'string' ? str : str.replace(/[<>]/g, '').trim(); }
function generateToken() { return crypto.randomBytes(48).toString('hex'); }

// ---- Auth Middleware ----
function authMiddleware(req, res, next) {
    const token = req.headers['x-admin-token'];
    if (!token || !activeSessions.has(token)) return res.status(401).json({ error: 'Unauthorized.' });
    const session = activeSessions.get(token);
    if (Date.now() - session.created > 24 * 60 * 60 * 1000) {
        activeSessions.delete(token);
        return res.status(401).json({ error: 'Session expired.' });
    }
    req.adminUser = session.user;
    req.adminRole = session.user.role;
    next();
}

function requirePermission(...perms) {
    return (req, res, next) => {
        const role = ROLES[req.adminRole];
        if (!role) return res.status(403).json({ error: 'Invalid role.' });
        if (role.permissions.includes('*')) return next();
        const hasAll = perms.every(p => role.permissions.includes(p));
        if (!hasAll) return res.status(403).json({ error: `Insufficient permissions. Required: ${perms.join(', ')}` });
        next();
    };
}

// ================================
// SSE
// ================================
app.get('/api/live', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
    sseClients.push(res);
    req.on('close', () => { sseClients = sseClients.filter(c => c !== res); });
});

// ================================
// PUBLIC API (Encrypted)
// ================================
app.get('/api/products', (req, res) => {
    res.json({ data: encrypt(loadProducts()), timestamp: Date.now() });
});
app.get('/api/products/:id', (req, res) => {
    const p = loadProducts().find(x => x.id === parseInt(req.params.id));
    if (!p) return res.status(404).json({ error: 'Not found' });
    res.json({ data: encrypt(p), timestamp: Date.now() });
});

// Banners (Encryption on arrays)
app.get('/api/banners', (req, res) => {
    const activeBanners = loadBanners().filter(b => b.active);
    res.json({ data: encrypt(activeBanners), timestamp: Date.now() });
});

// ================================
// AUTH — Multi-User + 2FA
// ================================
app.post('/api/admin/login', (req, res) => {
    const { username, password, totpCode } = req.body;
    const users = loadUsers();
    // Support legacy single-password login
    const loginUsername = username || 'admin';
    const loginPassword = password || '';
    const hashedInput = CryptoJS.SHA256(loginPassword).toString();
    const user = users.find(u => u.username === loginUsername && u.password === hashedInput);
    if (!user) {
        addAudit(null, loginUsername, null, 'LOGIN_FAILED', `Failed login attempt for "${loginUsername}"`, req.ip);
        return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
    // Check 2FA if enabled
    if (user.mfaEnabled && user.mfaSecret) {
        if (!totpCode) {
            return res.json({ success: false, mfaRequired: true, message: 'Please enter your 2FA code' });
        }
        const verified = speakeasy.totp.verify({ secret: user.mfaSecret, encoding: 'base32', token: totpCode, window: 1 });
        if (!verified) {
            addAudit(user.id, user.username, user.role, 'MFA_FAILED', '2FA verification failed', req.ip);
            return res.status(401).json({ success: false, error: 'Invalid 2FA code' });
        }
    }
    const token = generateToken();
    activeSessions.set(token, { created: Date.now(), user: { id: user.id, username: user.username, role: user.role, displayName: user.displayName } });
    addAudit(user.id, user.username, user.role, 'LOGIN', 'Admin login successful', req.ip);
    console.log(`[AUTH] ${user.displayName} (${ROLES[user.role]?.label}) logged in. Sessions: ${activeSessions.size}`);
    res.json({ success: true, token, user: { id: user.id, username: user.username, role: user.role, displayName: user.displayName, mfaEnabled: user.mfaEnabled }, permissions: ROLES[user.role]?.permissions || [] });
});

app.post('/api/admin/logout', authMiddleware, (req, res) => {
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'LOGOUT', 'Admin logout', req.ip);
    activeSessions.delete(req.headers['x-admin-token']);
    res.json({ success: true });
});

app.get('/api/admin/verify', authMiddleware, (req, res) => {
    res.json({ success: true, user: req.adminUser, permissions: ROLES[req.adminRole]?.permissions || [] });
});

// ================================
// 2FA MANAGEMENT
// ================================
app.post('/api/admin/mfa/setup', authMiddleware, (req, res) => {
    const secret = speakeasy.generateSecret({ name: `ShopEase (${req.adminUser.username})`, issuer: 'ShopEase' });
    QRCode.toDataURL(secret.otpauth_url, (err, qrDataUrl) => {
        if (err) return res.status(500).json({ error: 'QR generation failed' });
        res.json({ success: true, secret: secret.base32, qrCode: qrDataUrl });
    });
});

app.post('/api/admin/mfa/enable', authMiddleware, (req, res) => {
    const { secret, totpCode } = req.body;
    const verified = speakeasy.totp.verify({ secret, encoding: 'base32', token: totpCode, window: 1 });
    if (!verified) return res.status(400).json({ error: 'Invalid verification code' });
    const users = loadUsers();
    const idx = users.findIndex(u => u.id === req.adminUser.id);
    if (idx === -1) return res.status(404).json({ error: 'User not found' });
    users[idx].mfaEnabled = true;
    users[idx].mfaSecret = secret;
    saveUsers(users);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'MFA_ENABLED', '2FA authentication enabled', req.ip);
    res.json({ success: true, message: '2FA enabled successfully' });
});

app.post('/api/admin/mfa/disable', authMiddleware, requirePermission('*'), (req, res) => {
    const users = loadUsers();
    const targetId = req.body.userId || req.adminUser.id;
    const idx = users.findIndex(u => u.id === targetId);
    if (idx === -1) return res.status(404).json({ error: 'User not found' });
    users[idx].mfaEnabled = false;
    users[idx].mfaSecret = null;
    saveUsers(users);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'MFA_DISABLED', `2FA disabled for ${users[idx].username}`, req.ip);
    res.json({ success: true, message: '2FA disabled' });
});

// ================================
// RBAC — User Management
// ================================
app.get('/api/admin/users', authMiddleware, requirePermission('*'), (req, res) => {
    const users = loadUsers().map(u => ({ id: u.id, username: u.username, role: u.role, displayName: u.displayName, mfaEnabled: u.mfaEnabled, createdAt: u.createdAt }));
    res.json({ success: true, users, roles: ROLES });
});

app.post('/api/admin/users', authMiddleware, requirePermission('*'), (req, res) => {
    const { username, password, role, displayName } = req.body;
    if (!username || !password || !role) return res.status(400).json({ error: 'Missing fields' });
    if (!ROLES[role]) return res.status(400).json({ error: 'Invalid role' });
    const users = loadUsers();
    if (users.find(u => u.username === username)) return res.status(400).json({ error: 'Username already exists' });
    const newUser = { id: `usr_${uuidv4().slice(0,6)}`, username: sanitize(username), password: CryptoJS.SHA256(password).toString(), role, displayName: sanitize(displayName) || username, mfaEnabled: false, mfaSecret: null, createdAt: new Date().toISOString() };
    users.push(newUser);
    saveUsers(users);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'USER_CREATED', `Created user "${username}" with role "${ROLES[role].label}"`, req.ip);
    res.json({ success: true, user: { id: newUser.id, username: newUser.username, role: newUser.role, displayName: newUser.displayName }, message: 'User created' });
});

app.delete('/api/admin/users/:id', authMiddleware, requirePermission('*'), (req, res) => {
    let users = loadUsers();
    const user = users.find(u => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.username === 'admin') return res.status(400).json({ error: 'Cannot delete default admin' });
    users = users.filter(u => u.id !== req.params.id);
    saveUsers(users);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'USER_DELETED', `Deleted user "${user.username}"`, req.ip);
    res.json({ success: true, message: 'User deleted' });
});

// ================================
// AUDIT LOGS
// ================================
app.get('/api/admin/audit', authMiddleware, (req, res) => {
    const role = ROLES[req.adminRole];
    if (!role.permissions.includes('*') && !role.permissions.includes('audit.read')) {
        return res.status(403).json({ error: 'No permission' });
    }
    const logs = loadJSON(AUDIT_FILE, []);
    const limit = parseInt(req.query.limit) || 100;
    res.json({ success: true, logs: logs.slice(0, limit), total: logs.length });
});

// ================================
// BACKUPS & RECOVERY
// ================================
app.post('/api/admin/backup', authMiddleware, requirePermission('*'), (req, res) => {
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupName = `backup_${timestamp}`;
        const backupDir = path.join(BACKUPS_DIR, backupName);
        fs.mkdirSync(backupDir, { recursive: true });
        // Backup all data files
        const files = ['products.json', 'settings.json', 'users.json', 'audit.json', 'promotions.json', 'abtests.json', 'webhooks.json', 'sales.json'];
        files.forEach(f => {
            const src = path.join(__dirname, f);
            if (fs.existsSync(src)) fs.copyFileSync(src, path.join(backupDir, f));
        });
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'BACKUP_CREATED', `Backup "${backupName}" created`, req.ip);
        res.json({ success: true, backup: backupName, message: 'Backup created successfully' });
    } catch (err) { res.status(500).json({ error: 'Backup failed: ' + err.message }); }
});

app.get('/api/admin/backups', authMiddleware, requirePermission('*'), (req, res) => {
    try {
        const backups = fs.readdirSync(BACKUPS_DIR).filter(f => f.startsWith('backup_')).map(name => {
            const stat = fs.statSync(path.join(BACKUPS_DIR, name));
            return { name, date: stat.mtime.toISOString(), size: Math.round(stat.size / 1024) + ' KB' };
        }).sort((a, b) => new Date(b.date) - new Date(a.date));
        res.json({ success: true, backups });
    } catch { res.json({ success: true, backups: [] }); }
});

app.post('/api/admin/restore/:name', authMiddleware, requirePermission('*'), (req, res) => {
    try {
        const backupDir = path.join(BACKUPS_DIR, req.params.name);
        if (!fs.existsSync(backupDir)) return res.status(404).json({ error: 'Backup not found' });
        const files = fs.readdirSync(backupDir);
        files.forEach(f => { fs.copyFileSync(path.join(backupDir, f), path.join(__dirname, f)); });
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'BACKUP_RESTORED', `Restored from "${req.params.name}"`, req.ip);
        broadcastUpdate('full_refresh', {});
        res.json({ success: true, message: `Restored from ${req.params.name}` });
    } catch (err) { res.status(500).json({ error: 'Restore failed: ' + err.message }); }
});

// ================================
// ADMIN SETTINGS
// ================================
app.get('/api/admin/settings', authMiddleware, (req, res) => {
    res.json({ success: true, settings: loadSettings() });
});
app.put('/api/admin/settings', authMiddleware, (req, res) => {
    const role = ROLES[req.adminRole];
    if (!role.permissions.includes('*') && !role.permissions.includes('settings.write')) {
        return res.status(403).json({ error: 'Insufficient permissions' });
    }
    const current = loadSettings();
    const updated = { ...current, ...req.body };
    saveSettings(updated);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'SETTINGS_UPDATED', `Settings changed: ${JSON.stringify(req.body)}`, req.ip);
    if (req.body.maintenance !== undefined) broadcastUpdate('maintenance', { maintenance: updated.maintenance });
    res.json({ success: true, settings: updated });
});

// ================================
// ADMIN PRODUCTS CRUD
// ================================
app.get('/api/admin/products', authMiddleware, (req, res) => {
    res.json({ success: true, products: loadProducts() });
});

app.post('/api/admin/products', authMiddleware, requirePermission('products.write'), upload.single('image'), (req, res) => {
    try {
        const products = loadProducts();
        const maxId = products.reduce((m, p) => Math.max(m, p.id), 0);
        const newProduct = {
            id: maxId + 1,
            name: sanitize(req.body.name), cat: sanitize(req.body.cat),
            price: parseFloat(req.body.price) || 0,
            old: req.body.old ? parseFloat(req.body.old) : null,
            rating: parseFloat(req.body.rating) || 4.0,
            revs: parseInt(req.body.revs) || 0,
            emoji: req.body.emoji || '📦',
            image: req.file ? `/${req.file.filename}` : (req.body.image || ''),
            badge: req.body.badge || 'new',
            colors: req.body.colors ? JSON.parse(req.body.colors) : [],
            sizes: req.body.sizes ? JSON.parse(req.body.sizes) : [],
            desc: sanitize(req.body.desc),
            sku: sanitize(req.body.sku) || `SE-${uuidv4().slice(0,6).toUpperCase()}`,
            stock: parseInt(req.body.stock) || 0,
            image2: req.body.image2 || '',
            image3: req.body.image3 || '',
            video: req.body.video || '',
            createdAt: new Date().toISOString(),
            views: 0, abTestVariant: null
        };
        products.push(newProduct);
        saveProducts(products);
        broadcastUpdate('product_added', newProduct);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'PRODUCT_ADDED', `Added "${newProduct.name}" (ID: ${newProduct.id}, SKU: ${newProduct.sku})`, req.ip);
        // Fire webhooks
        fireWebhooks('product.added', newProduct);
        res.json({ success: true, product: newProduct, message: 'Product added!' });
    } catch (err) { res.status(500).json({ error: 'Failed: ' + err.message }); }
});

app.put('/api/admin/products/:id', authMiddleware, requirePermission('products.write'), upload.single('image'), (req, res) => {
    try {
        const products = loadProducts();
        const idx = products.findIndex(p => p.id === parseInt(req.params.id));
        if (idx === -1) return res.status(404).json({ error: 'Not found' });
        const existing = products[idx];
        const oldPrice = existing.price;
        products[idx] = {
            ...existing,
            name: sanitize(req.body.name) || existing.name,
            cat: sanitize(req.body.cat) || existing.cat,
            price: req.body.price !== undefined ? parseFloat(req.body.price) : existing.price,
            old: req.body.old !== undefined ? (req.body.old === '' || req.body.old === 'null' ? null : parseFloat(req.body.old)) : existing.old,
            rating: req.body.rating !== undefined ? parseFloat(req.body.rating) : existing.rating,
            revs: req.body.revs !== undefined ? parseInt(req.body.revs) : existing.revs,
            emoji: req.body.emoji || existing.emoji,
            image: req.file ? `/${req.file.filename}` : (req.body.image !== undefined ? req.body.image : existing.image),
            badge: req.body.badge || existing.badge,
            colors: req.body.colors ? JSON.parse(req.body.colors) : existing.colors,
            sizes: req.body.sizes ? JSON.parse(req.body.sizes) : existing.sizes,
            desc: req.body.desc !== undefined ? sanitize(req.body.desc) : existing.desc,
            sku: req.body.sku !== undefined ? sanitize(req.body.sku) : existing.sku,
            stock: req.body.stock !== undefined ? parseInt(req.body.stock) : existing.stock,
            image2: req.body.image2 !== undefined ? req.body.image2 : (existing.image2 || ''),
            image3: req.body.image3 !== undefined ? req.body.image3 : (existing.image3 || ''),
            video: req.body.video !== undefined ? req.body.video : (existing.video || '')
        };
        saveProducts(products);
        broadcastUpdate('product_updated', products[idx]);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'PRODUCT_UPDATED', `Updated "${products[idx].name}" (ID: ${req.params.id}) — Price: $${oldPrice} → $${products[idx].price}`, req.ip);
        fireWebhooks('product.updated', products[idx]);
        res.json({ success: true, product: products[idx], message: 'Product updated!' });
    } catch (err) { res.status(500).json({ error: 'Failed: ' + err.message }); }
});

app.delete('/api/admin/products/:id', authMiddleware, requirePermission('products.write'), (req, res) => {
    try {
        let products = loadProducts();
        const p = products.find(x => x.id === parseInt(req.params.id));
        if (!p) return res.status(404).json({ error: 'Not found' });
        if (p.image && p.image.startsWith('/prod_')) {
            const imgPath = path.join(__dirname, p.image);
            if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
        }
        products = products.filter(x => x.id !== parseInt(req.params.id));
        saveProducts(products);
        broadcastUpdate('product_deleted', { id: parseInt(req.params.id) });
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'PRODUCT_DELETED', `Deleted "${p.name}" (ID: ${req.params.id}, SKU: ${p.sku})`, req.ip);
        fireWebhooks('product.deleted', { id: p.id, name: p.name });
        res.json({ success: true, message: 'Deleted!' });
    } catch (err) { res.status(500).json({ error: 'Failed: ' + err.message }); }
});

// Stats
app.get('/api/admin/stats', authMiddleware, (req, res) => {
    const products = loadProducts();
    const totalProducts = products.length;
    const totalStock = products.reduce((s, p) => s + p.stock, 0);
    const avgPrice = products.length ? (products.reduce((s, p) => s + p.price, 0) / products.length).toFixed(2) : 0;
    const categories = [...new Set(products.map(p => p.cat))].length;
    const lowStock = products.filter(p => p.stock < 20).length;
    const totalValue = products.reduce((s, p) => s + p.price * p.stock, 0).toFixed(2);
    const auditCount = loadJSON(AUDIT_FILE, []).length;
    const backupCount = fs.existsSync(BACKUPS_DIR) ? fs.readdirSync(BACKUPS_DIR).filter(f => f.startsWith('backup_')).length : 0;
    res.json({ success: true, stats: { totalProducts, totalStock, avgPrice, categories, lowStock, totalValue, liveClients: sseClients.length, auditCount, backupCount } });
});

// ================================
// PROMOTIONS ENGINE
// ================================
app.get('/api/admin/promotions', authMiddleware, (req, res) => {
    res.json({ success: true, promotions: loadJSON(PROMOTIONS_FILE, []) });
});

app.post('/api/admin/promotions', authMiddleware, requirePermission('promotions.write'), (req, res) => {
    const promos = loadJSON(PROMOTIONS_FILE, []);
    const promo = {
        id: uuidv4().slice(0, 8),
        name: sanitize(req.body.name),
        rules: req.body.rules || [],
        discountType: req.body.discountType || 'percentage', // percentage | fixed | bogo
        discountValue: parseFloat(req.body.discountValue) || 0,
        conditions: req.body.conditions || {},
        minTotal: parseFloat(req.body.minTotal) || 0,
        freeShipping: req.body.freeShipping || false,
        active: true,
        usageCount: 0,
        createdAt: new Date().toISOString(),
        expiresAt: req.body.expiresAt || null
    };
    promos.push(promo);
    saveJSON(PROMOTIONS_FILE, promos);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'PROMO_CREATED', `Created promotion "${promo.name}"`, req.ip);
    res.json({ success: true, promotion: promo, message: 'Promotion created!' });
});

app.delete('/api/admin/promotions/:id', authMiddleware, requirePermission('promotions.write'), (req, res) => {
    let promos = loadJSON(PROMOTIONS_FILE, []);
    promos = promos.filter(p => p.id !== req.params.id);
    saveJSON(PROMOTIONS_FILE, promos);
    res.json({ success: true, message: 'Promotion deleted' });
});

// ================================
// A/B TESTING
// ================================
app.get('/api/admin/abtests', authMiddleware, (req, res) => {
    res.json({ success: true, tests: loadJSON(ABTESTS_FILE, []) });
});

app.post('/api/admin/abtests', authMiddleware, requirePermission('products.write'), (req, res) => {
    const tests = loadJSON(ABTESTS_FILE, []);
    const test = {
        id: uuidv4().slice(0, 8),
        productId: parseInt(req.body.productId),
        variantA: req.body.variantA || {},
        variantB: req.body.variantB || {},
        impressionsA: 0, impressionsB: 0,
        conversionsA: 0, conversionsB: 0,
        status: 'active',
        createdAt: new Date().toISOString()
    };
    tests.push(test);
    saveJSON(ABTESTS_FILE, tests);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'ABTEST_CREATED', `Created A/B test for product #${test.productId}`, req.ip);
    res.json({ success: true, test, message: 'A/B test created!' });
});

app.put('/api/admin/abtests/:id', authMiddleware, (req, res) => {
    const tests = loadJSON(ABTESTS_FILE, []);
    const idx = tests.findIndex(t => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Not found' });
    tests[idx] = { ...tests[idx], ...req.body };
    saveJSON(ABTESTS_FILE, tests);
    res.json({ success: true, test: tests[idx] });
});

app.delete('/api/admin/abtests/:id', authMiddleware, (req, res) => {
    let tests = loadJSON(ABTESTS_FILE, []);
    tests = tests.filter(t => t.id !== req.params.id);
    saveJSON(ABTESTS_FILE, tests);
    res.json({ success: true, message: 'Test deleted' });
});

// ================================
// BARCODE & QR CODE
// ================================
app.get('/api/admin/barcode/:sku', authMiddleware, (req, res) => {
    // Generate a simple barcode-like SVG
    const sku = req.params.sku;
    const bars = sku.split('').map((c, i) => {
        const w = ((c.charCodeAt(0) % 4) + 1);
        return `<rect x="${i * 6}" y="0" width="${w}" height="60" fill="black"/>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sku.length * 6 + 10}" height="80"><rect width="100%" height="100%" fill="white"/>${bars}<text x="${sku.length * 3}" y="75" text-anchor="middle" font-family="monospace" font-size="10">${sku}</text></svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
});

app.get('/api/admin/qrcode/:sku', authMiddleware, async (req, res) => {
    try {
        const dataUrl = await QRCode.toDataURL(`SHOPEASE:${req.params.sku}`, { width: 200, margin: 2, color: { dark: '#0f1117', light: '#FFFFFF' } });
        res.json({ success: true, qrCode: dataUrl, sku: req.params.sku });
    } catch (err) { res.status(500).json({ error: 'QR generation failed' }); }
});

// ================================
// WEBHOOKS
// ================================
function fireWebhooks(event, data) {
    const hooks = loadJSON(WEBHOOKS_FILE, []).filter(h => h.active && h.events.includes(event));
    hooks.forEach(hook => {
        fetch(hook.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-ShopEase-Event': event, 'X-ShopEase-Signature': CryptoJS.HmacSHA256(JSON.stringify(data), hook.secret || 'default').toString() },
            body: JSON.stringify({ event, data, timestamp: Date.now() })
        }).catch(() => {});
    });
}

app.get('/api/admin/webhooks', authMiddleware, requirePermission('*'), (req, res) => {
    res.json({ success: true, webhooks: loadJSON(WEBHOOKS_FILE, []) });
});

app.post('/api/admin/webhooks', authMiddleware, requirePermission('*'), (req, res) => {
    const hooks = loadJSON(WEBHOOKS_FILE, []);
    const hook = {
        id: uuidv4().slice(0, 8),
        url: req.body.url,
        events: req.body.events || ['product.added'],
        secret: crypto.randomBytes(16).toString('hex'),
        active: true,
        createdAt: new Date().toISOString()
    };
    hooks.push(hook);
    saveJSON(WEBHOOKS_FILE, hooks);
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'WEBHOOK_CREATED', `Webhook created for ${hook.url}`, req.ip);
    res.json({ success: true, webhook: hook, message: 'Webhook registered!' });
});

app.delete('/api/admin/webhooks/:id', authMiddleware, requirePermission('*'), (req, res) => {
    let hooks = loadJSON(WEBHOOKS_FILE, []);
    hooks = hooks.filter(h => h.id !== req.params.id);
    saveJSON(WEBHOOKS_FILE, hooks);
    res.json({ success: true, message: 'Webhook deleted' });
});

// ================================
// SMART INVENTORY FORECASTING
// ================================
app.get('/api/admin/forecasting', authMiddleware, (req, res) => {
    const products = loadProducts();
    const sales = loadJSON(SALES_FILE, []);
    const forecasts = products.map(p => {
        const productSales = sales.filter(s => s.productId === p.id);
        const avgDaily = productSales.length > 0 ? productSales.reduce((s, x) => s + x.qty, 0) / 30 : Math.max(1, Math.round(p.stock * 0.03));
        const daysLeft = avgDaily > 0 ? Math.round(p.stock / avgDaily) : 999;
        const status = daysLeft <= 7 ? 'critical' : daysLeft <= 14 ? 'warning' : daysLeft <= 30 ? 'moderate' : 'healthy';
        return { productId: p.id, name: p.name, sku: p.sku, currentStock: p.stock, avgDailySales: parseFloat(avgDaily.toFixed(1)), daysUntilOOS: daysLeft, status, suggestedReorder: Math.max(0, Math.ceil(avgDaily * 30 - p.stock)), category: p.cat };
    }).sort((a, b) => a.daysUntilOOS - b.daysUntilOOS);
    res.json({ success: true, forecasts });
});

// ================================
// DYNAMIC PRICING ENGINE
// ================================
app.post('/api/admin/dynamic-pricing', authMiddleware, requirePermission('products.write'), (req, res) => {
    const products = loadProducts();
    const { strategy } = req.body; // 'clearance' | 'demand' | 'competitive'
    let updated = 0;
    products.forEach(p => {
        let newPrice = p.price;
        if (strategy === 'clearance') {
            if (p.stock > 100) { newPrice = p.price * 0.8; p.old = p.price; }
            else if (p.stock > 50) { newPrice = p.price * 0.9; p.old = p.price; }
        } else if (strategy === 'demand') {
            if (p.stock < 10) { newPrice = p.price * 1.15; p.old = null; }
            else if (p.stock < 20) { newPrice = p.price * 1.05; p.old = null; }
        } else if (strategy === 'competitive') {
            const variance = (Math.random() * 0.1 - 0.05);
            newPrice = p.price * (1 + variance);
            if (newPrice < p.price) p.old = p.price;
        }
        if (newPrice !== p.price) {
            p.price = parseFloat(newPrice.toFixed(2));
            updated++;
        }
    });
    saveProducts(products);
    broadcastUpdate('full_refresh', {});
    addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'DYNAMIC_PRICING', `Applied "${strategy}" pricing strategy to ${updated} products`, req.ip);
    res.json({ success: true, updated, message: `${updated} products repriced with "${strategy}" strategy` });
});

// ================================
// AI PRODUCT DESCRIPTION (Gemini 2.5 Pro)
// ================================
app.post('/api/admin/ai/generate-description', authMiddleware, async (req, res) => {
    const { title, category, imageBase64 } = req.body;
    const settings = loadSettings();
    
    if (!settings.geminiApiKey) {
        const templates = {
            electronics: `Discover the ${title}...`,
            fashion: `Elevate your style with the ${title}...`,
            accessories: `Complete your look with the ${title}...`,
            home: `Transform your living space with the ${title}...`,
            sports: `Take your performance to new heights with the ${title}...`,
            beauty: `Reveal your natural radiance with the ${title}...`
        };
        const description = templates[category] || templates.electronics;
        return res.json({ 
            success: true, description, 
            metaTitle: `${title} | Premium`, metaDesc: `Shop the ${title}`, 
            altText: `${title} - image`, tags: [category, 'premium'] 
        });
    }

    try {
        const genAI = new GoogleGenerativeAI(settings.geminiApiKey);
        let model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });
        
        const prompt = `You are an expert E-commerce copywriter and SEO specialist.
Generate a complete product listing based on the provided title: "${title}", category: "${category}", and the image (if provided).
Return a JSON object with the following fields:
- "name": Refined, catchy product name based on the title/image.
- "category": Best matched category from (electronics, fashion, accessories, home, sports, beauty).
- "price": Suggested realistic price in USD (number).
- "stock": Suggested initial stock (number).
- "description": A highly engaging, professional HTML description (use <ul>, <strong>, etc.).
- "metaTitle": SEO optimized meta title (max 60 chars).
- "metaDesc": SEO optimized meta description (max 160 chars).
- "altText": Descriptive alt text for the main image.
- "tags": Array of 5-8 relevant tags like ["tag1", "tag2"].
- "emoji": A single descriptive emoji for this product (e.g. 💻 or 👕).
- "colors": Array of hex color codes based on the image (e.g. ["#000000", "#FFFFFF"]). Max 3.

Only return the raw JSON object. Do NOT wrap it in markdown blockquotes.`;
        
        let contentArr = [prompt];
        if (imageBase64) {
            const mimeType = imageBase64.substring(imageBase64.indexOf(":")+1, imageBase64.indexOf(";"));
            const base64Data = imageBase64.substring(imageBase64.indexOf(",")+1);
            contentArr.push({
                inlineData: { data: base64Data, mimeType }
            });
        }
        
        let result;
        try {
            result = await model.generateContent(contentArr);
        } catch (apiErr) {
            if (apiErr.message.includes('429') || apiErr.message.includes('exceeded')) {
                console.log("[GEMINI] Falling back to gemini-1.5-flash due to rate limits...");
                model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
                try {
                    result = await model.generateContent(contentArr);
                } catch (fallbackErr) {
                    if (fallbackErr.message.includes('429') || fallbackErr.message.includes('exceeded')) {
                        throw new Error("Both Gemini 2.5 Pro and 1.5 Flash are rate limited. Please wait a minute and try again.");
                    }
                    throw fallbackErr;
                }
            } else {
                throw apiErr;
            }
        }
        
        let text = result.response.text().trim();
        if (text.startsWith('```json')) text = text.replace(/```json\n?/, '').replace(/```$/, '').trim();
        if (text.startsWith('```')) text = text.replace(/```\n?/, '').replace(/```$/, '').trim();
        
        const data = JSON.parse(text);
        res.json({ success: true, ...data });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Gemini generation failed: " + err.message });
    }
});

// ================================
// CUSTOMER LTV & COHORT ANALYTICS
// ================================
app.get('/api/admin/analytics/ltv', authMiddleware, (req, res) => {
    const sales = loadJSON(SALES_FILE, []);
    const products = loadProducts();
    // Generate simulated cohort data
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    const cohorts = months.map((month, i) => {
        const baseUsers = Math.floor(Math.random() * 200) + 50;
        const retention = [];
        for (let j = 0; j <= i; j++) {
            retention.push(Math.max(5, Math.floor(baseUsers * Math.pow(0.7, j))));
        }
        return { month: `${month} 2026`, newCustomers: baseUsers, retention, ltv: parseFloat((Math.random() * 300 + 50).toFixed(2)) };
    });
    const totalCustomers = cohorts.reduce((s, c) => s + c.newCustomers, 0);
    const avgLTV = parseFloat((cohorts.reduce((s, c) => s + c.ltv, 0) / cohorts.length).toFixed(2));
    const categoryRevenue = {};
    products.forEach(p => {
        if (!categoryRevenue[p.cat]) categoryRevenue[p.cat] = 0;
        categoryRevenue[p.cat] += p.price * Math.floor(Math.random() * 20 + 1);
    });
    res.json({ success: true, cohorts, totalCustomers, avgLTV, categoryRevenue });
});

// ================================
// ADMIN CHATBOT / NLP QUERY (Gemini 2.5 Pro)
// ================================
app.post('/api/admin/chatbot', authMiddleware, async (req, res) => {
    const { query } = req.body;
    const settings = loadSettings();
    if (!settings.geminiApiKey) {
        return res.json({ success: true, answer: "Gemini API Key is not configured. Please add it in Settings.", products: [] });
    }

    try {
        const genAI = new GoogleGenerativeAI(settings.geminiApiKey);
        let model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });
        const products = loadProducts();
        
        // Strip out heavy fields like base64 images to prevent exhausting token limits!
        const simplifiedProducts = products.map(p => {
            const { image, desc, ...rest } = p;
            return rest;
        });
        
        const systemPrompt = `You are the AI assistant for ShopEase Enterprise admin panel.
You have full access to manage the store's inventory.
Here is the current inventory in JSON format:
${JSON.stringify(simplifiedProducts)}

The user will ask you questions or ask you to perform actions (like updating prices, stock, adding products, etc.).
You MUST respond with a valid JSON object containing TWO fields:
1. "answer": A helpful, friendly message to show the user. If you made changes, inform the user clearly and use emojis. You can dynamically tag products by wrapping their ID like this: #PRODUCT_123# and the frontend will convert it to a link/tag.
2. "actions": An array of actions you want to perform on the inventory. Leave empty if no action is needed or requested.
Action format:
- { "type": "update", "id": <product_id>, "updates": { "price": 20, "stock": 50, ... } }
- { "type": "delete", "id": <product_id> }
- { "type": "add", "product": { "name": "...", "cat": "...", "price": ..., "stock": ..., "desc": "..." } }

User Query: ${query}

Return ONLY the raw JSON object. Do not wrap in markdown blockquotes.`;

        let result;
        try {
            result = await model.generateContent(systemPrompt);
        } catch (apiErr) {
            if (apiErr.message.includes('429') || apiErr.message.includes('exceeded')) {
                console.log("[GEMINI] Falling back to gemini-1.5-flash due to rate limits...");
                model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
                try {
                    result = await model.generateContent(systemPrompt);
                } catch (fallbackErr) {
                    return res.json({ success: true, answer: "Hi! I am currently experiencing high API rate limits. Please try again in 1 minute.", products: [] });
                }
            } else {
                throw apiErr;
            }
        }
        
        let text = result.response.text().trim();
        if (text.startsWith('```json')) text = text.replace(/```json\n?/, '').replace(/```$/, '').trim();
        if (text.startsWith('```')) text = text.replace(/```\n?/, '').replace(/```$/, '').trim();
        
        const responseData = JSON.parse(text);
        let modifiedProducts = [];
        
        if (responseData.actions && responseData.actions.length > 0) {
            let currentProducts = loadProducts();
            for (const action of responseData.actions) {
                if (action.type === 'update') {
                    const idx = currentProducts.findIndex(p => p.id === action.id);
                    if (idx !== -1) {
                        currentProducts[idx] = { ...currentProducts[idx], ...action.updates };
                        modifiedProducts.push(currentProducts[idx]);
                    }
                } else if (action.type === 'delete') {
                    currentProducts = currentProducts.filter(p => p.id !== action.id);
                } else if (action.type === 'add') {
                    const newId = currentProducts.length > 0 ? Math.max(...currentProducts.map(p => p.id)) + 1 : 1;
                    const newProd = { id: newId, rating: 4.0, views: 0, stock: 0, emoji: '📦', createdAt: new Date().toISOString(), ...action.product };
                    if (!newProd.sku) newProd.sku = `SE-${uuidv4().slice(0,6).toUpperCase()}`;
                    currentProducts.push(newProd);
                    modifiedProducts.push(newProd);
                }
            }
            saveProducts(currentProducts);
            broadcastUpdate('full_refresh', {});
            addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'AI_ACTION', `AI Chatbot executed ${responseData.actions.length} action(s)`, req.ip);
        }
        res.json({ success: true, answer: responseData.answer, products: modifiedProducts });
    } catch (err) {
        console.error(err);
        res.json({ success: true, answer: "An error occurred while communicating with Gemini API: " + err.message, products: [] });
    }
});

// ================================
// BANNERS ENGINE
// ================================
// Public API — encrypted for storefront
app.get('/api/banners', (req, res) => {
    try {
        const banners = loadBanners().filter(b => b.active);
        const encrypted = CryptoJS.AES.encrypt(JSON.stringify(banners), ENCRYPT_KEY).toString();
        res.json({ data: encrypted });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — list all banners (no encryption)
app.get('/api/admin/banners', authMiddleware, (req, res) => {
    try {
        const banners = loadBanners();
        res.json({ success: true, banners });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — create banner
app.post('/api/admin/banners', authMiddleware, (req, res) => {
    try {
        const banners = loadBanners();
        const newBanner = {
            id: Date.now(),
            tag: req.body.tag || '',
            title: req.body.title || '',
            desc: req.body.desc || '',
            btn1Text: req.body.btn1Text || '',
            btn1Link: req.body.btn1Link || '#products',
            btn2Text: req.body.btn2Text || '',
            btn2Link: req.body.btn2Link || '#deals',
            emoji: req.body.emoji || '🛍️',
            bg: req.body.bg || 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
            active: req.body.active !== undefined ? req.body.active : true,
            createdAt: new Date().toISOString()
        };
        banners.push(newBanner);
        saveBanners(banners);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'BANNER_CREATED', `Created banner "${newBanner.tag}"`, req.ip);
        broadcastUpdate('banner_updated', newBanner);
        res.json({ success: true, banner: newBanner, message: 'Banner created!' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — toggle banner active status & edit
app.put('/api/admin/banners/:id', authMiddleware, (req, res) => {
    try {
        const banners = loadBanners();
        const banner = banners.find(b => b.id === parseInt(req.params.id));
        if (!banner) return res.status(404).json({ error: 'Banner not found' });
        
        if (req.body.active !== undefined) banner.active = req.body.active;
        if (req.body.tag !== undefined) banner.tag = req.body.tag;
        if (req.body.title !== undefined) banner.title = req.body.title;
        if (req.body.desc !== undefined) banner.desc = req.body.desc;
        if (req.body.btn1Text !== undefined) banner.btn1Text = req.body.btn1Text;
        if (req.body.btn1Link !== undefined) banner.btn1Link = req.body.btn1Link;
        if (req.body.btn2Text !== undefined) banner.btn2Text = req.body.btn2Text;
        if (req.body.btn2Link !== undefined) banner.btn2Link = req.body.btn2Link;
        if (req.body.emoji !== undefined) banner.emoji = req.body.emoji;
        if (req.body.bg !== undefined) banner.bg = req.body.bg;
        
        saveBanners(banners);
        broadcastUpdate('banner_updated', banner);
        res.json({ success: true, banner, message: 'Banner updated!' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — delete banner
app.delete('/api/admin/banners/:id', authMiddleware, (req, res) => {
    try {
        let banners = loadBanners();
        const banner = banners.find(b => b.id === parseInt(req.params.id));
        if (!banner) return res.status(404).json({ error: 'Banner not found' });
        banners = banners.filter(b => b.id !== parseInt(req.params.id));
        saveBanners(banners);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'BANNER_DELETED', `Deleted banner "${banner.tag}"`, req.ip);
        broadcastUpdate('banner_updated', {});
        res.json({ success: true, message: 'Banner deleted!' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ================================
// LIVE LAYOUT BUILDER
// ================================
const defaultLayout = ['hero', 'categories', 'deals', 'products', 'vendors', 'trending', 'reviews'];

// Public — get visual layout
app.get('/api/layout', (req, res) => {
    try {
        const s = loadSettings();
        res.json({ success: true, layout: s.layout || defaultLayout });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — get layout
app.get('/api/admin/layout', authMiddleware, (req, res) => {
    try {
        const s = loadSettings();
        res.json({ success: true, layout: s.layout || defaultLayout });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin — save new layout order
app.put('/api/admin/layout', authMiddleware, (req, res) => {
    try {
        const s = loadSettings();
        if(Array.isArray(req.body.layout)) {
            s.layout = req.body.layout;
            saveSettings(s);
            addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'LAYOUT_UPDATED', `Reordered storefront UI sections`, req.ip);
            broadcastUpdate('layout_updated', { layout: s.layout });
            res.json({ success: true, layout: s.layout, message: 'Storefront Layout Updated!' });
        } else {
            res.status(400).json({ error: 'Invalid layout payload' });
        }
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ================================
// GIFT CARDS ENGINE
// ================================
app.get('/api/giftcards', (req, res) => {
    try {
        const g = loadGiftCards().filter(card => {
            // Check expiry
            if(card.expiresAt && new Date() > new Date(card.expiresAt)) return false;
            return true;
        });
        const encrypted = CryptoJS.AES.encrypt(JSON.stringify(g), ENCRYPT_KEY).toString();
        res.json({ data: encrypted });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/giftcards', authMiddleware, (req, res) => {
    try { res.json({ success: true, giftcards: loadGiftCards() }); } 
    catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/admin/giftcards', authMiddleware, (req, res) => {
    try {
        const g = loadGiftCards();
        const newCard = {
            id: Date.now().toString(),
            name: req.body.name || 'Gift Card',
            providerName: req.body.providerName || 'ShopEase',
            providerUrl: req.body.providerUrl || 'shopease.com',
            price: parseFloat(req.body.price) || 0,
            value: parseFloat(req.body.value) || 0,
            expiresAt: req.body.expiresAt || null,
            bg1: req.body.bg1 || '#2563eb',
            bg2: req.body.bg2 || '#1e3a8a',
            textColor: req.body.textColor || '#ffffff',
            badge: req.body.badge || ''
        };
        g.push(newCard);
        saveGiftCards(g);
        broadcastUpdate('giftcards_updated', newCard);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'GIFTCARD_CREATED', `Created giftcard "${newCard.name}"`, req.ip);
        res.json({ success: true, message: 'Gift Card created', card: newCard });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/admin/giftcards/:id', authMiddleware, (req, res) => {
    try {
        const g = loadGiftCards();
        const index = g.findIndex(c => c.id === req.params.id);
        if (index === -1) return res.status(404).json({ error: 'Gift Card not found' });
        
        g[index] = {
            ...g[index],
            name: req.body.name || g[index].name,
            providerName: req.body.providerName || g[index].providerName,
            providerUrl: req.body.providerUrl || g[index].providerUrl,
            price: parseFloat(req.body.price) || g[index].price,
            value: parseFloat(req.body.value) || g[index].value,
            expiresAt: req.body.expiresAt || g[index].expiresAt,
            bg1: req.body.bg1 || g[index].bg1,
            bg2: req.body.bg2 || g[index].bg2,
            textColor: req.body.textColor || g[index].textColor,
            badge: req.body.badge || g[index].badge
        };
        saveGiftCards(g);
        broadcastUpdate('giftcards_updated', g[index]);
        addAudit(req.adminUser.id, req.adminUser.username, req.adminRole, 'GIFTCARD_UPDATED', `Updated giftcard "${g[index].name}"`, req.ip);
        res.json({ success: true, message: 'Gift Card updated', card: g[index] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/admin/giftcards/:id', authMiddleware, (req, res) => {
    try {
        let g = loadGiftCards();
        g = g.filter(c => c.id !== req.params.id);
        saveGiftCards(g);
        broadcastUpdate('giftcards_updated', {});
        res.json({ success: true, message: 'Gift Card deleted' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ================================
// ROUTES
// ================================
app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/admin', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(__dirname, 'admin.html'));
});

// ================================
// AUTO BACKUP SCHEDULER (every 6 hours)
// ================================
setInterval(() => {
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupDir = path.join(BACKUPS_DIR, `auto_backup_${timestamp}`);
        fs.mkdirSync(backupDir, { recursive: true });
        ['products.json', 'settings.json', 'users.json', 'giftcards.json'].forEach(f => {
            const src = path.join(__dirname, f);
            if (fs.existsSync(src)) fs.copyFileSync(src, path.join(backupDir, f));
        });
        // Keep only last 10 auto backups
        const autoBackups = fs.readdirSync(BACKUPS_DIR).filter(f => f.startsWith('auto_backup_')).sort();
        while (autoBackups.length > 10) {
            const old = autoBackups.shift();
            fs.rmSync(path.join(BACKUPS_DIR, old), { recursive: true, force: true });
        }
        console.log(`[BACKUP] Auto backup created: auto_backup_${timestamp}`);
    } catch (e) { console.error('[BACKUP] Auto backup failed:', e.message); }
}, 6 * 60 * 60 * 1000);

// ================================
// START
// ================================
app.listen(PORT, () => {
    console.log('');
    console.log('╔═══════════════════════════════════════════════════════╗');
    console.log('║     🛒  ShopEase Enterprise Server v3 Running  🛒   ║');
    console.log('╠═══════════════════════════════════════════════════════╣');
    console.log(`║  🌐 Store:       http://localhost:${PORT}               ║`);
    console.log(`║  🔧 Admin:       http://localhost:${PORT}/admin          ║`);
    console.log('║  👤 Default:     admin / 0000000000              ║');
    console.log('║  👥 Manager:     manager / manager123            ║');
    console.log('║  🎧 Support:     support / support123            ║');
    console.log('║  📡 Live SSE:    Enabled                         ║');
    console.log('║  🛡️  RBAC:        3-Tier Roles                    ║');
    console.log('║  🔐 2FA/TOTP:    Available                       ║');
    console.log('║  💾 Auto Backup: Every 6 hours                   ║');
    console.log('╚═══════════════════════════════════════════════════════╝');
    console.log('');
});
