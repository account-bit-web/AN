// Orders, cancellation, search, menu and page extras
Object.assign(WORDS, {'Order Cancellation':'অর্ডার বাতিল','Cancel Order':'অর্ডার বাতিল করুন','Cancellation requested':'বাতিলের অনুরোধ পাঠানো হয়েছে','Enter your password':'আপনার পাসওয়ার্ড দিন','Confirm':'নিশ্চিত করুন','Order details':'অর্ডারের বিস্তারিত','Close':'বন্ধ করুন','Delivery details':'ডেলিভারির তথ্য','No orders here.':'এখানে কোনো অর্ডার নেই।'});
// Products ordered together make one entry
const checkoutsOf = l => l.slice().sort((a, b) => b.at - a.at).reduce((list, o) => {
  const g = list[list.length - 1];
  if (g && g[g.length - 1].at - o.at < 2000) g.push(o); else list.push([o]);
  return list;
}, []);
const sameProduct = g => [...g.reduce((m, o) => m.set(o.pid + '|' + o.price + !!o.cancelRequest, [...(m.get(o.pid + '|' + o.price + !!o.cancelRequest) || []), o]), new Map()).values()];
const cancelButton = (list, label) => {
  const open = list.filter(o => !o.done && !o.cancelRequest);
  return open.length ? `<button data-cancel onclick="closePopup();askCancel('${open.map(o => o.id)}')">${label}</button>` : '<small>Cancellation requested</small>';
};
function orderRow(g, tab) {
  const names = sameProduct(g).map(x => `${esc(x[0].name)} ×${x.length}`).join(', ');
  const total = g.reduce((a, o) => a + o.price, 0) + g[0].fee;
  return `<div class="box row" data-open="${g.map(o => o.id)}" data-tab="${tab}">${thumb(g[0].pid)}<div><span translate="no">${names}</span><br><b>৳${total}</b><br><small>${new Date(g[0].at).toLocaleDateString('en-GB')}</small></div>${tab === 'cancel' ? cancelButton(g, 'Cancel Order') : ''}</div>`;
}
const closePopup = () => document.querySelector('dialog.order')?.remove();
function showOrder(ids, tab) {
  closePopup();
  const g = db.orders.filter(o => ids.split(',').includes(o.id));
  if (!g.length) return;
  const box = document.createElement('dialog');
  box.className = 'order';
  box.innerHTML = `<h2>Order details</h2>${sameProduct(g).map(x => `<div class="box row">${thumb(x[0].pid)}<div translate="no"><a href="#product/${x[0].pid}">${esc(x[0].name)}</a> <b>×${x.length}</b><br><b>৳${x[0].price * x.length}</b></div></div>`).join('')}
<p><span>Delivery</span> ৳${g[0].fee}<br><b class="total"><span>Total</span> ৳${g.reduce((a, o) => a + o.price, 0) + g[0].fee}</b></p>${tab === 'cancel' ? cancelButton(g, 'Cancel Order') : ''} <button onclick="closePopup()">Close</button>`;
  document.body.append(box); box.showModal();
}
addEventListener('hashchange', closePopup);
app.addEventListener('click', e => {
  const row = e.target.closest('[data-open]');
  if (row && !e.target.closest('button')) showOrder(row.dataset.open, row.dataset.tab);
});
pages.orders = tab => {
  if (!need()) return '';
  const all = db.orders.filter(o => o.email === me().email);
  const open = all.filter(o => !o.done), late = o => Date.now() - o.at >= 120000, done = all.filter(o => o.done);
  const lists = {pending: open.filter(o => !late(o)), toship: open.filter(late), recent: done, cancel: open};
  return `<h2>Orders</h2><div class="box counts"><div><b>${all.length}</b><span>Ordered</span></div><div><b>${done.length}</b><span>Delivered</span></div></div>
<a class="btn" href="#orders/pending">Pendings</a> <a class="btn" href="#orders/toship">To Ship</a> <a class="btn" href="#orders/recent">Recent Orders</a> <a class="btn" href="#orders/cancel">Order Cancellation</a>
${lists[tab] ? checkoutsOf(lists[tab]).map(g => orderRow(g, tab)).join('') || '<p>No orders here.</p>' : ''}`;
};
function askCancel(ids) {
  const box = document.createElement('dialog');
  box.innerHTML = '<h2>Cancel Order</h2><input type="password" placeholder="Enter your password"><button>Confirm</button> <button>Cancel</button>';
  const [yes, no] = box.querySelectorAll('button');
  no.onclick = () => box.remove();
  yes.onclick = async () => {
    try {
      const user = auth.currentUser;
      await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, box.querySelector('input').value));
    } catch { return alert(t('Wrong password')); }
    try {
      const batch = fs.batch();
      ids.split(',').forEach(id => batch.update(fs.doc('orders/' + id), {cancelRequest: true}));
      await batch.commit();
      box.remove(); db = await load(); show(); toast(t('Cancellation requested'));
    } catch (e) { alert(e.message); }
  };
  document.body.append(box); box.showModal();
}

// Big total on check out, delivery details after confirming
let lastOrder;
const baseOrder = order, baseCheckout = pages.checkout, baseDone = pages.done, baseHome = pages.home;
order = fee => { lastOrder = {u: me(), list: grouped(items()), fee}; baseOrder(fee); };
pages.checkout = () => baseCheckout().replace('<br><b><span>Total</span>', '<br><b class="total"><span>Total</span>');
pages.done = () => {
  const head = baseDone();
  if (!lastOrder) return head;
  const {u, list, fee} = lastOrder, sum = list.reduce((a, [p, n]) => a + price(p) * n, 0);
  return `${head}<h2>Delivery details</h2><div class="box" translate="no">${esc(u.name)}<br>${esc(u.phone)}<br>${esc(u.address)}, ${esc(u.area)}, ${esc(u.city)}</div>
<div class="box">${list.map(([p, n]) => `<span translate="no">${esc(p.name)} ×${n}</span>`).join('<br>')}<br><span>Delivery</span> ৳${fee} (${fee === 80 ? '1–3' : '2–5'} <span>days</span>)<b class="total"><span>Total</span> ৳${sum + fee}</b></div>`;
};
// Tap a cart product to see its details
app.addEventListener('click', e => {
  const row = e.target.closest('.box.row');
  if (!row || location.hash !== '#cart' || e.target.closest('button')) return;
  const id = row.querySelector('button')?.getAttribute('onclick').match(/'(.+)'/)?.[1];
  if (id) location.hash = 'product/' + id;
});

// Search: partial matches, history and remove buttons
const past = () => { try { return JSON.parse(localStorage.searches) || []; } catch { return []; } };
function matches(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const score = p => { const name = p.name.toLowerCase(), parts = name.split(/\W+/); return words.filter(w => name.includes(w) || (w.length > 3 && parts.some(x => x.startsWith(w.slice(0, 3))))).length; };
  return db.products.map(p => [p, score(p)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
function search(q) {
  q = q.trim();
  if (!q) return;
  localStorage.searches = JSON.stringify([q, ...past().filter(x => x !== q)].slice(0, 8));
  location.hash = 'search/' + encodeURIComponent(q);
}
function suggest() {
  const q = document.getElementById('q').value.trim(), list = q ? matches(q).slice(0, 6).map(p => p.name) : past();
  document.getElementById('sug').innerHTML = list.map(x => `<div translate="no"><span data-q="${esc(x)}" onclick="search(this.dataset.q)">${esc(x)}</span>${q ? '' : `<button data-forget="${esc(x)}" aria-label="Remove"></button>`}</div>`).join('');
}
document.addEventListener('click', e => {
  const forget = e.target.closest('[data-forget]');
  if (forget) { localStorage.searches = JSON.stringify(past().filter(x => x !== forget.dataset.forget)); suggest(); }
  else if (!e.target.closest('.searchbox')) document.getElementById('sug')?.replaceChildren();
});
pages.home = () => baseHome().replace(/<input type="search"[\s\S]*?<\/datalist>/, `<div class="searchbox"><input type="search" id="q" placeholder="Search products" autocomplete="off" onfocus="suggest()" oninput="suggest()" onkeydown="if(event.key==='Enter')search(this.value)"><div id="sug"></div></div>`);
pages.search = q => `<h2>Results</h2>${grid(matches(decodeURIComponent(q)))}<h2>Recently uploaded</h2>${grid(recent())}`;

// Menu closes on an outside tap or the Back button
const closeMenu = () => menu.classList.remove('open');
new MutationObserver(() => { if (menu.classList.contains('open') && !history.state?.menu) history.pushState({menu: 1}, ''); })
  .observe(menu, {attributes: true, attributeFilter: ['class']});
addEventListener('popstate', closeMenu);
document.addEventListener('click', e => {
  if (!menu.classList.contains('open')) return;
  const a = e.target.closest('.menu a');
  if (a) { e.preventDefault(); closeMenu(); location.replace(a.getAttribute('href')); }
  else if (!e.target.closest('.menu, header button')) { e.preventDefault(); e.stopPropagation(); closeMenu(); history.back(); }
  else if (e.target.closest('.menu button:not(#langBtn)')) history.back();
}, true);

ICONS.x = 'M6 6l12 12M18 6L6 18';
WHERE.x = '[data-cancel],[data-forget]';
WHERE.box += ',[href="#orders/cancel"]';

// One notification per order, showing its latest step and opening the matching list
Object.assign(WORDS, {'Shipped':'শিপ করা হয়েছে'});
alerts = () => {
  const email = me()?.email;
  return checkoutsOf(db.orders.filter(o => o.email === email)).map(g => {
    const counts = g.reduce((m, o) => m.set(o.name, (m.get(o.name) || 0) + 1), new Map());
    const name = [...counts].map(([n, c]) => `${n} ×${c}`).join(', ');
    const at = Math.min(...g.map(o => o.at));
    if (g.every(o => o.done)) return {name, text: 'Delivered', tab: 'recent', at: Math.max(...g.map(o => o.doneAt || o.at))};
    return Date.now() - at >= 120000 ? {name, text: 'Shipped', tab: 'toship', at: at + 120000} : {name, text: 'Order confirmed', tab: 'pending', at};
  }).sort((a, b) => b.at - a.at);
};
pages.notifications = () => {
  if (!need()) return '';
  const l = alerts();
  localStorage['seen' + me().email] = Date.now();
  return `<h2>Notifications</h2>${l.map(a => `<a class="box note" href="#orders/${a.tab}"><b>${a.text}</b><br><span translate="no">${esc(a.name)}</span><br><small>${new Date(a.at).toLocaleString(BN ? 'bn-BD' : 'en-GB')}</small></a>`).join('') || '<p>No notifications yet.</p>'}`;
};
