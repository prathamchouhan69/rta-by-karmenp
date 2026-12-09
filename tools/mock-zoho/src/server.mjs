import { createServer } from 'node:http';
import { generateSeedData } from './seed.mjs';

const seed = generateSeedData();
const port = parseInt(process.env.PORT || '4010', 10);

const sendJson = (res, status, data) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key'
  });
  res.end(JSON.stringify(data));
};

const faultState = {
  mode: null,
  until: 0,
};

function activeFault(req) {
  const headerFault = req.headers['x-mock-fail'];
  if (typeof headerFault === 'string' && headerFault) return headerFault;
  if (faultState.mode && (faultState.until === 0 || Date.now() < faultState.until)) {
    return faultState.mode;
  }
  faultState.mode = null;
  faultState.until = 0;
  return null;
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key, X-Mock-Fail'
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  const path = url.pathname.replace(/^\/api\/v1\//, '/');

  // Fault injection control endpoints (Prompt 03)
  if (path === '/__mock/fault' && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const mode = body.mode || null;
    const durations = { '429': 60_000, '5xx': 30_000, '500': 30_000 };
    const ttl = typeof body.durationMs === 'number' ? body.durationMs : (durations[mode] ?? 0);
    faultState.mode = mode;
    faultState.until = ttl > 0 ? Date.now() + ttl : 0;
    return sendJson(res, 200, { ok: true, mode: faultState.mode, until: faultState.until });
  }
  if (path === '/__mock/reset' && req.method === 'POST') {
    faultState.mode = null;
    faultState.until = 0;
    return sendJson(res, 200, { ok: true, reset: true });
  }

  const fault = activeFault(req);
  if (fault === 'drop') {
    req.socket.destroy();
    return;
  }
  if (fault === 'latency' || fault === 'slow') {
    await new Promise((r) => setTimeout(r, 8000));
  }
  if (fault === 'token-store-down' && path.includes('/oauth')) {
    return sendJson(res, 503, { error: 'token_store_unavailable', message: 'Token store unavailable' });
  }
  if (fault === '401') {
    return sendJson(res, 401, { code: 401, message: 'Invalid OAuth token' });
  }
  if (fault === '429') {
    res.setHeader('Retry-After', '60');
    return sendJson(res, 429, { code: 429, message: 'Too many requests to Zoho Books' });
  }
  if (fault === '500' || fault === '5xx') {
    return sendJson(res, 500, { code: 500, message: 'Internal Zoho Books error' });
  }

  if (path === '/oauth/v2/token') {
    return sendJson(res, 200, { access_token: 'mock-zoho-access-token', expires_in: 3600, token_type: 'Bearer' });
  }

  // /organizations
  if (path === '/organizations' || path === '/organization') {
    return sendJson(res, 200, {
      code: 0,
      message: 'success',
      organizations: [{ organization_id: 'org-karm-01', name: 'Karm Enterprises', currency_code: 'INR', time_zone: 'Asia/Kolkata' }],
      organization: { organization_id: 'org-karm-01', name: 'Karm Enterprises', currency_code: 'INR', time_zone: 'Asia/Kolkata' }
    });
  }

  // /contacts
  if (path === '/contacts') {
    return sendJson(res, 200, { code: 0, message: 'success', contacts: seed.contacts, page_context: { page: 1, per_page: 200, has_more_page: false } });
  }
  if (path.startsWith('/contacts/')) {
    const id = path.slice('/contacts/'.length);
    const item = seed.contacts.find(c => c.contact_id === id || c.contact_name === id) || seed.contacts[0];
    return sendJson(res, 200, { code: 0, message: 'success', contact: item });
  }

  // /items
  if (path === '/items') {
    return sendJson(res, 200, { code: 0, message: 'success', items: seed.items, page_context: { page: 1, per_page: 200, has_more_page: false } });
  }
  if (path.startsWith('/items/')) {
    const id = path.slice('/items/'.length);
    const item = seed.items.find(i => i.item_id === id) || seed.items[0];
    return sendJson(res, 200, { code: 0, message: 'success', item });
  }

  // /settings/taxes or /taxes
  if (path === '/settings/taxes' || path === '/taxes') {
    return sendJson(res, 200, { code: 0, message: 'success', taxes: seed.taxes });
  }

  // /invoices
  if (path === '/invoices') {
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        const invNum = `INV-KE-${Date.now().toString().slice(-6)}`;
        const created = {
          invoice_id: `inv-created-${Date.now()}`,
          invoice_number: invNum,
          customer_name: 'Created via Mock',
          total: '64944.84',
          total_formatted: '₹64,944.84',
          balance: '64944.84',
          balance_formatted: '₹64,944.84',
          status: 'draft'
        };
        sendJson(res, 201, { code: 0, message: 'The invoice has been created.', invoice: created });
      });
      return;
    }
    return sendJson(res, 200, {
      code: 0,
      message: 'success',
      invoices: seed.invoices,
      page_context: { page: 1, per_page: 200, has_more_page: false }
    });
  }

  if (path.startsWith('/invoices/')) {
    const id = path.slice('/invoices/'.length);
    if (id.endsWith('/pdf')) {
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      res.end('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n');
      return;
    }
    const item = seed.invoices.find(i => i.invoice_id === id || i.invoice_number === id) || seed.invoices[0];
    return sendJson(res, 200, { code: 0, message: 'success', invoice: item });
  }

  // Generic fallback for any other entity (estimates, bills, retainerinvoices, etc.)
  return sendJson(res, 200, {
    code: 0,
    message: 'success',
    data: seed.invoices[0],
    invoices: seed.invoices
  });
});

server.listen(port, () => {
  console.log(`Practice Zoho listening on http://localhost:${port} (seed: ${seed.contacts.length} contacts, ${seed.items.length} items, ${seed.invoices.length} invoices)`);
});
