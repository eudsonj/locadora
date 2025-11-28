const API = 'http://localhost:4000/api';

const state = {
  token: null,
  user: null,
  cars: [],
  services: [],
  orders: [],
  currentView: 'home',
  currentPayment: null
};

function setView(view) {
  state.currentView = view;
  ['homeView','alugarView','comprarView','servicosView','pagamentosView'].forEach(id => {
    document.getElementById(id).classList.toggle('hidden', !id.startsWith(view));
  });
  if (view === 'alugar') renderAlugar();
  if (view === 'comprar') renderComprar();
  if (view === 'servicos') renderServicos();
  if (view === 'pagamentos') renderPayments();
}

async function api(path, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Erro ${res.status}`);
  }
  return res.json();
}

function initNav() {
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.addEventListener('click', () => {
      const v = b.dataset.view;
      if (!state.user && v !== 'home') return alert('Faça login para continuar.');
      setView(v);
    });
  });
  document.getElementById('logoutBtn').addEventListener('click', () => {
    state.token = null; state.user = null; state.orders = [];
    document.getElementById('userInfo').textContent = '';
    setView('home');
  });
}

function renderUser() {
  const el = document.getElementById('userInfo');
  if (state.user) el.textContent = `${state.user.email} • ${state.user.type}`;
}

async function loadCatalog() {
  const c = await api('/cars');
  const s = await api('/services');
  state.cars = c.cars;
  state.services = s.services;
}

function cardHTML({ title, description, priceLabel, actions = [] }) {
  const wrap = document.createElement('div');
  wrap.className = 'item-card';
  const h = document.createElement('h4');
  h.textContent = title;
  const d = document.createElement('p');
  d.textContent = description;
  const p = document.createElement('div');
  p.className = 'price';
  p.textContent = priceLabel;
  const act = document.createElement('div');
  act.className = 'actions';
  actions.forEach(a => {
    const btn = document.createElement('button');
    btn.textContent = a.label;
    btn.className = a.primary ? 'primary' : '';
    btn.addEventListener('click', a.onClick);
    act.appendChild(btn);
  });
  wrap.append(h, d, p, act);
  return wrap;
}

function daysPrompt() {
  const v = prompt('Quantos dias deseja alugar?', '3');
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

async function createOrder(type, itemId, extra = {}) {
  try {
    const { order } = await api('/orders', 'POST', { type, itemId, ...extra });
    alert(`Pedido criado: ${order.id} • Valor R$ ${order.amount.toFixed(2)}`);
    state.orders.push(order);
    setView('pagamentos');
  } catch (e) {
    alert(e.message);
  }
}

function renderAlugar() {
  const root = document.getElementById('alugarList');
  root.innerHTML = '';
  state.cars.forEach(car => {
    const node = cardHTML({
      title: car.name,
      description: `Diária R$ ${car.daily.toFixed(2)}`,
      priceLabel: `A partir de R$ ${car.daily.toFixed(2)}/dia`,
      actions: [
        { label: 'Calcular', onClick: () => {
            const d = daysPrompt(); if (d == null) return;
            alert(`Total: R$ ${(car.daily * d).toFixed(2)} para ${d} dias`);
          }
        },
        { label: 'Alugar', primary: true, onClick: () => {
            const d = daysPrompt(); if (d == null) return;
            createOrder('ALUGUEL', car.id, { days: d });
          }
        }
      ]
    });
    root.appendChild(node);
  });
}

function renderComprar() {
  const root = document.getElementById('comprarList');
  root.innerHTML = '';
  state.cars.forEach(car => {
    const node = cardHTML({
      title: car.name,
      description: 'Compra imediata com garantia premium.',
      priceLabel: `Preço R$ ${car.price.toFixed(2)}`,
      actions: [
        { label: 'Detalhes', onClick: () => alert(`Detalhes de ${car.name}`) },
        { label: 'Comprar', primary: true, onClick: () => createOrder('COMPRA', car.id) }
      ]
    });
    root.appendChild(node);
  });
}

function renderServicos() {
  const root = document.getElementById('servicosList');
  root.innerHTML = '';
  state.services.forEach(svc => {
    const node = cardHTML({
      title: svc.name,
      description: 'Serviço realizado por equipe técnica especializada.',
      priceLabel: `Valor R$ ${svc.amount.toFixed(2)}`,
      actions: [
        { label: 'Agendar', primary: true, onClick: () => createOrder('SERVICO', svc.id) }
      ]
    });
    root.appendChild(node);
  });
}

async function loadOrders() {
  const { orders } = await api('/orders');
  state.orders = orders;
}

function renderPayments() {
  const root = document.getElementById('ordersList');
  root.innerHTML = '';

  state.orders.forEach(ord => {
    const node = cardHTML({
      title: `${ord.type} — ${ord.item.name}`,
      description: `Status: ${ord.status}`,
      priceLabel: `Valor R$ ${ord.amount.toFixed(2)}`,
      actions: [
        { label: 'Pagar', primary: true, onClick: () => openPayment(ord) }
      ]
    });
    root.appendChild(node);
  });
}

function openPayment(order) {
  state.currentPayment = order;
  document.getElementById('pmOrderId').textContent = order.id;
  document.getElementById('pmItem').textContent = order.item.name;
  document.getElementById('pmAmount').textContent = order.amount.toFixed(2);
  document.getElementById('pmCode').textContent = order.paymentCode;

  const qrRoot = document.getElementById('qrcode');
  qrRoot.innerHTML = '';
  // Conteúdo do QR Code pode ser um payload PIX ou o próprio código de pagamento
  new QRCode(qrRoot, {
    text: `LOCADORA|ORDER=${order.id}|AMOUNT=${order.amount.toFixed(2)}|CODE=${order.paymentCode}`,
    width: 180,
    height: 180,
    colorDark: "#000000",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M
  });

  document.getElementById('paymentModal').classList.remove('hidden');
}

function closePayment() {
  document.getElementById('paymentModal').classList.add('hidden');
  state.currentPayment = null;
}

async function confirmPayment() {
  if (!state.currentPayment) return;
  try {
    const { order } = await api(`/orders/${state.currentPayment.id}/pay`, 'POST');
    // Atualiza estado local
    const idx = state.orders.findIndex(o => o.id === order.id);
    if (idx >= 0) state.orders[idx] = order;
    alert('Pagamento confirmado!');
    closePayment();
    renderPayments();
  } catch (e) {
    alert(e.message);
  }
}

function initAuth() {
  document.getElementById('registerBtn').addEventListener('click', async () => {
    const email = document.getElementById('regEmail').value.trim();
    const type = document.querySelector('input[name="regType"]:checked')?.value;
    if (!email) return alert('Informe o email.');
    try {
      const { token, user } = await api('/auth/register', 'POST', { email, type });
      state.token = token; state.user = user;
      renderUser();
      await loadCatalog();
      await loadOrders();
      setView('alugar');
    } catch (e) {
      alert(e.message);
    }
  });

  document.getElementById('loginBtn').addEventListener('click', async () => {
    const email = document.getElementById('loginEmail').value.trim();
    if (!email) return alert('Informe o email.');
    try {
      const { token, user } = await api('/auth/login', 'POST', { email });
      state.token = token; state.user = user;
      renderUser();
      await loadCatalog();
      await loadOrders();
      setView('alugar');
    } catch (e) {
      alert(e.message);
    }
  });

  document.getElementById('closeModal').addEventListener('click', closePayment);
  document.getElementById('confirmPay').addEventListener('click', confirmPayment);
}

window.addEventListener('DOMContentLoaded', () => {
  initNav();
  initAuth();
  setView('home');
});
