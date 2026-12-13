import './style.css';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

const state = { user: null, role: null, section: 'dashboard', permits: [], receipts: [], customers: [], orders: [] };
const app = document.querySelector('#app');
const money = n => Number(n || 0).toLocaleString('sw-TZ');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notice = (msg, bad=false) => {
  const el = document.querySelector('#notice');
  if (el) { el.textContent = msg; el.className = bad ? 'notice bad' : 'notice'; }
};

function shell(content) {
  app.innerHTML = `
    <header><div class="brand"><div class="logo">ROK</div><div><b>ROK ORDER</b><small>Usimamizi wa vibali, oda na stock</small></div></div>
      <div class="user">${state.user ? `${esc(state.user.email)} · ${state.role === 'boss' ? 'BOSS' : 'ASSISTANT'}` : 'Mfumo wa biashara'}</div>
    </header>
    <div id="notice" class="notice"></div>
    ${content}`;
}
function login() {
  shell(`<main class="login card"><h1>Karibu ROK ORDER</h1><p>Ingia kwenye akaunti yako.</p>
    <form id="loginForm"><label barua pepe<input name="email" type="email" required placeholder="jina@example.com"></label>
    <label>Nenosiri<input name="password" type="password" required placeholder="Nenosiri"></label>
    <button class="primary">Ingia</button></form>
    <p class="muted">Akaunti za BOSS na ASSISTANT zitatengenezwa kwenye Supabase. Hakuna akaunti ya majaribio iliyowekwa.</p></main>`);
  document.querySelector('#loginForm').onsubmit = async e => {
    e.preventDefault();
    if (!supabase) return notice('Database haijaunganishwa bado. Kamilisha usanidi wa Supabase kwanza.', true);
    const fd = new FormData(e.target);
    const { data, error } = await supabase.auth.signInWithPassword({ email: fd.get('email'), password: fd.get('password') });
    if (error) return notice(error.message, true);
    state.user = data.user;
    await loadRole();
    await render();
  };
}
async function loadRole() {
  const { data, error } = await supabase.from('profiles').select('role, full_name').eq('id', state.user.id).single();
  if (error || !data) { await supabase.auth.signOut(); state.user = null; return notice('Akaunti haina wasifu/ruhusa. Wasiliana na BOSS.', true); }
  state.role = data.role;
}
async function loadData() {
  const [p,o,c,r] = await Promise.all([
    supabase.from('permits').select('*').order('created_at',{ascending:false}).limit(100),
    supabase.from('orders').select('*').order('created_at',{ascending:false}).limit(100),
    supabase.from('customers').select('*').order('created_at',{ascending:false}).limit(100),
    supabase.from('stock_receipts').select('*').order('created_at',{ascending:false}).limit(100)
  ]);
  state.permits=p.data||[]; state.orders=o.data||[]; state.customers=c.data||[]; state.receipts=r.data||[];
}
const nav = [
  ['dashboard','Dashibodi','▦'],['permits','Vibali','▤'],['orders','Oda','🛒'],
  ['customers','Wateja','♙'],['stock','Stock','▣'],['signatures','Sahihi za wateja','✍'],['reports','Ripoti','▥']
];
function layout(body) {
  const links = nav.filter(([id]) => state.role === 'boss' || ['dashboard','signatures','stock'].includes(id));
  shell(`<div class="layout"><aside>${links.map(([id,label,icon])=>`<button class="nav ${state.section===id?'active':''}" data-nav="${id}"><span>${icon}</span>${label}</button>`).join('')}
    <button id="logout" class="nav logout">Toka kwenye akaunti</button></aside><main class="content">${body}</main></div>`);
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{state.section=b.dataset.nav;render();});
  document.querySelector('#logout').onclick=async()=>{await supabase.auth.signOut();state.user=null;state.role=null;login();};
}
function dashboard() {
  const pending = state.permits.filter(x=>x.status!=='completed').length;
  const accepted = state.receipts.filter(x=>x.status==='accepted').length;
  return `<h1>Dashibodi</h1><p class="muted">Muhtasari wa shughuli za ROK ORDER.</p>
  <section class="stats"><div class="stat"><small>Jumla ya vibali</small><b>${state.permits.length}</b></div>
  <div class="stat"><small>Vibali vinavyosubiri</small><b>${pending}</b></div>
  <div class="stat"><small>Jumla ya oda</small><b>${state.orders.length}</b></div>
  <div class="stat"><small>Stock iliyokubaliwa</small><b>${accepted}</b></div></section>
  <section class="card"><h2>Karibu, ${state.role==='boss'?'BOSS':'ASSISTANT'}</h2>
  <p>${state.role==='boss'?'Una ruhusa kamili ya kusimamia mfumo, kuthibitisha sahihi na kuongeza stock.':'Unaweza kusimamia sahihi za wateja na kukagua/kukubali stock iliyoletwa na BOSS.'}</p></section>`;
}
function tablePage(title, rows, cols) {
  return `<h1>${title}</h1><div class="card table-wrap"><table><thead><tr>${cols.map(c=>`<th>${c[1]}</th>`).join('')}</tr></thead><tbody>
  ${rows.length?rows.map(row=>`<tr>${cols.map(c=>`<td>${esc(row[c[0]])}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${cols.length}" class="muted">Hakuna taarifa bado.</td></tr>`}</tbody></table></div>`;
}
function permitsPage() {
  const bossForm = state.role==='boss'?`<form id="permitForm" class="card form-grid"><h2 class="full">Sajili kibali</h2>
    <label>Namba ya kibali<input name="permit_no" required></label><label>Mteja<select name="customer_id" required>${state.customers.map(c=>`<option value="${c.id}">${esc(c.full_name)}</option>`).join('')}</select></label>
    <label>Bidhaa/mzigo<input name="product" required></label><label>Kiasi (tani)<input name="quantity_tons" type="number" min="0.001" step="0.001" required></label>
    <button class="primary full">Hifadhi kibali</button></form>`:'';
  return `<h1>Vibali</h1>${bossForm}${tablePage('Orodha ya vibali',state.permits,[['permit_no','Namba'],['product','Mzigo'],['quantity_tons','Tani'],['status','Hali']])}`;
}
function customersPage() {
 return `<h1>Wateja</h1>${state.role==='boss'?`<form id="customerForm" class="card form-grid"><h2 class="full">Sajili mteja</h2><label>Jina kamili<input name="full_name" required></label><label>Simu<input name="phone"></label><button class="primary full">Hifadhi mteja</button></form>`:''}${tablePage('Orodha ya wateja',state.customers,[['full_name','Jina'],['phone','Simu']])}`;
}
function stockPage() {
 const bossForm = state.role==='boss'?`<form id="stockForm" class="card form-grid"><h2 class="full">Ongeza stock inayosubiri kukaguliwa</h2>
 <label>Bidhaa<input name="product" required></label><label>Kiasi kinachotarajiwa (tani)<input name="expected_quantity" type="number" min="0.001" step="0.001" required></label>
 <label>Mtoa mzigo<input name="supplier"></label><label>Maelezo<input name="notes"></label><button class="primary full">Tuma kwa Assistant</button></form>`:'';
 const rows = state.receipts.map(r=>`<tr><td>${esc(r.product)}</td><td>${esc(r.expected_quantity)}</td><td>${esc(r.actual_quantity??'—')}</td><td>${esc(r.status)}</td><td>${r.status==='pending'&&state.role==='assistant'?`<button class="small accept" data-id="${r.id}">Kagua / Kubali</button>`:''}</td></tr>`).join('');
 return `<h1>Stock</h1>${bossForm}<div class="card table-wrap"><table><thead><tr><th>Bidhaa</th><th>Inayotarajiwa</th><th>Iliyopokelewa</th><th>Hali</th><th>Hatua</th></tr></thead><tbody>${rows||'<tr><td colspan="5">Hakuna stock iliyosajiliwa.</td></tr>'}</tbody></table></div>`;
}
function signaturePage() {
 const rows = state.permits.filter(p=>p.status!=='completed').map(p=>`<tr><td>${esc(p.permit_no)}</td><td>${esc(p.product)}</td><td>${esc(p.quantity_tons)} tani</td><td><button class="small sign" data-id="${p.id}">Saini mteja</button></td></tr>`).join('');
 return `<h1>Sahihi za wateja</h1><p class="muted">${state.role==='boss'?'Kagua na uidhinishe sahihi zilizowasilishwa.':'Fungua kibali na mteja asaini kwenye skrini.'}</p>
 <div class="card table-wrap"><table><thead><tr><th>Kibali</th><th>Mzigo</th><th>Kiasi</th><th>Hatua</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Hakuna vibali vinavyosubiri.</td></tr>'}</tbody></table></div>
 <div id="signatureModal"></div>`;
}
async function render() {
 if (!state.user) return login();
 if (!state.role) return;
 await loadData();
 let body = state.section==='dashboard'?dashboard():
 state.section==='permits'?permitsPage():
 state.section==='customers'?customersPage():
 state.section==='stock'?stockPage():
 state.section==='signatures'?signaturePage():
 state.section==='orders'?tablePage('Oda',state.orders,[['order_no','Namba ya oda'],['status','Hali']]):
 tablePage('Ripoti',[],[['status','Hali']]);
 layout(body);
 bindForms();
}
function bindForms() {
 const cf=document.querySelector('#customerForm');
 if(cf) cf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(cf));const {error}=await supabase.from('customers').insert(f);if(error)return notice(error.message,true);notice('Mteja amehifadhiwa.');render();};
 const pf=document.querySelector('#permitForm');
 if(pf) pf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(pf));f.quantity_tons=Number(f.quantity_tons);const {error}=await supabase.from('permits').insert(f);if(error)return notice(error.message,true);notice('Kibali kimehifadhiwa.');render();};
 const sf=document.querySelector('#stockForm');
 if(sf) sf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(sf));f.expected_quantity=Number(f.expected_quantity);const {error}=await supabase.from('stock_receipts').insert(f);if(error)return notice(error.message,true);notice('Stock imetumwa kwa Assistant.');render();};
 document.querySelectorAll('.accept').forEach(b=>b.onclick=async()=>{const qty=prompt('Weka kiasi halisi kilichopokelewa (tani):');if(qty===null)return;const n=Number(qty);if(!Number.isFinite(n)||n<0)return notice('Kiasi si sahihi.',true);const {error}=await supabase.rpc('assistant_accept_stock',{receipt_id:b.dataset.id,received_quantity:n});if(error)return notice(error.message,true);notice('Uhakiki umetumwa.');render();});
 document.querySelectorAll('.sign').forEach(b=>b.onclick=()=>openSignature(b.dataset.id));
}
function openSignature(id) {
 const modal=document.querySelector('#signatureModal');
 modal.innerHTML=`<div class="overlay"><div class="card signature-card"><h2>Sahihi ya mteja</h2><p class="muted">Mteja asaini ndani ya eneo hili.</p><canvas id="sig" width="700" height="250"></canvas><div class="actions"><button id="clearSig" class="secondary">Futa</button><button id="saveSig" class="primary">Wasilisha sahihi</button><button id="closeSig" class="secondary">Funga</button></div></div></div>`;
 const canvas=document.querySelector('#sig'),ctx=canvas.getContext('2d');ctx.strokeStyle='#173b63';ctx.lineWidth=3;ctx.lineCap='round';
 let drawing=false, touched=false;
 const pos=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};};
 canvas.onpointerdown=e=>{drawing=true;touched=true;canvas.setPointerCapture(e.pointerId);const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y);};
 canvas.onpointermove=e=>{if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke();};
 canvas.onpointerup=()=>drawing=false;canvas.onpointercancel=()=>drawing=false;
 document.querySelector('#clearSig').onclick=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);touched=false;};
 document.querySelector('#closeSig').onclick=()=>modal.innerHTML='';
 document.querySelector('#saveSig').onclick=async()=>{if(!touched)return notice('Mteja hajaweka sahihi.',true);const image=canvas.toDataURL('image/png');const {error}=await supabase.from('customer_signatures').insert({permit_id:id,signature_data:image});if(error)return notice(error.message,true);modal.innerHTML='';notice('Sahihi imetumwa kwa BOSS kwa uthibitisho.');render();};
}
async function init() {
 if (!supabase) return login();
 const {data:{session}}=await supabase.auth.getSession();
 if (!session) return login();
 state.user=session.user;await loadRole();await render();
 supabase.auth.onAuthStateChange((_event,session)=>{if(!session){state.user=null;state.role=null;login();}});
}
init();
