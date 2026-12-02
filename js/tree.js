/* Bố cục cây gia phả: 2 chiều hiển thị 
 - 'lr' (Ngang): tầng chạy từ trái sang phải, thẻ đôi xếp dọc 
 - 'td' (Dọc): tầng chạy từ trên xuống, thẻ đôi xếp ngang 
 Mặc định mở hết; có thu gọn/mở rộng nhánh, ẩn con gái đã có chồng, kéo + chụm để zoom. */ 
const Tree = (() => { 
 const CW = 130, PH = 112, PAD = 24; // kích thước 1 ô người 
 const SVGNS = 'http://www.w3.org/2000/svg'; 

 let layout = { roots: [], width: 0, height: 0, pos: new Map() }; 
 let view = { s: 1, x: 0, y: 0 }; 
 let viewport, stage, svg, cardsEl; 
 let onSelect, onToggle; 
 let orient = 'lr'; 
 const collapsed = new Set(); // các nút bị thu gọn (mặc định: không có) 

 const byBirth = (a, b) => (a.birth || '9999').localeCompare(b.birth || '9999') || a.name.localeCompare(b.name); 

 function defaultAvatar(gender) { 
 const bg = gender === 'female' ? '#f5c6d8' : '#bcd7f5'; 
 const fg = gender === 'female' ? '#c2557f' : '#4a7fc1'; 
 const t = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/><circle cx="50" cy="38" r="18" fill="${fg}"/><path d="M14 100c0-24 16-38 36-38s36 14 36 38z" fill="${fg}"/></svg>`; 
 return 'data:image/svg+xml;utf8,' + encodeURIComponent(t); 
 } 
 
// Ảnh: link riêng (photo) hoặc images/<ID>.jpg; thiếu file thì dùng ảnh đại diện. Nhớ id lỗi để khỏi tải lại. 
 const failedPhotos = new Set(); 
function setPhoto(img, p) { 
 if (failedPhotos.has(p.id)) { img.src = defaultAvatar(p.gender); return; } 
 const urls = Store.photoUrls(p); 
 let i = 0; 
 img.onerror = () => { // thử đuôi tiếp theo, hết thì dùng ảnh đại diện 
 if (++i < urls.length) { img.src = urls[i]; return; } 
 failedPhotos.add(p.id); img.onerror = null; img.src = defaultAvatar(p.gender); 
 }; 
 img.src = urls[0]; 
}
 // Tiền tố (ông, bà, ...) hiện dạng nhãn nhỏ màu riêng để khác với tên 
 function prefixTag(p) { 
 return p.prefix ? el('span', 'prefix', p.prefix) : null; 
 } 
 function nameEl(p) { 
 const d = el('div', 'name'); 
 const t = prefixTag(p); 
 if (t) d.append(t); 
 d.append(p.name.trim().split(/\s+/).pop());
 return d; 
 }
 const yearOf = d => (d ? d.slice(0, 4) : ''); 
 function lifeText(p) { 
 const b = yearOf(p.birth), d = yearOf(p.death); 
 if (!b && !d) return ''; 
 return (b || '?') + (d ? ' – ' + d : ''); 
 } 

 // Đời thứ mấy tính từ tổ tiên (người không có cha mẹ = đời 1) 
 const genCache = new Map(); 
 function genOf(p) { 
 if (genCache.has(p.id)) return genCache.get(p.id); 
 const parent = p.parents.map(Store.get).find(Boolean); 
 const g = parent ? genOf(parent) + 1 : 1; 
 genCache.set(p.id, g); 
 return g; 
 } 
 // Con gái ruột từ đời 2 trở xuống đã có chồng -> thuộc họ nhà chồng 
 const isMarriedDaughter = p => p.gender === 'female' && genOf(p) >= 2 && p.spouses.length > 0; 

 /* ---------- Xây cấu trúc ---------- */ 
 function buildForest(rootId, hideDaughters) { 
 const visited = new Set(); 
 const all = Store.all(); 

 function node(id) { 
 visited.add(id); 
 const p = Store.get(id); 
 const sp = []; 
 p.spouses.forEach(sid => { 
 const s = Store.get(sid); 
 if (s && !visited.has(sid)) { visited.add(sid); sp.push(s); } 
 }); 
 sp.sort(byBirth); 

 // 1 vợ/chồng: nam trước, nữ sau. Nhiều: người chung ở giữa. 
 let group; 
 if (sp.length === 0) group = [p]; 
 else if (sp.length === 1) group = (p.gender === 'female' && sp[0].gender === 'male') ? [sp[0], p] : [p, sp[0]]; 
 else { 
 const first = [], last = []; 
 sp.forEach((s, i) => (i % 2 === 0 ? last : first).push(s)); 
 group = [...first.reverse(), p, ...last]; 
 } 

 const n = { key: id, group, entry: group.findIndex(g => g.id === id), children: [] }; 

 // Con ruột gắn vào người mẹ (hoặc người cha/mẹ duy nhất có trong thẻ) 
 const kids = all.filter(c => !visited.has(c.id) && c.parents.some(pid => group.some(g => g.id === pid)) && 
 !(hideDaughters && isMarriedDaughter(c))) 
 .map(c => { 
 const inGroup = c.parents.filter(pid => group.some(g => g.id === pid)); 
 const anchorId = inGroup.find(pid => Store.get(pid).gender === 'female') || inGroup[0]; 
 return { c, anchor: group.findIndex(g => g.id === anchorId) }; 
 }) 
 .sort((a, b) => a.anchor - b.anchor || byBirth(a.c, b.c)); 

 kids.forEach(k => { 
 if (visited.has(k.c.id)) return; 
 n.children.push({ anchor: k.anchor, node: node(k.c.id) }); 
 }); 
 return n; 
 } 

 const roots = [];
if (rootId && Store.get(rootId)) { 
 roots.push(node(rootId)); 
 } else { 
 all.filter(p => p.parents.length === 0 && 
 !p.spouses.some(sid => (Store.get(sid) || { parents: [] }).parents.length > 0)) 
 .sort(byBirth).forEach(p => { if (!visited.has(p.id)) roots.push(node(p.id)); }); 
 all.slice().sort(byBirth).forEach(p => { if (!visited.has(p.id)) roots.push(node(p.id)); }); 
 } 
 return roots; 
 } 

 function prune(n, depth) { 
 n.depth = depth; 
 n.kidCount = n.children.length; 
 n.collapsed = n.kidCount > 0 && collapsed.has(n.key); 
 if (n.collapsed) n.children = []; 
 else n.children.forEach(c => prune(c.node, depth + 1)); 
 } 

 /* ---------- Bố cục trừu tượng: d = trục tầng, b = trục các nhánh ---------- */ 
 function measure(n, B, BG) { 
 n.gb = n.group.length * B; 
 n.children.forEach(c => measure(c.node, B, BG)); 
 n.cb = n.children.reduce((s, c) => s + c.node.b_, 0) + BG * Math.max(0, n.children.length - 1); 
 n.b_ = Math.max(n.gb, n.cb); 
 } 

 function place(n, b0, D, DG) { 
 n.d = PAD + n.depth * (D + DG); 
 let cur = b0 + (n.b_ - n.cb) / 2; 
 n.children.forEach(c => { place(c.node, cur, D, DG); cur += c.node.b_ + n.bg; }); 
 if (n.children.length) { 
 const f = n.children[0].node, l = n.children[n.children.length - 1].node; 
 const center = (f.b + f.gb / 2 + l.b + l.gb / 2) / 2; 
 n.b = Math.min(Math.max(center - n.gb / 2, b0), b0 + n.b_ - n.gb); 
 } else { 
 n.b = b0 + (n.b_ - n.gb) / 2; 
 } 
 } 

 const maxDepth = n => Math.max(n.depth, ...n.children.map(c => maxDepth(c.node))); 
 const setBg = (n, BG) => { n.bg = BG; n.children.forEach(c => setBg(c.node, BG)); }; 

 /* ---------- Vẽ ---------- */ 
 function el(tag, cls, text) { 
 const e = document.createElement(tag); 
 if (cls) e.className = cls; 
 if (text != null) e.textContent = text; 
 return e; 
 } 

 function render({ rootId, selectedId, orient: o, hideDaughters }) { 
 orient = o === 'td' ? 'td' : 'lr'; 
 const lr = orient === 'lr'; 
 const D = lr ? CW : PH, B = lr ? PH : CW; // cạnh theo trục tầng / trục nhánh của 1 ô 
 const DG = lr ? 64 : 56, BG = lr ? 20 : 24; 
 const pt = (d, b) => (lr ? { x: d, y: b } : { x: b, y: d }); 

 cardsEl.innerHTML = ''; 
 svg.innerHTML = ''; 
 genCache.clear(); 
 const roots = buildForest(rootId, hideDaughters); 
 roots.forEach(r => { prune(r, 0); setBg(r, BG); measure(r, B, BG); }); 
 let cursor = PAD; 
 roots.forEach(r => { place(r, cursor, D, DG); cursor += r.b_ + BG * 3; }); 
 const cols = roots.length ? Math.max(...roots.map(maxDepth)) + 1 : 1; 
 const dExtent = PAD * 2 + cols * D + (cols - 1) * DG; 
 const bExtent = Math.max(cursor - BG * 3 + PAD, 200); 
 const width = lr ? dExtent : bExtent, height = lr ? bExtent : dExtent; 
 layout = { roots, width, height, pos: new Map() };
stage.style.width = width + 'px'; 
 stage.style.height = height + 'px'; 
 svg.setAttribute('width', width); 
 svg.setAttribute('height', height); 

 function draw(n) { 
 const card = el('div', 'card ' + orient + (n.group.length > 1 ? ' couple' : '') + 
 (selectedId && n.group.some(g => g.id === selectedId) ? ' selected' : '')); 
 card.dataset.ids = n.group.map(g => g.id).join(','); 
 const p0 = pt(n.d, n.b); 
 card.style.left = p0.x + 'px'; 
 card.style.top = p0.y + 'px'; 
 card.style.width = (lr ? D : n.gb) + 'px'; 
 card.style.height = (lr ? n.gb : D) + 'px'; 

n.group.forEach((p, i) => { 
 layout.pos.set(p.id, { node: n, index: i }); 
 const cell = el('div', 'person ' + p.gender + (p.death ? ' deceased' : '')); 
 const img = el('img', 'avatar'); 
 setPhoto(img, p); img.alt = ''; img.draggable = false; 
 cell.append(img, nameEl(p), el('div', 'years', lifeText(p))); 
 card.appendChild(cell); 
 });
 cardsEl.appendChild(card); 

 if (n.kidCount) { 
 const t = el('button', 'toggle', n.collapsed ? '+' + n.kidCount : '−'); 
 t.dataset.toggle = n.key; 
 const tp = pt(n.d + D - 13, n.b + n.gb - 16); 
 t.style.left = tp.x + 'px'; 
 t.style.top = tp.y + 'px'; 
 cardsEl.appendChild(t); 
 } 

 // Đường nối: từ mép người mẹ (phía con cháu) -> mép con ruột (phía cha mẹ) 
 const anchors = [...new Set(n.children.map(c => c.anchor))]; 
 n.children.forEach(c => { 
 const k = anchors.indexOf(c.anchor), cn = c.node; 
 const ad = n.d + D, ab = n.b + c.anchor * B + B / 2; 
 const mid = ad + 16 + k * 10; 
 const cb = cn.b + cn.entry * B + B / 2; 
 const a = pt(ad, ab), m1 = pt(mid, ab), m2 = pt(mid, cb), z = pt(cn.d, cb); 
 const path = document.createElementNS(SVGNS, 'path'); 
 path.setAttribute('d', `M${a.x} ${a.y} L${m1.x} ${m1.y} L${m2.x} ${m2.y} L${z.x} ${z.y}`); 
 path.setAttribute('class', 'link l' + (k % 4)); 
 path.setAttribute('fill', 'none'); 
 svg.appendChild(path); 
 draw(cn); 
 }); 
 } 
 roots.forEach(draw); 
 } 

 const groupOf = id => { const p = layout.pos.get(id); return p ? p.node.group : []; }; 
 const rootIds = () => buildForest(null, false).map(n => n.group[n.entry].id); 

 function toggle(key) { 
 collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key); 
 } 
 function resetCollapse() { collapsed.clear(); } 

 /* ---------- Khung nhìn ---------- */ 
 function applyView() { stage.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`; } 
 function zoomAt(f, cx, cy) { 
 const ns = Math.min(2.5, Math.max(0.2, view.s * f)), k = ns / view.s; 
 view.x = cx - (cx - view.x) * k; 
 view.y = cy - (cy - view.y) * k; 
 view.s = ns; 
 applyView(); 
 } 
 // Mở đầu: phóng vừa đủ đọc, thẻ gốc nằm ở đầu trục tầng và giữa trục nhánh 
 function home() { 
 const r = viewport.getBoundingClientRect(); 
 const root = layout.roots[0]; 
 const mid = root ? root.b + root.gb / 2 : 0; 
 if (orient === 'lr') { 
 const s = Math.min(1, r.width / (2.4 * (CW + 64))); 
 view.s = s; 
 view.x = 8 - PAD * s; 
 view.y = Math.min(8, r.height / 2 - mid * s); 
 } else { 
 const s = Math.min(1, r.width / (2.6 * CW)); 
 view.s = s; 
 view.y = 8 - PAD * s; 
 view.x = Math.min(8, r.width / 2 - mid * s); 
 } 
 applyView();
} 
 function fit() { 
 const r = viewport.getBoundingClientRect(); 
 const s = Math.min(r.width / layout.width, r.height / layout.height, 1); 
 view.s = s; 
 view.x = (r.width - layout.width * s) / 2; 
 view.y = Math.max(8, (r.height - layout.height * s) / 2); 
 applyView(); 
 } 

 function initInteractions() { 
 const pointers = new Map(); 
 let dragged = false, last = null, pinch = null; 

 viewport.addEventListener('pointerdown', e => { 
 pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); 
 dragged = false; 
 last = { x: e.clientX, y: e.clientY }; 
 if (pointers.size === 2) { 
 const [a, b] = [...pointers.values()]; 
 pinch = Math.hypot(a.x - b.x, a.y - b.y); 
 } 
 }); 
 window.addEventListener('pointermove', e => { 
 if (!pointers.has(e.pointerId)) return; 
 pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); 
 if (pointers.size === 2 && pinch) { 
 const [a, b] = [...pointers.values()]; 
 const d = Math.hypot(a.x - b.x, a.y - b.y), r = viewport.getBoundingClientRect(); 
 zoomAt(d / pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); 
 pinch = d; dragged = true; 
 return; 
 } 
 const dx = e.clientX - last.x, dy = e.clientY - last.y; 
 if (!dragged && Math.hypot(dx, dy) < 6) return; 
 dragged = true; 
 view.x += dx; view.y += dy; 
 last = { x: e.clientX, y: e.clientY }; 
 applyView(); 
 }); 
 const up = e => { 
 pointers.delete(e.pointerId); 
 if (pointers.size < 2) pinch = null; 
 }; 
 window.addEventListener('pointerup', up); 
 window.addEventListener('pointercancel', up); 

 viewport.addEventListener('wheel', e => { 
 e.preventDefault(); 
 const r = viewport.getBoundingClientRect(); 
 zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); 
 }, { passive: false }); 

 viewport.addEventListener('click', e => { 
 if (dragged) { dragged = false; return; } 
 const t = e.target.closest('[data-toggle]'); 
 if (t) { onToggle(t.dataset.toggle); return; } 
 const c = e.target.closest('.card'); 
 onSelect(c ? c.dataset.ids.split(',')[0] : null); 
 }); 
 } 

 function init(opts) { 
 viewport = opts.viewport; stage = opts.stage; svg = opts.svg; cardsEl = opts.cards; 
 onSelect = opts.onSelect; onToggle = opts.onToggle; 
 initInteractions(); 
 } 

 return { init, render, home, fit, toggle, resetCollapse, rootIds, groupOf, setPhoto, prefixTag, lifeText }; 
})(); 
