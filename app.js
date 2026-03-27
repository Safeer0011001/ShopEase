// ==============================
// ShopEase — E-Commerce App Logic
// Encrypted API + Secure Frontend
// Dark Theme + Premium UX
// ==============================

// Decryption key (obfuscated)
const _k = (()=>{const a=[83,104,111,112,69,97,115,101,95,83,101,99,117,114,101,95,75,101,121,95,50,48,50,54,33];return a.map(c=>String.fromCharCode(c)).join('');})();

let PRODUCTS = [];

const CATEGORIES = [
    {name:"Electronics",icon:"💻",count:248},
    {name:"Fashion",icon:"👗",count:512},
    {name:"Accessories",icon:"💎",count:186},
    {name:"Home & Living",icon:"🏠",count:324},
    {name:"Sports",icon:"⚽",count:145},
    {name:"Beauty",icon:"✨",count:267},
    {name:"Toys",icon:"🧸",count:98},
    {name:"Books",icon:"📚",count:356},
];

const REVIEWS = [
    {name:"Sarah M.",avatar:"SM",rating:5,text:"Fast shipping and amazing product quality! The packaging was beautiful too. Definitely my new favorite store for online shopping.",date:"2 days ago"},
    {name:"James R.",avatar:"JR",rating:5,text:"Ordered a smartwatch and it arrived in perfect condition. The price was way better than other stores. Customer service was very helpful!",date:"1 week ago"},
    {name:"Emily C.",avatar:"EC",rating:4,text:"Great variety of products and easy checkout. The leather bag I ordered looks even better in person. Only wish shipping was a bit faster.",date:"2 weeks ago"},
    {name:"David K.",avatar:"DK",rating:5,text:"I've been shopping here for months now. Never disappointed! Returns are hassle-free and the quality is always consistent.",date:"3 weeks ago"},
    {name:"Lisa P.",avatar:"LP",rating:5,text:"The earbuds I bought have incredible sound quality. Battery life is exactly as advertised. Absolutely worth every penny!",date:"1 month ago"},
    {name:"Mike T.",avatar:"MT",rating:4,text:"Love the deals section — always find something great at a discount. The app is super easy to use too. Highly recommended!",date:"1 month ago"},
];

// ---- State ----
let cart = JSON.parse(localStorage.getItem('se_cart')||'[]');
let wishlist = JSON.parse(localStorage.getItem('se_wish')||'[]');
let recentlyViewed = JSON.parse(localStorage.getItem('se_recent')||'[]');
let filter = 'all', sort = 'featured', shown = 8;
let modalProduct = null, heroIdx = 0, heroTimer;
let couponApplied = null;
let activeGiftCard = JSON.parse(localStorage.getItem('se_active_giftcard') || 'null');
let darkMode = localStorage.getItem('se_dark') === 'true';
const COUPONS = {SAVE10:{type:'percent',val:10},SAVE20:{type:'percent',val:20},FLAT5:{type:'fixed',val:5}};

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

// ---- Dark Theme ----
function applyTheme() {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('se_dark', darkMode);
    const icon = $('#themeIcon');
    if (icon) icon.className = darkMode ? 'fas fa-sun' : 'fas fa-moon';
    const label = $('#themeLabel');
    if (label) label.textContent = darkMode ? 'Light' : 'Dark';
}

function toggleTheme() {
    darkMode = !darkMode;
    applyTheme();
}

// ---- Decrypt products from API ----
async function fetchProducts() {
    try {
        const res = await fetch(`/api/products?t=${Date.now()}`, { cache: 'no-store' });
        const json = await res.json();
        if (json.data) {
            const bytes = CryptoJS.AES.decrypt(json.data, _k);
            PRODUCTS = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
        }
    } catch(e) {
        console.warn('API unavailable, using fallback');
    }
    if (!PRODUCTS.length) {
        // Fallback for when server is not running (direct file open)
        PRODUCTS = [
            {id:1,name:"Wireless Bluetooth Headphones",cat:"electronics",price:79.99,old:129.99,rating:4.5,revs:2340,emoji:"🎧",image:"",badge:"sale",colors:["#222","#fff","#4a90d9"],sizes:[],desc:"Premium over-ear wireless headphones with active noise cancellation, 30-hour battery life, and deep bass.",sku:"SE-BH-001",stock:45},
            {id:2,name:"Women's Leather Handbag",cat:"fashion",price:129.99,old:null,rating:4.7,revs:876,emoji:"👜",image:"",badge:"new",colors:["#8B4513","#222","#D2691E"],sizes:["S","M","L"],desc:"Genuine leather handbag with detachable shoulder strap and gold-tone hardware.",sku:"SE-HB-002",stock:28},
            {id:3,name:"Smart Watch Series 5",cat:"electronics",price:199.99,old:299.99,rating:4.8,revs:5120,emoji:"⌚",image:"",badge:"sale",colors:["#222","#C0C0C0","#DAA520"],sizes:["40mm","44mm"],desc:"GPS smartwatch with heart rate monitor, blood oxygen sensor, always-on display.",sku:"SE-SW-003",stock:62},
            {id:4,name:"Polarized Aviator Sunglasses",cat:"accessories",price:49.99,old:69.99,rating:4.4,revs:1230,emoji:"🕶️",image:"",badge:"sale",colors:["#222","#8B4513","#C0C0C0"],sizes:[],desc:"Classic aviator sunglasses with polarized UV400 lenses.",sku:"SE-SG-004",stock:89},
            {id:5,name:"Men's Running Sneakers",cat:"fashion",price:89.99,old:null,rating:4.6,revs:3450,emoji:"👟",image:"",badge:"hot",colors:["#fff","#222","#e74c3c"],sizes:["7","8","9","10","11","12"],desc:"Ultra-lightweight running shoes with responsive foam cushioning.",sku:"SE-RS-005",stock:156},
            {id:6,name:"Portable Bluetooth Speaker",cat:"electronics",price:39.99,old:59.99,rating:4.3,revs:2890,emoji:"🔊",image:"",badge:"sale",colors:["#222","#2563eb","#e74c3c"],sizes:[],desc:"Waterproof portable speaker with 360° sound, 12-hour battery.",sku:"SE-BS-006",stock:320},
            {id:7,name:"Cashmere Winter Scarf",cat:"fashion",price:59.99,old:null,rating:4.8,revs:670,emoji:"🧣",image:"",badge:"new",colors:["#2F4F4F","#8B0000","#F5F5DC"],sizes:[],desc:"100% pure cashmere scarf, incredibly soft and warm.",sku:"SE-CS-007",stock:43},
            {id:8,name:"Slim RFID Blocking Wallet",cat:"accessories",price:29.99,old:44.99,rating:4.5,revs:4560,emoji:"💳",image:"",badge:"sale",colors:["#222","#8B4513","#2F4F4F"],sizes:[],desc:"Minimalist slim wallet with RFID blocking technology.",sku:"SE-WL-008",stock:210},
            {id:9,name:"True Wireless Earbuds Pro",cat:"electronics",price:59.99,old:99.99,rating:4.6,revs:6780,emoji:"🎵",image:"",badge:"hot",colors:["#222","#fff"],sizes:[],desc:"True wireless earbuds with hybrid ANC and premium sound.",sku:"SE-EB-009",stock:178},
            {id:10,name:"Canvas Laptop Backpack",cat:"accessories",price:44.99,old:64.99,rating:4.4,revs:2340,emoji:"🎒",image:"",badge:"sale",colors:["#2F4F4F","#222","#8B4513"],sizes:[],desc:"Water-resistant canvas backpack with padded laptop compartment.",sku:"SE-BP-010",stock:95},
            {id:11,name:"Aromatherapy Diffuser Set",cat:"home",price:34.99,old:null,rating:4.3,revs:890,emoji:"🕯️",image:"",badge:"new",colors:["#fff","#D2B48C"],sizes:[],desc:"Ceramic ultrasonic diffuser with 3 essential oil bottles.",sku:"SE-AD-011",stock:67},
            {id:12,name:"Stainless Steel Water Bottle",cat:"home",price:24.99,old:34.99,rating:4.7,revs:3200,emoji:"🧴",image:"",badge:"sale",colors:["#222","#fff","#2563eb"],sizes:["500ml","750ml","1L"],desc:"Double-wall vacuum insulated bottle. Keeps drinks cold 24h.",sku:"SE-WB-012",stock:430},
            {id:13,name:"Wireless Phone Charger",cat:"electronics",price:19.99,old:34.99,rating:4.2,revs:1890,emoji:"🔋",image:"",badge:"sale",colors:["#222","#fff"],sizes:[],desc:"15W fast wireless charging pad compatible with all Qi devices.",sku:"SE-WC-013",stock:290},
            {id:14,name:"Cotton Throw Blanket",cat:"home",price:39.99,old:null,rating:4.6,revs:720,emoji:"🛋️",image:"",badge:"new",colors:["#F5F5DC","#D2B48C","#2F4F4F"],sizes:[],desc:"Premium 100% cotton knit throw blanket, soft and breathable.",sku:"SE-TB-014",stock:85},
            {id:15,name:"Titanium Wedding Ring",cat:"accessories",price:69.99,old:99.99,rating:4.9,revs:1560,emoji:"💍",image:"",badge:"hot",colors:["#C0C0C0","#DAA520","#222"],sizes:["6","7","8","9","10","11"],desc:"Aerospace-grade titanium ring with brushed matte finish.",sku:"SE-TR-015",stock:134},
            {id:16,name:"Yoga Mat Premium",cat:"home",price:29.99,old:49.99,rating:4.5,revs:2100,emoji:"🧘",image:"",badge:"sale",colors:["#7c3aed","#2F4F4F","#e74c3c"],sizes:[],desc:"Extra thick 6mm non-slip yoga mat with alignment lines.",sku:"SE-YM-016",stock:175},
        ];
    }
}

function stars(r) {
    let s='';
    for(let i=1;i<=5;i++) {
        if(i<=Math.floor(r)) s+='<i class="fas fa-star"></i>';
        else if(i-r<1) s+='<i class="fas fa-star-half-alt"></i>';
        else s+='<i class="far fa-star"></i>';
    }
    return s;
}
let currentCurrency = { code: 'USD', symbol: '$', rate: 1.0 };
function fmt(p) {
    const val = p * currentCurrency.rate;
    return currentCurrency.symbol + (val % 1 !== 0 ? val.toFixed(2) : val);
}
function save(){localStorage.setItem('se_cart',JSON.stringify(cart));localStorage.setItem('se_wish',JSON.stringify(wishlist));localStorage.setItem('se_recent',JSON.stringify(recentlyViewed));}

function toast(msg,type='success'){
    const w=$('#toastWrap');
    const t=document.createElement('div');
    t.className=`toast toast-${type}`;
    t.innerHTML=`<span class="toast-icon"><i class="fas fa-${type==='success'?'check-circle':'info-circle'}"></i></span><span class="toast-msg">${msg}</span>`;
    w.appendChild(t);
    setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),300);},3000);
}

// ---- SSE Live Updates ----
function connectLiveUpdates(){
    try {
        const es = new EventSource('/api/live');
        es.onmessage = async (e) => {
            const msg = JSON.parse(e.data);
            if(msg.type === 'product_added' || msg.type === 'product_updated' || msg.type === 'product_deleted'){
                await fetchProducts();
                renderAll();updateCart();updateWishlistDrawer();
                if(msg.type === 'product_added') toast('New product just arrived! 🎉','info');
            }
            if(msg.type === 'banner_updated'){
                await fetchBanners();
                toast('Storefront banners were just live-updated! ✨','info');
            }
            if(msg.type === 'layout_updated'){
                if(msg.data && msg.data.layout) applyLayout(msg.data.layout);
                toast('Storefront Layout was just reordered! ✨','info');
            }
            if(msg.type === 'giftcards_updated'){
                await fetchGiftCards();
                toast('New digital gift cards are available! 🎁','success');
            }
            if(msg.type === 'maintenance'){
                if(msg.data?.maintenance){
                    // Maintenance ON — reload to show maintenance page
                    window.location.reload();
                } else {
                    // Maintenance OFF — reload to show store
                    window.location.reload();
                }
            }
        };
        es.onerror = () => { setTimeout(connectLiveUpdates, 5000); es.close(); };
    } catch(e) {}
}


// ---- Render Categories ----
function renderCats(){
    $('#categoriesRow').innerHTML=CATEGORIES.map(c=>`<div class="cat-card"><span class="cat-icon">${c.icon}</span><div class="cat-name">${c.name}</div><div class="cat-count">${c.count} items</div></div>`).join('');
}

// ---- Product Image Helper ----
function prodImgHTML(p, size='4rem'){
    if(p.image) return `<img src="${p.image}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover;">`;
    return `<span class="prod-emoji">${p.emoji || '📦'}</span>`;
}

// ---- Render Products ----
function isGiftCardApplicable(p) {
    if(!activeGiftCard) return false;
    let applicableCats = activeGiftCard.appliesTo || ['all'];
    if (applicableCats.includes('all')) return true;
    return p && p.cat && applicableCats.includes(p.cat.toLowerCase());
}

function getProds(){
    let p=filter==='all'?[...PRODUCTS]:PRODUCTS.filter(x=>x.cat===filter);
    if(sort==='low')p.sort((a,b)=>a.price-b.price);
    else if(sort==='high')p.sort((a,b)=>b.price-a.price);
    else if(sort==='rating')p.sort((a,b)=>b.rating-a.rating);
    return p;
}

function prodCard(p){
    const w=wishlist.includes(p.id);
    const d=p.old?Math.round((1-p.price/p.old)*100):0;
    
    let basePrice = p.price;
    let oldPriceHtml = p.old?`<span class="prod-old-price">${fmt(p.old)}</span><span class="prod-discount">-${d}%</span>`:'';
    let newPriceHtml = `<span class="prod-price">${fmt(basePrice)}</span>`;
    
    if (isGiftCardApplicable(p)) {
        let effPrice = Math.max(0, p.price - activeGiftCard.value);
        oldPriceHtml = `<span class="prod-old-price" style="text-decoration:line-through;opacity:0.6;">${fmt(p.price)}</span>`;
        if (p.old) oldPriceHtml += ` <span style="font-size:0.75rem;opacity:0.5;text-decoration:line-through;margin-left:4px;">${fmt(p.old)}</span>`;
        newPriceHtml = `<span class="prod-price" style="color:#ef4444; font-weight:900;">${fmt(effPrice)}</span> <span style="font-size:0.7rem; color:#ef4444; border:1px solid #ef4444; padding:2px 4px; border-radius:4px; margin-left:4px; font-weight:bold;">-${fmt(activeGiftCard.value)} Gift Card</span>`;
    }

    let scarcityHtml = '';
    if(p.stock > 0 && p.stock < 50) {
        let scPct = Math.max(5, (p.stock / 100) * 100);
        scarcityHtml = `<div class="scarcity-wrap"><div class="scarcity-text"><span>🔥 High Demand</span><span>Only ${p.stock} left</span></div><div class="scarcity-bar-bg"><div class="scarcity-bar-fill" style="width:${scPct}%"></div></div></div>`;
    }

    return `<div class="product-card" data-id="${p.id}">
        <div class="prod-img-wrap">
            <div class="prod-img-inner">${prodImgHTML(p)}</div>
            <div class="prod-badges">${p.badge==='sale'?`<span class="prod-badge badge-sale">${d}% OFF</span>`:p.badge==='new'?'<span class="prod-badge badge-new">New</span>':'<span class="prod-badge badge-hot">Hot</span>'}</div>
            <div class="prod-actions">
                <button class="prod-act-btn ${w?'wishlisted':''}" onclick="event.stopPropagation();toggleWish(${p.id})" title="Wishlist"><i class="fas fa-heart"></i></button>
                <button class="prod-act-btn" onclick="event.stopPropagation();openModal(${p.id})" title="Quick View"><i class="fas fa-eye"></i></button>
            </div>
        </div>
        <div class="prod-info">
            <div class="prod-cat">${p.cat}</div>
            <div class="prod-name">${p.name}</div>
            <div class="prod-stars">${stars(p.rating)}<span>(${(p.revs||0).toLocaleString()})</span></div>
            <div class="prod-price-row" style="display:flex; align-items:center; flex-wrap:wrap; gap:5px;">
                ${newPriceHtml}
                ${oldPriceHtml}
            </div>
            ${scarcityHtml}
            <button class="prod-add-btn" onclick="event.stopPropagation();addCart(${p.id})"><i class="fas fa-shopping-cart"></i> Add to Cart</button>
        </div>
    </div>`;
}

function renderProds(){
    const prods=getProds().slice(0,shown);
    $('#productsGrid').innerHTML=prods.map(prodCard).join('');
    const total=getProds().length;
    $('#loadMore').style.display=shown>=total?'none':'inline-flex';
}

function renderDeals(){
    const deals=PRODUCTS.filter(p=>p.old).slice(0,6);
    $('#dealsRow').innerHTML=deals.map(prodCard).join('');
}

function renderTrending(){
    const t=PRODUCTS.filter(p=>p.badge==='hot'||p.rating>=4.6).slice(0,6);
    $('#trendingRow').innerHTML=t.map(prodCard).join('');
}

function renderReviews(){
    $('#reviewsGrid').innerHTML=REVIEWS.map(r=>`<div class="review-card">
        <div class="review-head"><div class="review-avatar">${r.avatar}</div><div class="review-info"><h4>${r.name}</h4><span>${r.date}</span></div></div>
        <div class="review-stars">${stars(r.rating)}</div>
        <p class="review-text">"${r.text}"</p>
        <div class="review-verified"><i class="fas fa-check-circle"></i> Verified Purchase</div>
    </div>`).join('');
}

function renderAll(){
    renderCats();renderProds();renderDeals();renderTrending();renderReviews();renderRecentlyViewed();
}

// ---- Cart ----
function addCart(id,qty=1){
    const p=PRODUCTS.find(x=>x.id===id);
    if(!p)return;
    const ex=cart.find(c=>c.id===id);
    if(ex)ex.qty+=qty; else cart.push({id,qty,color:p.colors?.[0]||null,size:p.sizes?.[0]||null});
    save();updateCart();toast(`${p.name} added to cart!`);
}
function rmCart(id){cart=cart.filter(c=>c.id!==id);save();updateCart();toast('Removed from cart','info');}
function cartQty(id,d){const c=cart.find(x=>x.id===id);if(c){c.qty=Math.max(1,c.qty+d);save();updateCart();}}

function getCartSubtotal(){return cart.reduce((s,c)=>{const p=PRODUCTS.find(x=>x.id===c.id);return p?s+p.price*c.qty:s;},0);}
function getDiscount(sub){if(!couponApplied)return 0;const c=COUPONS[couponApplied];return c.type==='percent'?sub*c.val/100:c.val;}

function updateCart(){
    // Clean stale cart items (products that no longer exist)
    cart=cart.filter(c=>PRODUCTS.find(x=>x.id===c.id));
    save();
    const cnt=cart.reduce((s,c)=>s+c.qty,0);
    $('#cartCount').textContent=cnt;$('#cartTotal').textContent=cnt;
    if(!cart.length){$('#cartEmpty').style.display='flex';$('#cartList').innerHTML='';$('#cartFoot').style.display='none';return;}
    $('#cartEmpty').style.display='none';$('#cartFoot').style.display='block';
    $('#cartList').innerHTML=cart.map(c=>{
        const p=PRODUCTS.find(x=>x.id===c.id);
        if(!p)return '';
        let itemEffPrice = p.price;
        if (isGiftCardApplicable(p)) {
             itemEffPrice = Math.max(0, p.price - activeGiftCard.value);
        }
        return `<div class="cart-item"><div class="cart-item-img">${prodImgHTML(p)}</div><div class="cart-item-info">
            <div class="cart-item-name">${p.name}</div>
            <div class="cart-item-variant">${c.size?'Size: '+c.size:''}</div>
            <div class="cart-item-row"><span class="cart-item-price">${isGiftCardApplicable(p) ? `<span style="text-decoration:line-through;opacity:0.6;font-size:0.8rem">${fmt(p.price*c.qty)}</span> <span style="color:#ef4444;font-weight:bold">${fmt(itemEffPrice*c.qty)}</span>` : fmt(p.price*c.qty)}</span>
            <div class="cart-item-qty"><button onclick="cartQty(${c.id},-1)"><i class="fas fa-minus"></i></button><span>${c.qty}</span><button onclick="cartQty(${c.id},1)"><i class="fas fa-plus"></i></button></div></div>
        </div><button class="cart-rm" onclick="rmCart(${c.id})"><i class="fas fa-trash-alt"></i></button></div>`;
    }).join('');
    const sub=getCartSubtotal();
    const disc=getDiscount(sub);
    const giftDisc = activeGiftCard ? sub : 0; // The logic for exact value mapping done via itemEffPrice, so sub is actually old sub.
    // It's better to just show total discount logic here clearly
    
    let effSub = cart.reduce((s,c)=> {
        const p=PRODUCTS.find(x=>x.id===c.id);
        let effPrice = isGiftCardApplicable(p) ? Math.max(0, p.price - activeGiftCard.value) : p.price;
        return s + effPrice * c.qty;
    }, 0);
    
    let totalDisc = sub - effSub + getDiscount(effSub); // if coupon applied to remaining
    
    const ship=effSub>=50?0:4.99;
    
    if($('#fsContainer')) {
        if(effSub >= 50) {
            $('#fsText').innerHTML = `🎉 You've unlocked <strong style="color:var(--green)">Free Shipping!</strong>`;
            $('#fsFill').style.width = '100%';
        } else {
            $('#fsText').innerHTML = `Add <strong>${fmt(50 - effSub)}</strong> more to get Free Shipping!`;
            $('#fsFill').style.width = (effSub / 50 * 100) + '%';
        }
    }
    $('#cartSubtotal').textContent=fmt(sub);
    if(totalDisc>0){$('#discountRow').style.display='flex';$('#cartDiscount').textContent='-'+fmt(totalDisc);}else{$('#discountRow').style.display='none';}
    $('#cartShip').textContent=ship===0?'Free':fmt(ship);
    $('#cartGrand').textContent=fmt(Math.max(0, sub - totalDisc) + ship);
}

// ---- Wishlist ----
function toggleWish(id){
    const p=PRODUCTS.find(x=>x.id===id);
    if(!p)return;
    const i=wishlist.indexOf(id);
    if(i>-1){wishlist.splice(i,1);toast(p.name+' removed from wishlist','info');}
    else{wishlist.push(id);toast(p.name+' added to wishlist!');}
    save();$('#wishlistCount').textContent=wishlist.length;$('#wishTotal').textContent=wishlist.length;
    renderProds();renderDeals();renderTrending();updateWishlistDrawer();
}

function updateWishlistDrawer(){
    if(!wishlist.length){$('#wishEmpty').style.display='flex';$('#wishList').innerHTML='';return;}
    $('#wishEmpty').style.display='none';
    $('#wishList').innerHTML=wishlist.map(id=>{
        const p=PRODUCTS.find(x=>x.id===id);
        if(!p)return '';
        return `<div class="cart-item"><div class="cart-item-img">${prodImgHTML(p)}</div><div class="cart-item-info">
            <div class="cart-item-name">${p.name}</div>
            <div class="cart-item-variant">${p.cat}</div>
            <div class="cart-item-row"><span class="cart-item-price">${fmt(p.price)}</span>
            <button class="btn btn-sm btn-primary" onclick="addCart(${p.id});toggleWish(${p.id})"><i class="fas fa-shopping-cart"></i> Add</button></div>
        </div><button class="cart-rm" onclick="toggleWish(${p.id})"><i class="fas fa-trash-alt"></i></button></div>`;
    }).join('');
}

// ---- Recently Viewed ----
function addRecentlyViewed(id){
    recentlyViewed=recentlyViewed.filter(x=>x!==id);
    recentlyViewed.unshift(id);
    if(recentlyViewed.length>8)recentlyViewed=recentlyViewed.slice(0,8);
    save();renderRecentlyViewed();
}
function renderRecentlyViewed(){
    const sec=$('#recently-viewed');
    if(!sec)return;
    if(!recentlyViewed.length){sec.style.display='none';return;}
    sec.style.display='block';
    $('#recentlyViewedRow').innerHTML=recentlyViewed.map(id=>{const p=PRODUCTS.find(x=>x.id===id);return p?prodCard(p):'';}).join('');
}

// ---- Modal ----
function openModal(id){
    const p=PRODUCTS.find(x=>x.id===id);
    if(!p)return;
    modalProduct=p;
    addRecentlyViewed(id);
    const imgHTML=p.image?`<img src="${p.image}" alt="${p.name}" class="modal-img-inner-zoom" style="width:100%;height:100%;object-fit:contain;">`:`<span style="font-size:6rem">${p.emoji}</span>`;
    $('#modalImg').innerHTML=imgHTML;
    // Only show real thumbnail for the actual image; other slots show angle icons
    // Build gallery thumbs from available media
    let thumbs = [];
    if(p.image) thumbs.push({type:'img', src:p.image, label:'Main'});
    if(p.image2) thumbs.push({type:'img', src:p.image2, label:'Angle 2'});
    else thumbs.push({type:'placeholder', icon:'fa-camera', label:'Angle 2'});
    if(p.image3) thumbs.push({type:'img', src:p.image3, label:'Angle 3'});
    else thumbs.push({type:'placeholder', icon:'fa-camera-retro', label:'Angle 3'});
    if(p.video) thumbs.push({type:'video', src:p.video, label:'Video'});
    else thumbs.push({type:'placeholder', icon:'fa-video', label:'Video'});

    $('#modalThumbs').innerHTML = thumbs.map((t,i) => {
        if(t.type === 'img') return `<div class="modal-thumb${i===0?' active':''}" onclick="swapModalImg('${t.src.replace(/'/g,"\\'")}','img')" title="${t.label}"><img src="${t.src}" style="width:100%;height:100%;object-fit:cover;"></div>`;
        if(t.type === 'video') return `<div class="modal-thumb" onclick="swapModalImg('${t.src.replace(/'/g,"\\'")}','video')" title="Play Video" style="background:rgba(239,68,68,0.1);"><i class="fas fa-play-circle" style="font-size:1.4rem;color:var(--primary)"></i></div>`;
        return `<div class="modal-thumb" style="opacity:0.35;pointer-events:none;" title="${t.label}"><i class="fas ${t.icon}" style="font-size:1rem;color:var(--gray-400)"></i></div>`;
    }).join('');
    if(!p.image) {
        $('#modalThumbs').innerHTML=[1,2,3].map((x,i)=>`<div class="modal-thumb${i===0?' active':''}">${p.emoji}</div>`).join('');
    }
    const d=p.old?Math.round((1-p.price/p.old)*100):0;
    $('#modalBadge').textContent=p.badge==='sale'?d+'% OFF':p.badge==='new'?'New':'Hot 🔥';
    $('#modalBadge').className='modal-badge '+(p.badge==='sale'?'badge-sale':p.badge==='new'?'badge-new':'badge-hot');
    $('#modalTitle').textContent=p.name;
    $('#modalRating').innerHTML=stars(p.rating)+`<span>${p.rating} · ${(p.revs||0).toLocaleString()} reviews</span>`;
    
    let basePrice = p.price;
    if (isGiftCardApplicable(p)) {
        let effPrice = Math.max(0, p.price - activeGiftCard.value);
        let oldHtml = `<span class="was" style="text-decoration:line-through;opacity:0.6">${fmt(p.price)}</span>`;
        let giftHtml = `<span class="off" style="color:#ef4444; border:1px solid #ef4444; padding:2px 4px; border-radius:4px; margin-left:4px;">-${fmt(activeGiftCard.value)} Gift Card</span>`;
        if (p.old) oldHtml += `<span class="was" style="text-decoration:line-through;opacity:0.4;font-size:0.8em">${fmt(p.old)}</span>`;
        $('#modalPriceArea').innerHTML=`<span class="now" style="color:#ef4444; font-weight:900;">${fmt(effPrice)}</span>${oldHtml}${giftHtml}`;
    } else {
        $('#modalPriceArea').innerHTML=`<span class="now">${fmt(p.price)}</span>${p.old?`<span class="was">${fmt(p.old)}</span><span class="off">Save ${d}%</span>`:''}`;
    }
    $('#modalDesc').textContent=p.desc;
    $('#modalSku').textContent=p.sku;
    $('#modalCat').textContent=p.cat.charAt(0).toUpperCase()+p.cat.slice(1);
    
    const vCount = Math.floor(Math.random() * 40) + 12;
    const d1 = new Date(); d1.setDate(d1.getDate() + 3);
    const d2 = new Date(); d2.setDate(d2.getDate() + 5);
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const delStr = `${months[d1.getMonth()]} ${d1.getDate()} - ${months[d2.getMonth()]} ${d2.getDate()}`;
    
    $('#modalStock').innerHTML = `${p.stock>0?'In Stock ('+p.stock+' available)':'Out of Stock'}</div><div><span class="meta-label">Est. Delivery:</span><span class="meta-val">${delStr}</span></div><div style="margin-top:8px; padding:6px; background:var(--primary-light); color:var(--primary); font-size:0.8rem; font-weight:700; border-radius:4px;"><i class="fas fa-eye"></i> ${vCount} people are viewing this right now</div>`;
    
    if(p.colors&&p.colors.length){$('#modalColors').style.display='block';$('#colorRow').innerHTML=p.colors.map((c,i)=>`<div class="clr-opt${i===0?' sel':''}" style="background:${c}" data-c="Color Variant ${i+1}"></div>`).join('');}
    else $('#modalColors').style.display='none';
    if(p.sizes&&p.sizes.length){$('#modalSizes').style.display='block';$('#sizeRow').innerHTML=p.sizes.map((s,i)=>`<div class="sz-opt${i===0?' sel':''}" data-s="${s}">${s}</div>`).join('');}
    else $('#modalSizes').style.display='none';
    $('#qtyVal').value=1;
    const w=wishlist.includes(p.id);$('#modalWish').style.color=w?'#ef4444':'';
    
    // Subscriptions & Points
    const pts = Math.floor(p.price * 10);
    if($('#modalEarnPoints')) $('#modalEarnPoints').textContent = pts.toLocaleString();
    if($('#subOneTimePrice')) $('#subOneTimePrice').textContent = fmt(p.price);
    if($('#subSavePrice')) $('#subSavePrice').textContent = fmt(p.price * 0.9);
    
    $('#modal').classList.add('open');document.body.style.overflow='hidden';
}
function closeModal(){$('#modal').classList.remove('open');document.body.style.overflow='';}
function swapModalImg(src, type) {
    const container = $('#modalImg');
    // Remove active from all thumbs
    $$('.modal-thumb').forEach(t => t.classList.remove('active'));
    // Find the clicked thumb and activate it
    event.target.closest('.modal-thumb')?.classList.add('active');
    if(type === 'video') {
        // Check if YouTube
        const ytMatch = src.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
        if(ytMatch) {
            container.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1" style="width:100%;height:100%;border:none;border-radius:8px;" allow="autoplay" allowfullscreen></iframe>`;
        } else {
            container.innerHTML = `<video src="${src}" controls autoplay style="width:100%;height:100%;object-fit:contain;border-radius:8px;"></video>`;
        }
    } else {
        container.innerHTML = `<img src="${src}" alt="Product" class="modal-img-inner-zoom" style="width:100%;height:100%;object-fit:contain;">`;
    }
}

// ---- Hero Slider ----
async function fetchBanners() {
    try {
        const res = await fetch(`/api/banners?t=${Date.now()}`);
        const json = await res.json();
        if (json.data) {
            const bytes = CryptoJS.AES.decrypt(json.data, _k);
            const banners = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
            renderBanners(banners);
        }
    } catch(e) { console.warn('Banners API error'); }
}

function renderBanners(banners) {
    if (!banners || !banners.length) return;
    const slidesContainer = $('#heroSlides');
    slidesContainer.innerHTML = banners.map((b, i) => `
        <div class="hero-slide ${i===0?'active':''}" style="background:${b.bg};">
            <div class="container hero-slide-inner">
                <div class="hero-text">
                    ${b.tag ? `<span class="hero-tag">${b.tag}</span>` : ''}
                    <h1>${b.title}</h1>
                    <p>${b.desc}</p>
                    <div class="hero-btns">
                        ${b.btn1Text ? `<a href="${b.btn1Link}" class="btn btn-primary">${b.btn1Text}</a>` : ''}
                        ${b.btn2Text ? `<a href="${b.btn2Link}" class="btn btn-outline">${b.btn2Text}</a>` : ''}
                    </div>
                </div>
                <!-- Support images or emojis -->
                <div class="hero-image">${b.image ? `<img src="${b.image}" style="max-height:300px">` : (b.emoji || '✨')}</div>
            </div>
        </div>
    `).join('');
    
    // Re-init slider
    clearInterval(heroTimer);
    const dots = $('#heroDots'); dots.innerHTML = '';
    const slides = $$('.hero-slide');
    if(slides.length > 1) {
        slides.forEach((_,i)=>{const d=document.createElement('div');d.className='hero-dot'+(i===0?' active':'');d.onclick=()=>goSlide(i);dots.appendChild(d);});
        heroTimer=setInterval(()=>goSlide((heroIdx+1)%slides.length),5000);
    }
}

function initHero(){
    const slides=$$('.hero-slide');const dots=$('#heroDots');
    if(slides.length <= 1) return;
    slides.forEach((_,i)=>{const d=document.createElement('div');d.className='hero-dot'+(i===0?' active':'');d.onclick=()=>goSlide(i);dots.appendChild(d);});
    heroTimer=setInterval(()=>goSlide((heroIdx+1)%slides.length),5000);
}
function goSlide(i){
    heroIdx=i;$('#heroSlides').style.transform=`translateX(-${i*100}%)`;
    $$('.hero-dot').forEach((d,j)=>d.classList.toggle('active',j===i));
}

// ---- Live Layout Controller ----
async function fetchLayout() {
    try {
        const res = await fetch(`/api/layout?t=${Date.now()}`);
        const data = await res.json();
        if (data && data.success && data.layout) {
            applyLayout(data.layout);
        }
    } catch(e) { console.warn('Layout API error'); }
}

function applyLayout(layoutArr) {
    const layoutMain = $('#layoutMain');
    if(!layoutMain) return;
    
    const sectionMap = {
        'hero': 'home',
        'categories': 'categories',
        'deals': 'deals',
        'products': 'products',
        'vendors': 'vendors',
        'trending': 'trending',
        'reviews': 'reviews'
    };
    
    layoutArr.forEach((key, index) => {
        const id = sectionMap[key];
        const el = $(`#${id}`);
        if(el) {
            el.style.order = index * 10;
            // Automatically anchor supplementary sections
            if(key === 'hero' && $('.features-strip')) $('.features-strip').style.order = (index * 10) + 1;
            if(key === 'trending' && $('#recently-viewed')) $('#recently-viewed').style.order = (index * 10) + 1;
        }
    });
}

// ---- Deal Timer ----
function tickTimer(){
    const n=new Date(),e=new Date(n);e.setHours(23,59,59,999);const d=e-n;
    const h=Math.floor(d/36e5),m=Math.floor((d%36e5)/6e4),s=Math.floor((d%6e4)/1e3);
    $('#dealTimer').textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}

// ---- Gift Cards System ----
let gifttabData = [];
async function fetchGiftCards() {
    try {
        const res = await fetch(`/api/giftcards?t=${Date.now()}`);
        const obj = await res.json();
        if(obj.data) {
            try {
                const bytes = CryptoJS.AES.decrypt(obj.data, _k);
                gifttabData = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
            } catch(decErr) {
                console.warn('Gift card decryption error:', decErr);
                gifttabData = [];
            }
            renderGiftCards();
        }
    } catch(e) { console.warn('Giftcards API error:', e); }
}

function openGiftCards() {
    const modal = document.getElementById('giftCardsModal');
    if(!modal) { console.error('giftCardsModal element not found!'); return; }
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    if(!gifttabData || !gifttabData.length) fetchGiftCards();
    else renderGiftCards();
}
function closeGiftCards() {
    const modal = document.getElementById('giftCardsModal');
    if(modal) modal.classList.remove('open');
    document.body.style.overflow = '';
}

function toggleGiftCard(id) {
    if (activeGiftCard && activeGiftCard.id === id) {
        activeGiftCard = null;
        toast('Gift card removed', 'info');
    } else {
        const c = gifttabData.find(x => x.id === id);
        if (c) {
            activeGiftCard = c;
            toast(`${c.name} applied! Prices updated live.`, 'success');
        }
    }
    localStorage.setItem('se_active_giftcard', JSON.stringify(activeGiftCard));
    renderAll();
    updateCart();
    renderGiftCards();
    if (modalProduct) {
        openModal(modalProduct.id); // re-render modal if open
    }
}

function renderGiftCards() {
    const grid = document.getElementById('giftCardsGrid');
    if(!grid) return;
    if(!gifttabData || gifttabData.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem;background:var(--gray-50);border:2px dashed var(--gray-300);border-radius:20px;">
            <i class="fas fa-gift fa-3x" style="color:var(--gray-300);margin-bottom:1rem;opacity:0.5"></i>
            <h4 style="color:var(--gray-500)">Check back soon for upcoming digital gift cards!</h4>
        </div>`;
        return;
    }
    
    // Add dynamic CSS for better mobile responsive display
    if(!document.getElementById('giftcardStyles')) {
        const style = document.createElement('style');
        style.id = 'giftcardStyles';
        style.innerHTML = `
            .giftcard-ui {
                position: relative; border-radius: 20px; padding: 25px; box-shadow: 0 10px 30px rgba(0,0,0,0.1); 
                overflow: hidden; transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); 
                cursor: pointer; min-height: 200px; display: flex; flex-direction: column; justify-content: space-between;
                transform-origin: center;
            }
            .giftcard-ui:hover { transform: scale(1.02) translateY(-6px); box-shadow: 0 15px 40px rgba(0,0,0,0.2); }
            .giftcard-ui.active { border: 3px solid var(--text-primary); transform: scale(1.02); box-shadow: 0 0 25px var(--primary); }
            @media(max-width: 600px) {
                .giftcard-ui { padding: 20px; min-height: 180px; }
                .giftcard-ui h3 { font-size: 1.3rem !important; }
            }
        `;
        document.head.appendChild(style);
    }
    
    grid.innerHTML = gifttabData.map(c => {
        const isApplied = activeGiftCard && activeGiftCard.id === c.id;
        return `
        <div class="giftcard-ui ${isApplied ? 'active' : ''}" style="background:linear-gradient(135deg, ${c.bg1}, ${c.bg2}); color:${c.textColor};" 
             onclick="toggleGiftCard('${c.id}')">
            
            <div style="position:absolute; top:-40px; right:-40px; width:150px; height:150px; background:white; opacity:0.1; border-radius:50%; pointer-events:none;"></div>
            <div style="position:absolute; bottom:-60px; left:-20px; width:120px; height:120px; background:white; opacity:0.05; border-radius:50%; pointer-events:none;"></div>
            
            ${isApplied ? `<div style="position:absolute; top:12px; right:12px; background:white; color:${c.bg2}; font-weight:900; padding:4px 10px; border-radius:12px; font-size:0.75rem; box-shadow:0 4px 10px rgba(0,0,0,0.2); z-index:2;"><i class="fas fa-check-circle"></i> APPLIED</div>` : ''}
            
            <div style="position:relative; z-index:1;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:15px">
                    <div style="display:flex; align-items:center; gap:8px; background: rgba(255,255,255,0.15); backdrop-filter:blur(8px); padding:6px 14px; border-radius:50px;">
                        <img src="https://www.google.com/s2/favicons?sz=128&domain=${c.providerUrl}" 
                             style="width:24px; height:24px; border-radius:50%; background:#fff; padding:3px; box-shadow:0 4px 10px rgba(0,0,0,0.1)" 
                             onerror="this.src='https://cdn-icons-png.flaticon.com/512/1048/1048953.png'">
                        <span style="font-weight:700; letter-spacing:0.5px; font-size:0.85rem">${c.providerName || c.providerUrl.split('.')[0].toUpperCase()}</span>
                    </div>
                </div>
                
                <h3 style="font-size:1.6rem; margin:0; font-weight:800; line-height:1.2; text-shadow:0 2px 10px rgba(0,0,0,0.15); word-wrap: break-word;">${c.name}</h3>
                <p style="opacity:0.7; margin:6px 0 0 0; font-size:0.8rem; font-weight:500;">Valid at any ${c.providerUrl} outlet.</p>
            </div>
            
            <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:20px; position:relative; z-index:1;">
                <div style="display:flex; flex-direction:column;">
                    <span style="font-size:0.65rem; text-transform:uppercase; letter-spacing:1px; opacity:0.8; margin-bottom:4px; font-weight:700;">Card Value</span>
                    <span style="font-size:2rem; font-weight:900; line-height:1; letter-spacing:-1px; text-shadow:0 2px 10px rgba(0,0,0,0.2);">${fmt(c.value)}</span>
                </div>
                <div style="text-align:right">
                    <button style="background:white; color:${c.bg2}; font-weight:800; border:none; padding:8px 16px; border-radius:50px; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 15px rgba(0,0,0,0.15); transition:all 0.3s; font-size:0.85rem;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
                        ${isApplied ? 'Remove' : 'Use Now'}
                    </button>
                </div>
            </div>
        </div>
    `;
    }).join('');
}

// ---- Search ----
window.slideRow = function(id, dir) {
    const row = document.getElementById(id);
    if(row) row.scrollBy({ left: dir * 300, behavior: 'smooth' });
}

function doSearch(q){
    const dd=$('#searchDropdown');
    if(!q.trim()){dd.classList.remove('open');dd.innerHTML='';return;}
    const ql=q.toLowerCase();
    const res=PRODUCTS.filter(p=>p.name.toLowerCase().includes(ql)||p.cat.includes(ql));
    if(res.length){
        dd.innerHTML=res.map(p=>{
            const hName = p.name.replace(new RegExp(`(${ql})`, 'gi'), '<span class="search-highlight">$1</span>');
            return `<div class="sd-item" onclick="closeSearch();openModal(${p.id})"><div class="sd-item-icon">${prodImgHTML(p)}</div><div class="sd-item-info"><h4>${hName}</h4><span>${fmt(p.price)}</span></div></div>`
        }).join('');
        dd.classList.add('open');
    } else {dd.innerHTML='<div style="padding:20px;text-align:center;color:#9ca3af;">No results found</div>';dd.classList.add('open');}
}
function closeSearch(){$('#searchDropdown').classList.remove('open');}

// ---- Checkout ----
function openCheckout(){
    if(!cart.length){toast('Your cart is empty!','error');return;}
    $('#cartDrawer').classList.remove('open');$('#cartBackdrop').classList.remove('show');
    goCheckoutStep(1);
    
    $('#checkoutItems').innerHTML=cart.map(c=>{
        const p=PRODUCTS.find(x=>x.id===c.id);
        if(!p)return '';
        let itemEffPrice = isGiftCardApplicable(p) ? Math.max(0, p.price - activeGiftCard.value) : p.price;
        let priceHtml = fmt(itemEffPrice*c.qty);
        if(itemEffPrice !== p.price) {
            priceHtml = `<span style="text-decoration:line-through;opacity:0.6;font-size:0.8em">${fmt(p.price*c.qty)}</span> <span style="color:#ef4444;font-weight:bold">${priceHtml}</span>`;
        }
        return `<div class="co-item"><div class="co-item-img">${prodImgHTML(p)}</div><div class="co-item-info"><div class="co-item-name">${p.name}</div><div class="co-item-meta">Qty: ${c.qty}${c.size?' · Size: '+c.size:''}</div></div><div class="co-item-price">${priceHtml}</div></div>`;
    }).join('');
    
    // Subtotal calculations mirroring cart update logic
    const oldSub=getCartSubtotal();
    let effSub = cart.reduce((s,c)=> {
        const p=PRODUCTS.find(x=>x.id===c.id);
        let effPrice = activeGiftCard ? Math.max(0, p.price - activeGiftCard.value) : p.price;
        return s + effPrice * c.qty;
    }, 0);
    
    let totalDisc = oldSub - effSub + getDiscount(effSub);
    $('#coSubtotal').textContent=fmt(oldSub);
    
    if(totalDisc>0){
        $('#coDiscountRow').style.display='flex';
        $('#coDiscount').textContent='-'+fmt(totalDisc);
    }else{
        $('#coDiscountRow').style.display='none';
    }
    
    $('#coShipping').textContent='Free';
    let taxable = Math.max(0, oldSub - totalDisc);
    let tax = taxable * 0.08;
    $('#coTax').textContent=fmt(tax);
    $('#coTotal').textContent=fmt(taxable + tax);
    $('#checkoutModal').classList.add('open');document.body.style.overflow='hidden';
}

function goCheckoutStep(n){
    ['stepShipping','stepPayment','stepConfirm','stepSuccess'].forEach(id=>$('#'+id).style.display='none');
    if(n===1)$('#stepShipping').style.display='block';
    else if(n===2)$('#stepPayment').style.display='block';
    else if(n===3)$('#stepConfirm').style.display='block';
    else if(n===4)$('#stepSuccess').style.display='block';
    $$('.checkout-steps .step').forEach(s=>{const sn=+s.dataset.step;s.classList.remove('active','done');if(sn<n)s.classList.add('done');else if(sn===n)s.classList.add('active');});
}

function closeCheckout(){$('#checkoutModal').classList.remove('open');document.body.style.overflow='';}

// ---- Init ----
document.addEventListener('DOMContentLoaded',async ()=>{
    // Apply theme immediately
    applyTheme(false);
    
    await fetchLayout();
    await fetchGiftCards();
    await fetchProducts();
    await fetchBanners();
    connectLiveUpdates();
    renderAll();updateCart();updateWishlistDrawer();
    $('#wishlistCount').textContent=wishlist.length;$('#wishTotal').textContent=wishlist.length;
    initHero();tickTimer();setInterval(tickTimer,1000);

    // Theme toggle
    $('#themeToggle').addEventListener('click', toggleTheme);

    // Scroll
    window.addEventListener('scroll',()=>{
        $('#header').classList.toggle('scrolled',window.scrollY>10);
        $('#scrollTop').classList.toggle('show',window.scrollY>400);
        let winScroll = document.body.scrollTop || document.documentElement.scrollTop;
        let height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        if($('#scrollProgressBar')) $('#scrollProgressBar').style.width = (winScroll / height) * 100 + "%";
    });
    $('#scrollTop').addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
    
    // Ripple effect on buttons
    document.addEventListener('click', e => {
        const btn = e.target.closest('.btn');
        if(btn) {
            const ripple = document.createElement('span');
            ripple.classList.add('btn-ripple');
            const rect = btn.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            ripple.style.width = ripple.style.height = `${size}px`;
            ripple.style.left = `${e.clientX - rect.left - size/2}px`;
            ripple.style.top = `${e.clientY - rect.top - size/2}px`;
            btn.appendChild(ripple);
            setTimeout(() => ripple.remove(), 600);
        }
    });

    // Cursor-tracking image zoom in product modal
    const modalImgEl = document.getElementById('modalImg');
    if(modalImgEl) {
        modalImgEl.addEventListener('mousemove', e => {
            const rect = modalImgEl.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            const inner = modalImgEl.querySelector('.modal-img-inner-zoom');
            if(inner) inner.style.transformOrigin = `${x}% ${y}%`;
            modalImgEl.classList.add('zoomed');
        });
        modalImgEl.addEventListener('mouseleave', () => {
            modalImgEl.classList.remove('zoomed');
            const inner = modalImgEl.querySelector('.modal-img-inner-zoom');
            if(inner) inner.style.transformOrigin = 'center center';
        });
    }

    // Search
    const si=$('#searchInput'),dd=$('#searchDropdown');
    si.addEventListener('input',e=>doSearch(e.target.value));
    si.addEventListener('focus',()=>{if(si.value)doSearch(si.value);});
    document.addEventListener('click',e=>{if(!e.target.closest('.search-bar')&&!e.target.closest('.search-dropdown'))closeSearch();});
    const posDD=()=>{const sb=$('#searchBar');const r=sb.getBoundingClientRect();dd.style.position='fixed';dd.style.top=r.bottom+'px';dd.style.left=r.left+'px';dd.style.right=(window.innerWidth-r.right)+'px';};
    si.addEventListener('focus',posDD);window.addEventListener('resize',posDD);

    // Cart drawer
    $('#cartBtn').addEventListener('click',e=>{e.preventDefault();$('#cartDrawer').classList.add('open');$('#cartBackdrop').classList.add('show');document.body.style.overflow='hidden';});
    const closeCart=()=>{$('#cartDrawer').classList.remove('open');$('#cartBackdrop').classList.remove('show');document.body.style.overflow='';};
    $('#cartCloseBtn').addEventListener('click',closeCart);
    $('#cartBackdrop').addEventListener('click',closeCart);
    $('#cartShopNow').addEventListener('click',e=>{e.preventDefault();closeCart();});

    // Checkout button
    $('#checkoutBtn').addEventListener('click',openCheckout);

    // Coupon
    $('#couponApply').addEventListener('click',()=>{
        const code=$('#couponInput').value.trim().toUpperCase();
        const msg=$('#couponMsg');
        if(COUPONS[code]){couponApplied=code;msg.className='coupon-msg success';msg.textContent='✓ Coupon "'+code+'" applied!';updateCart();toast('Coupon applied!');}
        else{msg.className='coupon-msg error';msg.textContent='✗ Invalid coupon code';couponApplied=null;updateCart();}
    });

    // Wishlist drawer
    $('#wishlistBtn').addEventListener('click',e=>{e.preventDefault();$('#wishDrawer').classList.add('open');$('#wishBackdrop').classList.add('show');document.body.style.overflow='hidden';});
    const closeWish=()=>{$('#wishDrawer').classList.remove('open');$('#wishBackdrop').classList.remove('show');document.body.style.overflow='';};
    $('#wishCloseBtn').addEventListener('click',closeWish);
    $('#wishBackdrop').addEventListener('click',closeWish);
    $('#wishShopNow').addEventListener('click',e=>{e.preventDefault();closeWish();});

    // Account modal
    $('#accountBtn').addEventListener('click',e=>{e.preventDefault();$('#accountModal').classList.add('open');document.body.style.overflow='hidden';});
    $('#accountClose').addEventListener('click',()=>{$('#accountModal').classList.remove('open');document.body.style.overflow='';});
    $('#accountModal').addEventListener('click',e=>{if(e.target===$('#accountModal')){$('#accountModal').classList.remove('open');document.body.style.overflow='';}});
    $$('.auth-tab').forEach(tab=>tab.addEventListener('click',()=>{
        $$('.auth-tab').forEach(t=>t.classList.remove('active'));tab.classList.add('active');
        $('#loginPanel').style.display=tab.dataset.tab==='login'?'block':'none';
        $('#registerPanel').style.display=tab.dataset.tab==='register'?'block':'none';
    }));
    $('#loginForm').addEventListener('submit',e=>{e.preventDefault();toast('Signed in successfully!');$('#accountModal').classList.remove('open');document.body.style.overflow='';});
    $('#registerForm').addEventListener('submit',e=>{e.preventDefault();toast('Account created successfully!');$('#accountModal').classList.remove('open');document.body.style.overflow='';});
    $('#googleAuth').addEventListener('click',()=>{toast('Google sign-in initiated!','info');});
    $('#fbAuth').addEventListener('click',()=>{toast('Facebook sign-in initiated!','info');});

    // Mobile drawer
    $('#hamburger').addEventListener('click',()=>{$('#mobileDrawer').classList.add('open');$('#drawerBackdrop').classList.add('show');});
    const closeDrawer=()=>{$('#mobileDrawer').classList.remove('open');$('#drawerBackdrop').classList.remove('show');};
    $('#drawerClose').addEventListener('click',closeDrawer);
    $('#drawerBackdrop').addEventListener('click',closeDrawer);
    $$('.drawer-nav a').forEach(a=>a.addEventListener('click',closeDrawer));

    // Filters
    $$('.chip').forEach(c=>c.addEventListener('click',()=>{$$('.chip').forEach(x=>x.classList.remove('active'));c.classList.add('active');filter=c.dataset.cat;shown=8;renderProds();}));
    $('#sortBy').addEventListener('change',e=>{sort=e.target.value;renderProds();});
    $('#loadMore').addEventListener('click',()=>{shown+=4;renderProds();});

    // Hero arrows
    $('#heroPrev').addEventListener('click',()=>{clearInterval(heroTimer);goSlide((heroIdx-1+$$('.hero-slide').length)%$$('.hero-slide').length);heroTimer=setInterval(()=>goSlide((heroIdx+1)%$$('.hero-slide').length),5000);});
    $('#heroNext').addEventListener('click',()=>{clearInterval(heroTimer);goSlide((heroIdx+1)%$$('.hero-slide').length);heroTimer=setInterval(()=>goSlide((heroIdx+1)%$$('.hero-slide').length),5000);});

    // Product Modal
    $('#modalClose').addEventListener('click',closeModal);
    $('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))closeModal();});
    $('#qtyDown').addEventListener('click',()=>{const v=$('#qtyVal');v.value=Math.max(1,+v.value-1);});
    $('#qtyUp').addEventListener('click',()=>{const v=$('#qtyVal');v.value=+v.value+1;});
    $('#modalAddCart').addEventListener('click',()=>{if(modalProduct){addCart(modalProduct.id,+$('#qtyVal').value);closeModal();}});
    $('#modalWish').addEventListener('click',()=>{if(modalProduct)toggleWish(modalProduct.id);});
    $('#modalArTryOn')?.addEventListener('click', () => { $('#arOverlay').style.display='flex'; });
    $('#arCloseBtn')?.addEventListener('click', () => { $('#arOverlay').style.display='none'; });
    document.addEventListener('click',e=>{
        if(e.target.classList.contains('clr-opt')){$$('.clr-opt').forEach(c=>c.classList.remove('sel'));e.target.classList.add('sel');}
        if(e.target.classList.contains('sz-opt')){$$('.sz-opt').forEach(s=>s.classList.remove('sel'));e.target.classList.add('sel');}
    });
    document.addEventListener('click',e=>{const c=e.target.closest('.product-card');if(c&&!e.target.closest('button'))openModal(+c.dataset.id);});

    // Checkout flow
    $('#checkoutClose').addEventListener('click',closeCheckout);
    $('#checkoutModal').addEventListener('click',e=>{if(e.target===$('#checkoutModal'))closeCheckout();});
    $('#shippingForm').addEventListener('submit',e=>{
        e.preventDefault();goCheckoutStep(2);
        const method=document.querySelector('input[name=shipMethod]:checked').value;
        const shipCost=method==='express'?9.99:method==='overnight'?19.99:0;
        $('#coShipping').textContent=shipCost===0?'Free':fmt(shipCost);
        
        const oldSub=getCartSubtotal();
        let effSub = cart.reduce((s,c)=> {
            const p=PRODUCTS.find(x=>x.id===c.id);
            let effPrice = activeGiftCard ? Math.max(0, p.price - activeGiftCard.value) : p.price;
            return s + effPrice * c.qty;
        }, 0);
        let totalDisc = oldSub - effSub + getDiscount(effSub);
        
        let taxable = Math.max(0, oldSub - totalDisc);
        let tax = taxable * 0.08;
        $('#coTotal').textContent=fmt(taxable + tax + shipCost);
    });
    $('#paymentForm').addEventListener('submit',e=>{
        e.preventDefault();
        $('#confirmShipping').innerHTML=`<h4><i class="fas fa-truck"></i> Shipping To</h4><p>${$('#shipFirst').value} ${$('#shipLast').value}<br>${$('#shipAddress').value}<br>${$('#shipCity').value}, ${$('#shipZip').value}<br>${$('#shipCountry').value}<br>${$('#shipEmail').value} · ${$('#shipPhone').value}</p>`;
        const payMethod=document.querySelector('input[name=payMethod]:checked').value;
        $('#confirmPayment').innerHTML=`<h4><i class="fas fa-credit-card"></i> Payment</h4><p>${payMethod==='card'?'Credit/Debit Card ending in ****'+($('#cardNum').value.slice(-4)||'0000'):'PayPal'}</p>`;
        goCheckoutStep(3);
    });
    $('#backToShipping').addEventListener('click',()=>goCheckoutStep(1));
    $('#backToPayment').addEventListener('click',()=>goCheckoutStep(2));
    $('#placeOrderBtn').addEventListener('click', async ()=>{
        const btn = $('#placeOrderBtn');
        const origText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Processing Payment...';
        btn.disabled = true;
        btn.style.opacity = '0.7';

        // Simulate secure API call to a payment gateway (e.g., Stripe)
        await new Promise(r => setTimeout(r, 2500));

        const orderNum='SE-'+Date.now().toString().slice(-8);
        $('#orderNum').textContent=orderNum;
        goCheckoutStep(4);
        cart=[];couponApplied=null;save();updateCart();
        $('#couponInput').value='';$('#couponMsg').textContent='';
        
        btn.innerHTML = origText;
        btn.disabled = false;
        btn.style.opacity = '1';
    });
    $('#continueShopping').addEventListener('click',()=>{closeCheckout();window.scrollTo({top:0,behavior:'smooth'});});

    // Card number formatting
    $('#cardNum').addEventListener('input',e=>{let v=e.target.value.replace(/\D/g,'').slice(0,16);e.target.value=v.replace(/(\d{4})(?=\d)/g,'$1 ');});
    $('#cardExp').addEventListener('input',e=>{let v=e.target.value.replace(/\D/g,'').slice(0,4);if(v.length>=3)v=v.slice(0,2)+'/'+v.slice(2);e.target.value=v;});

    // Newsletter
    $('#newsletterForm').addEventListener('submit',e=>{e.preventDefault();toast('Subscribed! Check your email for 15% off.');e.target.reset();});

    // Courier Map
    $('#showMapBtn')?.addEventListener('click', () => {
        const map = $('#miniCourierMap');
        if (map) { map.style.display = map.style.display==='none' ? 'block' : 'none'; toast('Fetching LIVE GPS coordinates...', 'info'); }
    });
    
    // Region / Currency Selection
    $('#regionSelector')?.addEventListener('click', e => {
        e.stopPropagation();
        const drop = $('#regionDropdown');
        if (drop) drop.style.display = drop.style.display === 'flex' ? 'none' : 'flex';
    });
    $$('.region-opt').forEach(opt => {
        opt.addEventListener('click', e => {
            e.stopPropagation();
            currentCurrency.code = opt.dataset.c;
            currentCurrency.symbol = opt.dataset.s;
            currentCurrency.rate = parseFloat(opt.dataset.r);
            $('#currentRegionText').textContent = opt.textContent.replace(/[^\x00-\x7F]/g, "").trim(); // Remove emoji
            $('#regionDropdown').style.display = 'none';
            // Re-render everything
            renderAll(); updateCart(); updateWishlistDrawer();
            toast(`Currency changed to ${currentCurrency.code}`);
        });
    });
    // Hover effect for options
    $$('.region-opt').forEach(opt => {
        opt.addEventListener('mouseover', () => opt.style.background='var(--bg-hover)');
        opt.addEventListener('mouseout', () => opt.style.background='');
    });

    // FOMO Popups Activity Feed
    const fomoNames = ['Sarah from New York', 'James from London', 'Emily from Toronto', 'David from Sydney', 'Lisa from Berlin', 'Mike from Austin'];
    setInterval(() => {
        if (!PRODUCTS.length || document.hidden) return;
        const p = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)];
        const n = fomoNames[Math.floor(Math.random() * fomoNames.length)];
        const time = Math.floor(Math.random() * 15) + 1;
        
        const w=$('#toastWrap');
        const t=document.createElement('div');
        t.className=`toast`;
        t.style.borderLeft = '4px solid var(--primary)';
        t.innerHTML=`<div style="display:flex;align-items:center;gap:10px;"><img src="${p.image||''}" style="width:40px;height:40px;object-fit:cover;border-radius:5px" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\'></svg>'"><div><strong style="color:var(--text-primary);font-size:0.8rem">${n} purchased</strong><br><span style="font-size:0.75rem">${p.name} <span style="color:var(--text-muted);font-weight:bold">${time}m ago</span></span></div></div>`;
        w.appendChild(t);
        setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),300);},5000);
    }, 28000);

    // ESC key
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();closeCart();closeDrawer();closeSearch();closeWish();closeCheckout();closeGiftCards();$('#accountModal').classList.remove('open');$('#arOverlay').style.display='none';$('#regionDropdown').style.display='none';document.body.style.overflow='';}});

    // Modal click out
    $('#giftCardsModal')?.addEventListener('click', e => { if(e.target === $('#giftCardsModal')) closeGiftCards(); });

    // Anti-devtools (basic)
    document.addEventListener('contextmenu',e=>e.preventDefault());
    
    // Auto-close dropdowns
    document.addEventListener('click', () => {
        if ($('#regionDropdown')) $('#regionDropdown').style.display = 'none';
    });
});
