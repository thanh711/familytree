/* Chọn cây, xem nhánh, bấm thẻ để xem chi tiết */ 
(function () { 
 const $ = id => document.getElementById(id); 
 const treeSel = $('treeSelect'), box = $('details'), btnBack = $('btnBack'); 
 const btnOrient = $('btnOrient'), btnDaughters = $('btnDaughters'); 
 let selectedId = null, focusId = null; 

 // Tuỳ chọn hiển thị (nhớ lại lần sau) 
 const pref = { orient: 'lr', hideDaughters: false }; 
 try { Object.assign(pref, JSON.parse(localStorage.getItem('familyTree.pref') || '{}')); } catch (e) {} 
 const savePref = () => { try { localStorage.setItem('familyTree.pref', JSON.stringify(pref)); } catch (e) {} }; 
 function syncButtons() { 
 btnOrient.classList.toggle('rot', pref.orient === 'td'); // Dọc = xoay 90° 
 btnDaughters.setAttribute('aria-pressed', pref.hideDaughters); 
 } 

 const fmtDate = d => (d ? d.split('-').reverse().join('/') : ''); 
 function age(p) { 
 if (!p.birth) return ''; 
 const b = new Date(p.birth), e = p.death ? new Date(p.death) : new Date(); 
 let a = e.getFullYear() - b.getFullYear(); 
 if (e.getMonth() < b.getMonth() || (e.getMonth() === b.getMonth() && e.getDate() < b.getDate())) a--; 
 return a >= 0 ? a + ' tuổi' + (p.death ? ' (khi mất)' : '') : ''; 
 } 
 function el(tag, cls, text) { 
 const e = document.createElement(tag); 
 if (cls) e.className = cls; 
 if (text != null) e.textContent = text; 
 return e; 
 } 
 const names = list => list.length ? list.map(Store.label).join(', ') : '—'; 
 const row = (dl, k, v) => dl.append(el('dt', null, k), el('dd', null, v)); 
 const hasKids = p => Store.all().some(c => c.parents.includes(p.id)); 

 /* ---------- Vẽ cây ---------- */ 
 function draw() { 
 Tree.render({ rootId: focusId || treeSel.value.replace(/^f:/, ''), selectedId, orient: pref.orient, hideDaughters: pref.hideDaughters }); 
 } 
 function load() { // đổi cây / đổi nhánh: đặt lại mọi thứ 
 selectedId = null; 
 box.hidden = true; 
 btnBack.hidden = !focusId; 
 Tree.resetCollapse(); 
 draw(); 
 Tree.home(); 
 } 

 /* ---------- Chi tiết (người trên / người dưới theo đúng thẻ) ---------- */ 
 function personSection(p) { 
 const sec = el('section', 'pdetail'); 
 const img = el('img', 'photo'); Tree.setPhoto(img, p); img.alt = ''; 
 const h = el('h2'), tag = Tree.prefixTag(p); 
 if (tag) h.append(tag); 
 h.append(p.name); 
 sec.append(img, h, 
 el('div', 'sub', [p.gender === 'female' ? 'Nữ' : 'Nam', age(p)].filter(Boolean).join(' • '))); 
 const dl = el('dl'); 
 if (p.birth) row(dl, 'Ngày sinh', fmtDate(p.birth)); 
 if (p.death) row(dl, 'Ngày mất', fmtDate(p.death)); 
 row(dl, 'Cha mẹ', names(p.parents.map(Store.get).filter(Boolean))); 
 row(dl, 'Vợ / chồng', names(p.spouses.map(Store.get).filter(Boolean))); 
 row(dl, 'Con', names(Store.all().filter(c => c.parents.includes(p.id)))); 
 sec.append(dl); 
 if (hasKids(p) && p.id !== focusId) { 
 const b = el('button', 'branch', 'Chỉ xem nhánh của ' + Store.label(p)); 
 b.onclick = () => { focusId = p.id; load(); }; 
 sec.append(b); 
 } 
 return sec; 
 } 

 function showDetails() { 
 box.innerHTML = ''; 
 const group = selectedId ? Tree.groupOf(selectedId) : []; 
 if (!group.length) { box.hidden = true; return; } 
 const close = el('button', 'close', '✕'); 
 close.onclick = () => select(null); 
 box.append(close); 
 group.forEach(p => box.append(personSection(p))); 
 box.scrollTop = 0; 
 box.hidden = false; 
 } 

 function select(id) { 
 selectedId = id; 
 const first = id ? Tree.groupOf(id)[0] : null; 
 document.querySelectorAll('.card').forEach(c => 
 c.classList.toggle('selected', !!first && c.dataset.ids.split(',').includes(first.id))); 
 showDetails(); 
 } 

 /* ---------- Khởi tạo ---------- */ 
 Tree.init({ 
 viewport: $('viewport'), stage: $('stage'), svg: $('links'), cards: $('cards'), 
 onSelect: select, 
 onToggle: key => { Tree.toggle(key); draw(); } 
 }); 

 // Nhóm 1: người nổi bật (theo thứ tự mảng, nhãn = tên). Nhóm 2: 4 cây mặc định. 
 const gFeatured = el('optgroup'), gTrees = el('optgroup'); 
 gFeatured.label = 'Xem từ người'; 
 gTrees.label = 'Cây'; 
 Store.featured().forEach(id => { 
 const o = el('option', null, Store.label(Store.get(id))); 
 o.value = 'f:' + id; // tiền tố f: để không trùng giá trị với cây 
 gFeatured.appendChild(o); 
 }); 
 Tree.rootIds().forEach((id, i) => { 
 const o = el('option', null, 'Cây ' + (i + 1) + ' (' + id + ')'); 
 o.value = id; 
 gTrees.appendChild(o); 
 }); 
 treeSel.append(gFeatured, gTrees); 
 let saved = null; 
 try { saved = localStorage.getItem('familyTree.tree'); } catch (e) {} 
 if (saved && [...treeSel.options].some(o => o.value === saved)) treeSel.value = saved; 

 treeSel.addEventListener('change', () => { 
 focusId = null; 
 try { localStorage.setItem('familyTree.tree', treeSel.value); } catch (e) {} 
 load(); 
 }); 
 btnBack.onclick = () => { focusId = null; load(); }; 
 $('btnFit').onclick = () => Tree.fit(); 
 btnOrient.onclick = () => { 
 pref.orient = pref.orient === 'lr' ? 'td' : 'lr'; 
 savePref(); syncButtons(); load(); 
 }; 
 btnDaughters.onclick = () => { 
 pref.hideDaughters = !pref.hideDaughters; 
 savePref(); syncButtons(); load(); 
 }; 
 syncButtons(); 

 load(); 

 // Cho phép cài ứng dụng + dùng offline (chỉ hoạt động trên https hoặc localhost) 
 if ('serviceWorker' in navigator && location.protocol.startsWith('http')) { 
 navigator.serviceWorker.register('sw.js').catch(() => {}); 
 } 
})(); 