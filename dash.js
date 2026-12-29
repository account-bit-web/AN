// Admin dashboard, live orders, cost prices (admin only) and the Orders alert dot
let costs = {}, costsBlocked = false;
const productFields = TABS.p[2];
TABS.p[2] = x => productFields(x) + inp('cost', 'Cost price (only you see this)', costs[x.id], 'number');
// Cost prices are kept apart from products, because customers can read products
const baseSave = save;
save = (data, key) => {
  if (key === 'products') {
    const changed = {};
    data.products.forEach(p => { if ('cost' in p) { if (p.cost !== '') changed[p.id] = costs[p.id] = Number(p.cost); delete p.cost; } });
    fs.doc('private/costs').set(changed, {merge: true}).catch(e => alert('Cost price not saved: ' + e.message));
  }
  return baseSave(data, key);
};
function dashboard() {
  const done = db.orders.filter(o => o.done), priced = done.filter(o => costs[o.pid] != null);
  const sum = (l, f) => l.reduce((a, o) => a + f(o), 0), profitOf = o => o.price - costs[o.pid];
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000), l = done.filter(o => new Date(o.doneAt || o.at).toDateString() === d.toDateString());
    return {label: d.getDate(), sales: sum(l, o => o.price), profit: sum(l.filter(o => costs[o.pid] != null), profitOf)};
  });
  const top = Math.max(1, ...days.map(d => d.sales));
  const card = (label, value) => `<div><b>${value}</b><small>${label}</small></div>`;
  return `<section id="dash" class="box"><div class="stats">${card('Profit', '৳' + sum(priced, profitOf))}${card('Sales', '৳' + sum(done, o => o.price))}
${card('Pending', checkouts('P').length)}${card('To ship', checkouts('S').length)}${card('Delivered items', done.length)}${card('Cancelled items', db.cancelled || 0)}
${card('Products', db.products.length)}${card('Catalogues', db.cats.length)}${card('Accounts', db.users.length)}${card('Notices', db.notices.length + db.ticker.length)}</div>
<div class="bars">${days.map(d => `<div><span><i style="height:${d.sales / top * 80}px"></i><i style="height:${Math.max(0, d.profit) / top * 80}px"></i></span><small>${d.label}</small></div>`).join('')}</div>
<small>Last 7 days: <i class="key"></i> sales <i class="key gain"></i> profit. Delivery charges are not counted.</small>
${done.length > priced.length ? `<p><small>${done.length - priced.length} delivered item(s) have no cost price, so they are not in the profit.</small></p>` : ''}
${costsBlocked ? '<p><small>Publish the new Firestore rules to use profit.</small></p>' : ''}</section>`;
}
function decorate() {
  document.getElementById('dash')?.remove();
  app.insertAdjacentHTML('afterbegin', dashboard());
  const button = app.querySelector('[onclick="tab=\'o\';show()"]');
  document.getElementById('dash').after(button);
  button.classList.add('orders-main');
  const waiting = checkouts('P').length + checkouts('S').length;
  button.querySelector('.dot')?.remove();
  if (waiting) button.insertAdjacentHTML('beforeend', `<span class="dot">${waiting}</span>`);
}
const baseShow = show;
show = () => { baseShow(); decorate(); };
const waitForLogin = setInterval(() => {
  if (!db) return;
  clearInterval(waitForLogin);
  tab = 'o';
  fs.doc('private/costs').get().then(d => { costs = d.data() || {}; show(); }).catch(() => { costsBlocked = true; show(); });
  // New orders appear at once
  fs.collection('orders').onSnapshot(s => {
    const all = s.docs.map(d => ({...d.data(), id: d.id}));
    db.cancelled = all.filter(o => o.cancelled).length;
    db.orders = all.filter(o => !o.cancelled).sort((a, b) => a.at - b.at);
    tab === 'o' ? show() : decorate();
  });
}, 300);
