import { orderGuard } from './order-guard.js';
import { loginLimit } from './login-limit.js';
import { adminGuard } from './admin-guard.js';
import express from 'express';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { registerAccountRoutes } from './account-auth.js';
import { db, initDatabase } from './db.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const allowedOrigins = new Set([
  'http://localhost:5175', 'http://127.0.0.1:5175',
  'http://localhost:5173', 'http://127.0.0.1:5173'
]);
if (process.env.SITE_ORIGIN) allowedOrigins.add(process.env.SITE_ORIGIN);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '100kb', verify: (req, res, buffer) => { req.rawBody = Buffer.from(buffer); } }));
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.use('/api/account/login', loginLimit);
app.use('/api/orders', orderGuard);

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const statuses = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
const trackingAttempts = new Map();
const adminEventClients = new Set();
function publishAdminEvent(type, orderId) {
  const payload = JSON.stringify({ type, orderId, at: new Date().toISOString() });
  for (const client of adminEventClients) {
    try { client.write(`event: orders\ndata: ${payload}\n\n`); }
    catch { adminEventClients.delete(client); }
  }
}


function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID &&
    process.env.WHATSAPP_TEMPLATE_NAME && process.env.WHATSAPP_API_VERSION);
}

async function sendOrderConfirmation(customer, order) {
  if (!customer.whatsappOptIn || !whatsappConfigured()) return;
  const phone = `91${customer.phone}`;
  const version = clean(process.env.WHATSAPP_API_VERSION, 12);
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'template',
    template: {
      name: clean(process.env.WHATSAPP_TEMPLATE_NAME, 512),
      language: { code: clean(process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en', 20) },
      components: [{
        type: 'body',
        parameters: [
          { type: 'text', text: customer.name },
          { type: 'text', text: order.orderId },
          { type: 'text', text: String(order.total) },
          { type: 'text', text: order.paymentMethod }
        ]
      }]
    }
  };
  const response = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    console.error('WhatsApp order notification failed:', response.status, result.error?.code || 'API_ERROR');
    return;
  }
  console.log('WhatsApp order confirmation accepted by Meta for order:', order.orderId);
}

app.get('/api/whatsapp/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN &&
      token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && typeof challenge === 'string') {
    return res.status(200).type('text/plain').send(challenge);
  }
  return res.sendStatus(403);
});

app.post('/api/whatsapp/webhook', (req, res) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const signature = req.get('x-hub-signature-256') || '';
  if (!appSecret || !req.rawBody || !signature.startsWith('sha256=')) return res.sendStatus(401);
  const expected = createHmac('sha256', appSecret).update(req.rawBody).digest();
  let supplied;
  try { supplied = Buffer.from(signature.slice(7), 'hex'); } catch { return res.sendStatus(401); }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.sendStatus(401);
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  for (const entry of entries) {
    for (const change of (Array.isArray(entry.changes) ? entry.changes : [])) {
      const value = change.value || {};
      if (Array.isArray(value.messages) && value.messages.length) {
        console.log('WhatsApp inbound webhook received.');
      }
      if (Array.isArray(value.statuses) && value.statuses.length) {
        console.log('WhatsApp message status webhook received.');
      }
    }
  }
  return res.sendStatus(200);
});

registerAccountRoutes(app, db);

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, service: 'mannvasam-cod-orders', database: db.isPostgres ? 'postgres' : 'sqlite' });
  } catch {
    res.status(503).json({ ok: false, service: 'mannvasam-cod-orders', database: 'unavailable' });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const customer = req.body?.customer || {};
    const rawItems = req.body?.items;
    const data = {
      name: clean(customer.name, 100), phone: clean(customer.phone, 10),
      email: clean(customer.email, 150), address: clean(customer.address, 1000),
      city: clean(customer.city, 100), state: clean(customer.state, 100),
      pincode: clean(customer.pincode, 6), landmark: clean(customer.landmark, 200),
      note: clean(customer.note, 500),
      whatsappOptIn: customer.whatsappOptIn === 'yes' || customer.whatsappOptIn === true
    };
    if (!data.name || !/^[6-9]\d{9}$/.test(data.phone) ||
        !data.address || !data.city || !data.state || !/^\d{6}$/.test(data.pincode)) {
      return res.status(400).json({ error: 'Please check your name, mobile number and delivery address.' });
    }
    if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 30) {
      return res.status(400).json({ error: 'Your bag is empty or invalid.' });
    }
    const items = [];
    let subtotal = 0;
    for (const item of rawItems) {
      const qty = Number(item.qty), price = Number(item.price);
      const name = clean(item.name, 120), pack = clean(item.pack, 40), id = clean(item.id, 100);
      if (!id || !name || !pack || !Number.isInteger(qty) || qty < 1 || qty > 20 ||
          !Number.isFinite(price) || price < 1 || price > 100000) {
        return res.status(400).json({ error: 'A cart item is invalid.' });
      }
      const lineTotal = price * qty;
      subtotal += lineTotal;
      items.push({ id, name, pack, price, qty, lineTotal });
    }
    if (!Number.isFinite(subtotal) || subtotal > 2000000) return res.status(400).json({ error: 'Order total is invalid.' });
    const cityKey = data.city.toLowerCase().replace(/[.]/g, '').trim();
    const stateKey = data.state.toLowerCase().replace(/[^a-z]/g, '');
    const courierCharge = cityKey === 'chennai' || cityKey.startsWith('chennai ')
      ? 40 : ['tamilnadu', 'tn'].includes(stateKey) ? 60 : 80;
    const total = subtotal + courierCharge;
    const date = new Date();
    const day = date.toISOString().slice(0, 10).replaceAll('-', '');
    const orderCode = `MV-${day}-${randomBytes(3).toString('hex').toUpperCase()}`;
    await db.query(`
      INSERT INTO orders
      (order_code, customer_json, items_json, subtotal, courier_charge, total, payment_method, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'COD', 'Pending', ?)
    `, [orderCode, JSON.stringify(data), JSON.stringify(items), subtotal, courierCharge, total, date.toISOString()]);
    publishAdminEvent('created', orderCode);
    const createdOrder = { orderId: orderCode, status: 'Pending', paymentMethod: 'Cash on Delivery', subtotal, courierCharge, total, items };
    void sendOrderConfirmation(data, createdOrder).catch(error => {
      console.error('WhatsApp order notification error:', error?.name || 'SEND_FAILED');
    });
    res.status(201).json({ ok: true, order: {
      orderId: orderCode, status: 'Pending', paymentMethod: 'Cash on Delivery',
      subtotal, courierCharge, total, items
    }});
  } catch (error) {
    console.error('Order creation failed:', error);
    res.status(500).json({ error: 'Unable to save this order.' });
  }
});

app.post('/api/track-order', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (trackingAttempts.get(ip) || []).filter(time => now - time < 10 * 60 * 1000);
  if (recent.length >= 12) return res.status(429).json({ error: 'Too many attempts. Please try again in 10 minutes.' });
  recent.push(now); trackingAttempts.set(ip, recent);
  const orderId = clean(req.body?.orderId, 40).toUpperCase();
  const phone = clean(req.body?.phone, 10);
  if (!/^MV-\d{8}-[A-F0-9]{6}$/.test(orderId) || !/^[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ error: 'Enter a valid order number and 10-digit mobile number.' });
  }
  try {
    const result = await db.query('SELECT * FROM orders WHERE order_code = ?', [orderId]);
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'We could not find an order with those details.' });
    const customer = JSON.parse(row.customer_json);
    if (customer.phone !== phone) return res.status(404).json({ error: 'We could not find an order with those details.' });
    res.json({ ok: true, order: {
      orderId: row.order_code, status: row.status, paymentMethod: row.payment_method,
      subtotal: Number(row.subtotal), courierCharge: Number(row.courier_charge || 0),
      total: Number(row.total || row.subtotal), items: JSON.parse(row.items_json), createdAt: row.created_at
    }});
  } catch (error) {
    console.error('Order tracking failed:', error);
    res.status(500).json({ error: 'Unable to look up this order right now.' });
  }
});

app.use('/api/admin', adminGuard);
app.get('/api/admin/events', (req, res) => {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  adminEventClients.add(res);
  res.write('event: connected\ndata: {}\n\n');
  const heartbeat = setInterval(() => {
    try { res.write(': keepalive\n\n'); } catch {}
  }, 25000);
  req.on('close', () => {
    clearInterval(heartbeat);
    adminEventClients.delete(res);
  });
});
app.get('/api/admin/orders', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM orders ORDER BY id DESC LIMIT 200');
    res.json(result.rows.map(row => ({
      orderId: row.order_code, customer: JSON.parse(row.customer_json),
      items: JSON.parse(row.items_json), subtotal: Number(row.subtotal),
      courierCharge: Number(row.courier_charge || 0), total: Number(row.total || row.subtotal),
      paymentMethod: row.payment_method, status: row.status, createdAt: row.created_at
    })));
  } catch (error) {
    console.error('Admin orders failed:', error);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

app.patch('/api/admin/orders/:orderId/status', async (req, res) => {
  const status = clean(req.body?.status, 30);
  if (!statuses.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
  try {
    const result = await db.query('UPDATE orders SET status = ? WHERE order_code = ?', [status, clean(req.params.orderId, 50)]);
    if (!result.rowCount) return res.status(404).json({ error: 'Order not found.' });
    publishAdminEvent('status', clean(req.params.orderId, 50));
    res.json({ ok: true, status });
  } catch (error) {
    console.error('Order status update failed:', error);
    res.status(500).json({ error: 'Unable to update order status.' });
  }
});

app.use(express.static(path.resolve('dist')));

await initDatabase();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`MANNVASAM backend listening on port ${PORT}; database: ${db.isPostgres ? 'PostgreSQL' : 'local SQLite'}`);
  console.log('Cash on Delivery only. No online payment gateway is connected.');
});
