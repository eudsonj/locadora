const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

// Simulação de "banco de dados" em memória
const users = []; // { id, email, type: 'PF'|'PJ' }
const sessions = {}; // token -> userId
const orders = []; // { id, userId, type: 'ALUGUEL'|'COMPRA'|'SERVICO', item, amount, status, paymentCode }

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || !sessions[token]) return res.status(401).json({ error: 'Não autenticado' });
  req.userId = sessions[token];
  next();
}

// Auth
app.post('/api/auth/register', (req, res) => {
  const { email, type } = req.body;
  if (!email || !['PF', 'PJ'].includes(type)) {
    return res.status(400).json({ error: 'Email e tipo (PF/PJ) são obrigatórios' });
  }
  const exists = users.find(u => u.email === email);
  if (exists) return res.status(400).json({ error: 'Usuário já cadastrado' });
  const user = { id: uuidv4(), email, type };
  users.push(user);
  const token = uuidv4();
  sessions[token] = user.id;
  res.json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { email } = req.body;
  const user = users.find(u => u.email === email);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
  const token = uuidv4();
  sessions[token] = user.id;
  res.json({ token, user });
});

app.get('/api/me', authMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.userId);
  res.json({ user });
});

// Catálogo
const cars = [
  { id: 'c1', name: 'Sedan Conforto', daily: 180, price: 90000 },
  { id: 'c2', name: 'SUV Familiar', daily: 250, price: 120000 },
  { id: 'c3', name: 'Hatch Econômico', daily: 150, price: 70000 }
];

const services = [
  { id: 's1', name: 'Revisão completa', amount: 1000 },
  { id: 's2', name: 'Troca de óleo', amount: 250 },
  { id: 's3', name: 'Alinhamento e balanceamento', amount: 180 }
];

app.get('/api/cars', (req, res) => res.json({ cars }));
app.get('/api/services', (req, res) => res.json({ services }));

// Pedidos (alugar/comprar/serviço)
app.post('/api/orders', authMiddleware, (req, res) => {
  const { type, itemId, days } = req.body;
  const user = users.find(u => u.id === req.userId);

  if (!['ALUGUEL', 'COMPRA', 'SERVICO'].includes(type)) {
    return res.status(400).json({ error: 'Tipo inválido' });
  }

  let item, amount = 0;

  if (type === 'ALUGUEL') {
    item = cars.find(c => c.id === itemId);
    if (!item) return res.status(404).json({ error: 'Carro não encontrado' });
    const d = Math.max(1, Number(days || 1));
    amount = item.daily * d;
  } else if (type === 'COMPRA') {
    item = cars.find(c => c.id === itemId);
    if (!item) return res.status(404).json({ error: 'Carro não encontrado' });
    amount = item.price;
  } else if (type === 'SERVICO') {
    item = services.find(s => s.id === itemId);
    if (!item) return res.status(404).json({ error: 'Serviço não encontrado' });
    amount = item.amount;
  }

  // Gera um código de pagamento simples (linha digitável simulada)
  const paymentCode = `PAY-${uuidv4()}`; // Pode integrar com PIX/boletos reais
  const order = {
    id: uuidv4(),
    userId: user.id,
    type,
    item: { id: item.id, name: item.name },
    amount,
    status: 'PENDENTE',
    paymentCode
  };
  orders.push(order);
  res.json({ order });
});

app.get('/api/orders', authMiddleware, (req, res) => {
  const myOrders = orders.filter(o => o.userId === req.userId);
  res.json({ orders: myOrders });
});

app.post('/api/orders/:id/pay', authMiddleware, (req, res) => {
  const order = orders.find(o => o.id === req.params.id && o.userId === req.userId);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
  order.status = 'PAGO';
  res.json({ order });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`API rodando na porta ${PORT}`));
