import './style.css';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const BUCKET = 'customer-signatures';

const supabase = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

const state = {
  user: null, role: null, profileName: '', section: 'dashboard',
  permits: [], receipts: [], customers: [], orders: [], signatures: []
};

const app = document.querySelector('#app');

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const isBoss = () => state.role === 'BOSS';

const statusLabel = value => ({
  PENDING: 'Inasubiri',
  AWAITING_APPROVAL: 'Inasubiri idhini',
  COMPLETED: 'Imekamilika',
  APPROVED: 'Imeidhinishwa',
  REJECTED: 'Imekataliwa',
  ACCEPTED: 'Imepokelewa',
  DISCREPANCY: 'Kuna tofauti'
}[value] || value || '—');

function notice(message, bad = false) {
  const el = document.querySelector('#notice');
  if (el) {
    el.textContent = message;
    el.className = bad ? 'notice bad' : 'notice';
  } else {
    window.alert(message);
  }
}

function shell(content) {
  app.innerHTML = `
    <header>
      <div class="brand">
        <div class="logo">ROK</div>
        <div>
          <b>ROK ORDER</b>
          <small>Usimamizi wa vibali, oda na stock</small>
        </div>
      </div>
      <div class="user">
        ${state.user ? `${esc(state.user.email)} · ${isBoss() ? 'BOSS' : 'ASSISTANT'}` : 'Mfumo wa biashara'}
      </div>
    </header>
    <div id="notice" class="notice"></div>
    ${content}`;
}

function login() {
  shell(`<main class="login card">
    <h1>Karibu ROK ORDER</h1>
    <p>Ingia kwenye akaunti yako.</p>
    <form id="loginForm">
      <label>Barua pepe
        <input name="email" type="email" required>
      </label>
      <label>Nenosiri
        <input name="password" type="password" required>
      </label>
      <button class="primary">Ingia</button>
    </form>
    <p class="muted">
      Akaunti za BOSS na ASSISTANT hutengenezwa kwenye Supabase.
    </p>
  </main>`);

  document.querySelector('#loginForm').onsubmit = async event => {
    event.preventDefault();

    if (!supabase) {
      return notice('Supabase haijaunganishwa. Kagua mipangilio.', true);
    }

    const form = new FormData(event.currentTarget);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: form.get('email'),
      password: form.get('password')
    });

    if (error) return notice(error.message, true);

    state.user = data.user;
    const ok = await loadRole();

    if (ok) await render();
  };
}
async function loadRole() {
  const { data, error } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', state.user.id)
    .single();

  if (error) {
    notice(`Kosa la kusoma wasifu: ${error.message} (Code: ${error.code})`, true);
    return false;
  }

  if (!data) {
    notice('Wasifu haujapatikana.', true);
    return false;
  }

  state.role = data.role;
  state.profileName = data.full_name || '';

  if (!['BOSS', 'ASSISTANT'].includes(state.role)) {
    notice(`Role si sahihi: ${state.role}`, true);
    return false;
  }

  return true;
}


async function loadData() {
  const [permits, orders, customers, receipts, signatures] =
    await Promise.all([
      supabase.from('permits').select('*')
        .order('created_at', { ascending: false }).limit(200),

      supabase.from('orders').select('*')
        .order('created_at', { ascending: false }).limit(200),

      supabase.from('customers').select('*')
        .order('created_at', { ascending: false }).limit(200),

      supabase.from('stock_receipts').select('*')
        .order('created_at', { ascending: false }).limit(200),

      supabase.from('signatures').select('*')
        .order('created_at', { ascending: false }).limit(200)
    ]);

  const failed = [permits, orders, customers, receipts, signatures]
    .find(result => result.error);

  if (failed) {
    notice(`Imeshindwa kusoma taarifa: ${failed.error.message}`, true);
  }

  state.permits = permits.data || [];
  state.orders = orders.data || [];
  state.customers = customers.data || [];
  state.receipts = receipts.data || [];
  state.signatures = signatures.data || [];
}

const nav = [
  ['dashboard', 'Dashibodi', '▦'],
  ['permits', 'Vibali', '▤'],
  ['orders', 'Oda', '🛒'],
  ['customers', 'Wateja', '♙'],
  ['stock', 'Stock', '▣'],
  ['signatures', 'Sahihi za wateja', '✍'],
  ['shipping', 'Usafirishaji', '🚚'],
  ['reports', 'Ripoti', '▥']
];

function layout(body) {
  const allowed = nav.filter(([id]) =>
    isBoss() || ['dashboard', 'signatures', 'stock'].includes(id)
  );

  shell(`<div class="layout">
    <aside>
      ${allowed.map(([id, label, icon]) =>
        `<button class="nav ${state.section === id ? 'active' : ''}" data-nav="${id}">
          <span>${icon}</span>${label}
        </button>`
      ).join('')}

      <button id="logout" class="nav logout">Toka kwenye akaunti</button>
    </aside>

    <main class="content">${body}</main>
  </div>`);

  document.querySelectorAll('[data-nav]').forEach(button => {
    button.onclick = () => {
      state.section = button.dataset.nav;
      render();
    };
  });

  document.querySelector('#logout').onclick = async () => {
    await supabase.auth.signOut();
    state.user = null;
    state.role = null;
    state.profileName = '';
    login();
  };
    }
function dashboard() {
  const pendingPermits = state.permits.filter(x => x.status !== 'COMPLETED').length;
  const waitingSignatures = state.signatures.filter(x => x.approval_status === 'PENDING').length;
  const waitingStock = state.receipts.filter(x =>
    ['PENDING', 'AWAITING_APPROVAL', 'DISCREPANCY'].includes(x.status)
  ).length;

  return `<h1>Dashibodi</h1>
    <p class="muted">Muhtasari wa shughuli za ROK ORDER.</p>
    <section class="stats">
      <div class="stat"><small>Jumla ya vibali</small><b>${state.permits.length}</b></div>
      <div class="stat"><small>Vibali vinavyosubiri</small><b>${pendingPermits}</b></div>
      <div class="stat"><small>Jumla ya oda</small><b>${state.orders.length}</b></div>
      <div class="stat"><small>Sahihi/stock zinazosubiri</small><b>${waitingSignatures + waitingStock}</b></div>
    </section>
    <section class="card">
      <h2>Karibu, ${esc(state.profileName || (isBoss() ? 'BOSS' : 'ASSISTANT'))}</h2>
      <p>${isBoss()
        ? 'Unaweza kusimamia vibali, oda, wateja, stock na kuidhinisha sahihi.'
        : 'Unaweza kuwasilisha sahihi za wateja na kukagua mzigo uliopokelewa.'}</p>
    </section>`;
}

function customerOptions(selected = '') {
  return `<option value="">Chagua mteja</option>` + state.customers.map(customer =>
    `<option value="${customer.id}" ${customer.id === selected ? 'selected' : ''}>${esc(customer.name)}</option>`
  ).join('');
}

function tablePage(title, rows, columns) {
  return `<h1>${title}</h1><div class="card table-wrap"><table>
    <thead><tr>${columns.map(column => `<th>${column[1]}</th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map(row =>
      `<tr>${columns.map(column => `<td>${esc(column[2] ? column[2](row[column[0]], row) : row[column[0]])}</td>`).join('')}</tr>`
    ).join('') : `<tr><td colspan="${columns.length}" class="muted">Hakuna taarifa bado.</td></tr>`}</tbody>
  </table></div>`;
}


function permitsPage() {
  const form = isBoss() ? `<form id="permitForm" class="card form-grid">
    <h2 class="full">Sajili kibali</h2>
    <label>Namba ya kibali<input name="permit_number" required></label>
    <label>Mteja<select name="customer_id" required>${customerOptions()}</select></label>
    <label>Bidhaa/mzigo<input name="item_name" required></label>
    <label>Kiasi (tani)<input name="quantity" type="number" min="0.001" step="0.001" required></label>
    <label>Tarehe ya kuwasilisha<input name="delivery_date" type="date"></label>
    <button class="primary full">Hifadhi kibali</button>
  </form>` : '';

  const rows = state.permits.map(permit => ({
    ...permit,
    customer_display: state.customers.find(c => c.id === permit.customer_id)?.name || '—'
  }));

  return `<h1>Vibali</h1>
    ${form}
    <div class="card">
      <h2>Orodha ya vibali</h2>
      <label>Tafuta kibali kwa namba au jina la mteja
        <input id="permitSearch" type="search"
          placeholder="Andika namba ya kibali au jina la mteja...">
      </label>
      <div class="table-wrap">
        <table id="permitsTable">
          <thead><tr>
            <th>Namba</th><th>Mteja</th><th>Mzigo</th>
            <th>Kiasi (tani)</th><th>Hali</th><th>Kitendo</th>
          </tr></thead>
          <tbody>
            ${rows.length ? rows.map(permit => `<tr>
              <td>${esc(permit.permit_number)}</td>
              <td>${esc(permit.customer_display)}</td>
              <td>${esc(permit.item_name)}</td>
              <td>${esc(permit.quantity)}</td>
              <td>${esc(statusLabel(permit.status))}</td>
              <td><button class="primary sign-permit"
                data-id="${esc(permit.id)}">Saini / Fungua</button></td>
            </tr>`).join('') :
            `<tr><td colspan="6" class="muted">Hakuna vibali bado.</td></tr>`}
          </tbody>
        </table>
            </div>
    </div>
    <div id="signatureModal"></div>`;
}


function ordersPage() {
  const form = isBoss() ? `<form id="orderForm" class="card form-grid">
    <h2 class="full">Sajili oda</h2>
    <label>Namba ya oda<input name="order_number" required></label>
    <label>Mteja<select name="customer_id" required>${customerOptions()}</select></label>
    <label>Bidhaa/mzigo<input name="item_name" required></label>
    <label>Kiasi<input name="quantity" type="number" min="0.001" step="0.001" required></label>
    <button class="primary full">Hifadhi oda</button>
  </form>` : '';

  const rows = state.orders.map(order => ({
    ...order,
    customer_display: state.customers.find(c => c.id === order.customer_id)?.name || '—'
  }));

  return `<h1>Oda</h1>${form}${tablePage('Orodha ya oda', rows, [
    ['order_number', 'Namba ya oda'],
    ['customer_display', 'Mteja'],
    ['item_name', 'Bidhaa/mzigo'],
    ['quantity', 'Kiasi'],
    ['status', 'Hali', statusLabel]
  ])}`;
}

function customersPage() {
  const form = isBoss() ? `<form id="customerForm" class="card form-grid">
    <h2 class="full">Sajili mteja</h2>
    <label>Jina kamili<input name="name" required></label>
    <label>Simu<input name="phone"></label>
    <label>Anuani<input name="address"></label>
    <button class="primary full">Hifadhi mteja</button>
  </form>` : '';

  return `<h1>Wateja</h1>${form}${tablePage('Orodha ya wateja', state.customers, [
    ['name', 'Jina'],
    ['phone', 'Simu'],
    ['address', 'Anuani']
  ])}`;
}

function stockPage() {
  const form = isBoss() ? `<form id="stockForm" class="card form-grid">
    <h2 class="full">Sajili mzigo unaotarajiwa</h2>
    <label>Bidhaa<input name="item_name" required></label>
    <label>Kiasi kinachotarajiwa (tani)<input name="expected_quantity" type="number" min="0.001" step="0.001" required></label>
    <label>Mtoa mzigo<input name="supplier"></label>
    <button class="primary full">Tuma kwa Assistant</button>
  </form>` : '';

  const rows = state.receipts.map(receipt => {
    let action = '';

    if (!isBoss() && receipt.status === 'PENDING') {
      action = `<button class="small accept" data-id="${receipt.id}">Weka kiasi kilichopokelewa</button>`;
    } else if (isBoss() && receipt.status === 'AWAITING_APPROVAL') {
      action = `<button class="small approve-stock" data-id="${receipt.id}">Idhinisha stock</button>`;
    } else if (isBoss() && receipt.status === 'DISCREPANCY') {
      action = `<button class="small resolve-stock" data-id="${receipt.id}">Tatua tofauti</button>`;
    }

    return `<tr>
      <td>${esc(receipt.item_name)}</td>
      <td>${esc(receipt.expected_quantity)}</td>
      <td>${esc(receipt.actual_quantity ?? '—')}</td>
      <td>${esc(statusLabel(receipt.status))}</td>
      <td>${action}</td>
    </tr>`;
  }).join('');

  return `<h1>Stock</h1>${form}
    <div class="card table-wrap"><table>
      <thead><tr><th>Bidhaa</th><th>Inayotarajiwa</th><th>Iliyopokelewa</th><th>Hali</th><th>Hatua</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5">Hakuna stock iliyosajiliwa.</td></tr>'}</tbody>
    </table></div>`;
}
function signaturePage() {
  const rows = state.permits
    .filter(p => p.status !== 'COMPLETED')
    .map(p => `<tr>
      <td>Kibali: ${esc(p.permit_number)}</td>
      <td>${esc(p.item_name)}</td>
      <td>${esc(p.quantity)} tani</td>
      <td><button class="small sign-permit" data-id="${p.id}">Saini mteja</button></td>
    </tr>`);

  const orderRows = state.orders
    .filter(o => o.status !== 'COMPLETED')
    .map(o => `<tr>
      <td>Oda: ${esc(o.order_number)}</td>
      <td>${esc(o.item_name)}</td>
      <td>${esc(o.quantity)}</td>
      <td><button class="small sign-order" data-id="${o.id}">Saini mteja</button></td>
    </tr>`);

  const pending = isBoss()
    ? state.signatures.filter(s => s.approval_status === 'PENDING')
    : [];

  const reviewRows = pending.map(s => `<tr>
    <td>${esc(s.customer_name)}</td>
    <td>${s.permit_id ? 'Kibali' : 'Oda'}</td>
    <td>${esc(s.created_at)}</td>
    <td><button class="small view-signature" data-id="${s.id}">Angalia sahihi</button></td>
    <td>
      <button class="small approve-signature" data-id="${s.id}">Idhinisha</button>
      <button class="small reject-signature" data-id="${s.id}">Kataa</button>
    </td>
  </tr>`);

  return `<h1>Sahihi za wateja</h1>
    ${!isBoss() ? `<div class="card table-wrap">
      <h2>Vibali vinavyohitaji sahihi</h2>
      <table><thead><tr><th>Kibali</th><th>Mzigo</th><th>Kiasi</th><th>Hatua</th></tr></thead>
      <tbody>${rows.join('') || '<tr><td colspan="4">Hakuna kibali kinachosubiri.</td></tr>'}</tbody></table>
      <h2>Oda zinazohitaji sahihi</h2>
      <table><thead><tr><th>Oda</th><th>Mzigo</th><th>Kiasi</th><th>Hatua</th></tr></thead>
      <tbody>${orderRows.join('') || '<tr><td colspan="4">Hakuna oda inayosubiri.</td></tr>'}</tbody></table>
    </div>` : `<div class="card table-wrap">
      <h2>Sahihi zinazosubiri idhini yako</h2>
      <table><thead><tr><th>Mteja</th><th>Aina</th><th>Tarehe</th><th>Faili</th><th>Uamuzi</th></tr></thead>
      <tbody>${reviewRows.join('') || '<tr><td colspan="5">Hakuna sahihi inayosubiri.</td></tr>'}</tbody></table>
    </div>`}
    <div id="signatureModal"></div>`;
}

function openSignature(id, type) {
  const modal = document.querySelector('#signatureModal');

  modal.innerHTML = `<div class="overlay">
    <div class="card signature-card">
      <h2>Sahihi ya mteja</h2>
      <label>Jina la mteja
        <input id="signatureCustomer" required>
      </label>
      <p class="muted">Mteja asaini ndani ya eneo hili.</p>
      <canvas id="sig" width="700" height="250"></canvas>
      <div class="actions">
        <button id="clearSig" class="secondary">Futa</button>
        <button id="saveSig" class="primary">Wasilisha sahihi</button>
        <button id="closeSig" class="secondary">Funga</button>
      </div>
    </div>
  </div>`;

  const canvas = document.querySelector('#sig');
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#173b63';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';

  let drawing = false;
  let touched = false;

  const position = event => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  };

  canvas.onpointerdown = event => {
    drawing = true;
    touched = true;
    canvas.setPointerCapture(event.pointerId);
    const point = position(event);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
  };

  canvas.onpointermove = event => {
    if (!drawing) return;
    const point = position(event);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  canvas.onpointerup = () => drawing = false;
  canvas.onpointercancel = () => drawing = false;

  document.querySelector('#clearSig').onclick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    touched = false;
  };

  document.querySelector('#closeSig').onclick = () => {
    modal.innerHTML = '';
  };

  document.querySelector('#saveSig').onclick = async () => {
    const customerName = document.querySelector('#signatureCustomer').value.trim();

    if (!customerName) return notice('Weka jina la mteja.', true);
    if (!touched) return notice('Mteja hajaweka sahihi.', true);

    const button = document.querySelector('#saveSig');
    button.disabled = true;

    try {
      const filePath = `${state.user.id}/${crypto.randomUUID()}.png`;

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Imeshindwa kutengeneza picha ya sahihi.');

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, blob, { contentType: 'image/png', upsert: false });

      if (uploadError) throw uploadError;

      const record = {
        customer_name: customerName,
        signature_path: filePath,
        captured_by: state.user.id,
        approval_status: 'PENDING'
      };

      if (type === 'permit') record.permit_id = id;
      else record.order_id = id;

      const { error: insertError } = await supabase
        .from('signatures')
        .insert(record);

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([filePath]);
        throw insertError;
      }

      modal.innerHTML = '';
      notice('Sahihi imetumwa kwa BOSS kwa uthibitisho.');
      await render();

    } catch (error) {
      button.disabled = false;
      notice(`Imeshindwa kuhifadhi sahihi: ${error.message}`, true);
    }
  };
}

async function reviewSignature(id, decision) {
  const note = prompt('Andika maelezo ya uamuzi (si lazima):') || null;

  const { error } = await supabase.rpc('boss_review_signature', {
    p_signature_id: id,
    p_decision: decision,
    p_note: note
  });

  if (error) return notice(error.message, true);

  notice(decision === 'APPROVED' ? 'Sahihi imeidhinishwa.' : 'Sahihi imekataliwa.');
  await render();
}

async function viewSignature(id) {
  const signature = state.signatures.find(s => s.id === id);
  if (!signature || !signature.signature_path) {
    return notice('Picha ya sahihi haijapatikana.', true);
  }

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(signature.signature_path, 120);

  if (error) return notice(error.message, true);

  const modal = document.querySelector('#signatureModal');
  modal.innerHTML = `<div class="overlay">
    <div class="card signature-card">
      <h2>Sahihi ya ${esc(signature.customer_name)}</h2>
      <img src="${esc(data.signedUrl)}" alt="Sahihi ya mteja" style="width:100%;background:white;">
      <button id="closeSignatureImage" class="secondary">Funga</button>
    </div>
  </div>`;

  document.querySelector('#closeSignatureImage').onclick = () => {
    modal.innerHTML = '';
  };
    }
function reportsPage() {
  return `<h1>Ripoti</h1>
    <section class="stats">
      <div class="stat"><small>Vibali</small><b>${state.permits.length}</b></div>
      <div class="stat"><small>Oda</small><b>${state.orders.length}</b></div>
      <div class="stat"><small>Wateja</small><b>${state.customers.length}</b></div>
      <div class="stat"><small>Stock</small><b>${state.receipts.length}</b></div>
    </section>`;
}

async function render() {
  if (!state.user) return login();
  await loadData();

  let body;

  switch (state.section) {
    case 'dashboard': body = dashboard(); break;
    case 'permits': body = permitsPage(); break;
    case 'orders': body = ordersPage(); break;
    case 'customers': body = customersPage(); break;
    case 'stock': body = stockPage(); break;
    case 'signatures': body = signaturePage(); break;
    case 'reports': body = reportsPage(); break;
    default: body = dashboard();
  }

  layout(body);
  bindForms();
}

function bindForms() {
  const customerForm = document.querySelector('#customerForm');const permitSearch = document.querySelector('#permitSearch');

if (permitSearch) {
  permitSearch.oninput = () => {
    const query = permitSearch.value.toLowerCase().trim();

    document.querySelectorAll('#permitsTable tbody tr').forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(query)
        ? ''
        : 'none';
    });
  };
}

  if (customerForm) customerForm.onsubmit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(customerForm));

    const { error } = await supabase.from('customers').insert(form);

    if (error) return notice(error.message, true);

    notice('Mteja amehifadhiwa.');
    await render();
  };

  const permitForm = document.querySelector('#permitForm');

  if (permitForm) permitForm.onsubmit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(permitForm));
    form.quantity = Number(form.quantity);
    if (!form.delivery_date) delete form.delivery_date;

    const { error } = await supabase.from('permits').insert({
      ...form,
      created_by: state.user.id
    });

    if (error) return notice(error.message, true);

    notice('Kibali kimehifadhiwa.');
    await render();
  };

  const orderForm = document.querySelector('#orderForm');

  if (orderForm) orderForm.onsubmit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(orderForm));
    form.quantity = Number(form.quantity);

    const { error } = await supabase.from('orders').insert(form);

    if (error) return notice(error.message, true);

    notice('Oda imehifadhiwa.');
    await render();
  };

  const stockForm = document.querySelector('#stockForm');

  if (stockForm) stockForm.onsubmit = async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(stockForm));
    form.expected_quantity = Number(form.expected_quantity);

    const { error } = await supabase.from('stock_receipts').insert(form);

    if (error) return notice(error.message, true);

    notice('Mzigo umehifadhiwa na kusubiri ukaguzi wa Assistant.');
    await render();
  };

  document.querySelectorAll('.accept').forEach(button => {
    button.onclick = async () => {
      const answer = prompt('Weka kiasi halisi kilichopokelewa (tani):');
      if (answer === null) return;

      const quantity = Number(answer);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return notice('Weka kiasi sahihi kinachozidi sifuri.', true);
      }

      const { error } = await supabase.rpc('assistant_check_stock', {
        p_receipt_id: button.dataset.id,
        p_actual_quantity: quantity
      });

      if (error) return notice(error.message, true);

      notice('Ukaguzi wa stock umetumwa kwa BOSS.');
      await render();
    };
  });

  document.querySelectorAll('.approve-stock').forEach(button => {
    button.onclick = async () => {
      if (!confirm('Unathibitisha kupokelewa kwa kiasi hiki cha stock?')) return;

      const { error } = await supabase.rpc('boss_approve_stock', {
        p_receipt_id: button.dataset.id
      });

      if (error) return notice(error.message, true);

      notice('Stock imeidhinishwa.');
      await render();
    };
  });

  document.querySelectorAll('.resolve-stock').forEach(button => {
    button.onclick = async () => {
      const quantity = Number(prompt('Weka kiasi utakachokubali (tani):'));
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return notice('Kiasi si sahihi.', true);
      }

      const note = prompt('Eleza sababu ya tofauti:') || '';

      const { error } = await supabase.rpc('boss_resolve_stock', {
        p_receipt_id: button.dataset.id,
        p_approved_quantity: quantity,
        p_note: note
      });

      if (error) return notice(error.message, true);

      notice('Tofauti imetatuliwa na stock imeidhinishwa.');
      await render();
    };
  });

  document.querySelectorAll('.sign-permit').forEach(button => {
    button.onclick = () => openSignature(button.dataset.id, 'permit');
  });

  document.querySelectorAll('.sign-order').forEach(button => {
    button.onclick = () => openSignature(button.dataset.id, 'order');
  });

  document.querySelectorAll('.approve-signature').forEach(button => {
    button.onclick = () => reviewSignature(button.dataset.id, 'APPROVED');
  });

  document.querySelectorAll('.reject-signature').forEach(button => {
    button.onclick = () => reviewSignature(button.dataset.id, 'REJECTED');
  });

  document.querySelectorAll('.view-signature').forEach(button => {
    button.onclick = () => viewSignature(button.dataset.id);
  });
}

async function init() {
  if (!supabase) return login();

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    notice(error.message, true);
    return login();
  }

  if (!data.session) return login();

  state.user = data.session.user;

  const ok = await loadRole();
  if (ok) await render();

  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      state.user = null;
      state.role = null;
      state.profileName = '';
      login();
    }
  });
}

init();
