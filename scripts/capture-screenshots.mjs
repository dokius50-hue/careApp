import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../docs/screenshots');
const baseURL = process.env.SCREENSHOT_BASE_URL ?? 'http://localhost:5175';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ORG_ID = '22222222-2222-4222-8222-222222222222';
const BANK_ID = '33333333-3333-4333-8333-333333333333';
const VOL_ANNA = '44444444-4444-4444-8444-444444444444';
const VOL_LUCA = '55555555-5555-4555-8555-555555555555';
const VOL_MAYA = '66666666-6666-4666-8666-666666666666';

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const nowSec = Math.floor(Date.now() / 1000);
const accessToken = [
  b64url({ alg: 'HS256', typ: 'JWT' }),
  b64url({
    aud: 'authenticated',
    exp: nowSec + 3600,
    iat: nowSec,
    sub: USER_ID,
    email: 'demo@shopeto.org',
    role: 'authenticated',
  }),
  'screenshot',
].join('.');

const user = {
  id: USER_ID,
  email: 'demo@shopeto.org',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-15T10:00:00Z',
};

const session = {
  access_token: accessToken,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: nowSec + 3600,
  refresh_token: 'screenshot-refresh',
  user,
};

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'content-type': 'application/json',
};

const income = [
  { id: 'i1', name: 'Till takings', date: '2026-09-12', amount_cents: 18650, tags: ['sales'] },
  { id: 'i2', name: 'Card donations', date: '2026-09-11', amount_cents: 4200, tags: ['donations'] },
  { id: 'i3', name: 'Till takings', date: '2026-09-10', amount_cents: 15420, tags: ['sales'] },
  { id: 'i4', name: 'Book sale', date: '2026-09-08', amount_cents: 8750, tags: ['sales'] },
  { id: 'i5', name: 'Till takings', date: '2026-09-06', amount_cents: 13200, tags: ['sales'] },
  { id: 'i6', name: 'Gift aid', date: '2026-09-03', amount_cents: 6100, tags: ['donations'] },
];

const expenses = [
  { id: 'e1', name: 'Window cleaner', date: '2026-09-11', amount_cents: 3500, tags: ['shop'] },
  { id: 'e2', name: 'Coffee & tea', date: '2026-09-09', amount_cents: 1840, tags: ['supplies'] },
  { id: 'e3', name: 'Bin bags', date: '2026-09-07', amount_cents: 960, tags: ['supplies'] },
  { id: 'e4', name: 'Printing', date: '2026-09-04', amount_cents: 2250, tags: ['admin'] },
];

const bankTx = [
  { id: 'b1', amount_cents: 45000, note: 'Cash banking', date: '2026-09-12', type: 'deposit', created_at: '2026-09-12T16:00:00Z' },
  { id: 'b2', amount_cents: 12800, note: 'Electricity', date: '2026-09-08', type: 'withdrawal', created_at: '2026-09-08T11:00:00Z' },
  { id: 'b3', amount_cents: 38000, note: 'Cash banking', date: '2026-09-05', type: 'deposit', created_at: '2026-09-05T16:00:00Z' },
  { id: 'b4', amount_cents: 5400, note: 'Insurance', date: '2026-08-28', type: 'withdrawal', created_at: '2026-08-28T09:00:00Z' },
];

const volunteers = [
  { id: VOL_ANNA, name: 'Anna Rossi' },
  { id: VOL_LUCA, name: 'Luca Bianchi' },
  { id: VOL_MAYA, name: 'Maya Chen' },
];

const hours = [
  { id: 'h1', volunteer_id: VOL_ANNA, date: '2026-09-12', hours: 4.0, created_at: '2026-09-12T17:00:00Z', volunteers: { id: VOL_ANNA, name: 'Anna Rossi' } },
  { id: 'h2', volunteer_id: VOL_LUCA, date: '2026-09-12', hours: 3.5, created_at: '2026-09-12T17:05:00Z', volunteers: { id: VOL_LUCA, name: 'Luca Bianchi' } },
  { id: 'h3', volunteer_id: VOL_MAYA, date: '2026-09-11', hours: 5.0, created_at: '2026-09-11T17:00:00Z', volunteers: { id: VOL_MAYA, name: 'Maya Chen' } },
  { id: 'h4', volunteer_id: VOL_ANNA, date: '2026-09-10', hours: 4.5, created_at: '2026-09-10T17:00:00Z', volunteers: { id: VOL_ANNA, name: 'Anna Rossi' } },
  { id: 'h5', volunteer_id: VOL_LUCA, date: '2026-09-08', hours: 6.0, created_at: '2026-09-08T17:00:00Z', volunteers: { id: VOL_LUCA, name: 'Luca Bianchi' } },
  { id: 'h6', volunteer_id: VOL_MAYA, date: '2026-09-06', hours: 3.0, created_at: '2026-09-06T17:00:00Z', volunteers: { id: VOL_MAYA, name: 'Maya Chen' } },
];

const json = (body, extraHeaders = {}) => ({
  status: 200,
  headers: { ...cors, ...extraHeaders },
  body: JSON.stringify(body),
});

const pickColumns = (rows, select) => {
  if (!select || select === '*' || select.includes('(')) return rows;
  const keys = select.split(',').map((s) => s.trim()).filter(Boolean);
  if (keys.length === 0) return rows;
  return rows.map((row) => {
    const out = {};
    for (const key of keys) {
      if (key in row) out[key] = row[key];
    }
    return Object.keys(out).length ? out : row;
  });
};

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

const mockSupabase = async (route) => {
  const request = route.request();
  if (request.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  const url = new URL(request.url());
  const p = url.pathname;
  const select = url.searchParams.get('select') || '';

  if (p.includes('/auth/v1/token') || p.includes('/auth/v1/signup')) {
    await route.fulfill(json({ ...session, user }));
    return;
  }
  if (p.includes('/auth/v1/user') || p.includes('/auth/v1/session')) {
    await route.fulfill(json(user));
    return;
  }
  if (p.includes('/auth/v1/logout')) {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  if (p.includes('/realtime/')) {
    await route.abort();
    return;
  }

  if (p.includes('/rpc/get_org_members_with_details')) {
    await route.fulfill(json([
      { user_id: USER_ID, email: 'demo@shopeto.org', joined_at: '2026-02-01T09:00:00Z' },
    ]));
    return;
  }
  if (p.includes('/rpc/')) {
    await route.fulfill(json({}));
    return;
  }

  if (p.includes('/org_members')) {
    await route.fulfill(json([
      {
        org_id: ORG_ID,
        organisations: { id: ORG_ID, name: "St Mary's Charity Shop", deleted_at: null },
      },
    ]));
    return;
  }
  if (p.includes('/organisations')) {
    await route.fulfill(json([{ id: ORG_ID, name: "St Mary's Charity Shop", deleted_at: null }]));
    return;
  }
  if (p.includes('/income_entries')) {
    await route.fulfill(json(pickColumns(income, select)));
    return;
  }
  if (p.includes('/expense_entries')) {
    await route.fulfill(json(pickColumns(expenses, select)));
    return;
  }
  if (p.includes('/bank_accounts')) {
    await route.fulfill(json(pickColumns(
      [{ id: BANK_ID, opening_balance_cents: 125000, org_id: ORG_ID }],
      select
    )));
    return;
  }
  if (p.includes('/bank_transactions')) {
    await route.fulfill(json(pickColumns(bankTx, select)));
    return;
  }
  if (p.includes('/volunteer_hours')) {
    await route.fulfill(json(pickColumns(hours, select)));
    return;
  }
  if (p.includes('/volunteers')) {
    await route.fulfill(json(pickColumns(volunteers, select)));
    return;
  }

  await route.fulfill(json([]));
};

await page.route(/supabase\.co/i, mockSupabase);

const shot = async (name) => {
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file, type: 'png' });
  console.log('saved', file);
};

const settle = (ms = 500) => page.waitForTimeout(ms);

const freezeMotion = async () => {
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; } .opacity-0 { opacity: 1 !important; }',
  });
};

try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /sign in/i }).first().waitFor({ state: 'visible', timeout: 15000 });
  await freezeMotion();
  await settle(400);
  await shot('01-sign-in');

  await page.evaluate(({ storageKey, sessionJson, orgKey, orgId }) => {
    localStorage.setItem(storageKey, sessionJson);
    localStorage.setItem(orgKey, orgId);
  }, {
    storageKey: 'sb-nnaqadncxiciwwbwurcm-auth-token',
    sessionJson: JSON.stringify(session),
    orgKey: 'caritas_current_org_id',
    orgId: ORG_ID,
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByTestId('home-today').waitFor({ state: 'visible', timeout: 20000 });
  await freezeMotion();
  await settle(900);
  await shot('02-home');

  await page.getByRole('button', { name: /generate report/i }).click();
  await page.getByRole('dialog', { name: /export report/i }).waitFor({ state: 'visible', timeout: 10000 });
  await settle(500);
  await shot('03-export-report');
  await page.getByRole('button', { name: /^close$/i }).click();
  await settle(400);

  await page.getByRole('link', { name: /cash/i }).click();
  await page.getByTestId('add-income-btn').waitFor({ state: 'visible', timeout: 10000 });
  await settle(700);
  await shot('04-cash');

  await page.getByTestId('add-income-btn').click();
  await page.getByRole('heading', { name: /add income/i }).waitFor({ state: 'visible' });
  await settle(400);
  await shot('05-add-income');
  await page.getByRole('dialog').getByRole('button', { name: /cancel/i }).click();
  await settle(300);

  await page.goto(`${baseURL}/bank`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('bank-deposit-btn').waitFor({ state: 'visible', timeout: 10000 });
  await settle(700);
  await shot('06-bank');

  await page.goto(`${baseURL}/volunteers`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('volunteers-add-hours-btn').waitFor({ state: 'visible', timeout: 10000 });
  await settle(800);
  await shot('07-volunteers');

  await page.getByTestId('volunteers-add-hours-btn').click();
  await page.getByTestId('add-hours-volunteer-select').waitFor({ state: 'visible' });
  await settle(400);
  await shot('08-add-hours');
  await page.getByRole('dialog').getByRole('button', { name: /cancel/i }).click();
  await settle(300);

  await page.goto(`${baseURL}/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('settings-logout-btn').waitFor({ state: 'visible', timeout: 10000 });
  await settle(600);
  await shot('09-settings');
} finally {
  await browser.close();
}
