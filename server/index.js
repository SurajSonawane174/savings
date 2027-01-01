import express from 'express';
import helmet from 'helmet';
import cookies from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const { ADMIN_USERNAME, ADMIN_HASH, JWT_SECRET, PORT = 4000 } = process.env;
if (!ADMIN_USERNAME || !ADMIN_HASH || !JWT_SECRET) throw new Error('Run "npm run setup" first.');
const secure = process.env.COOKIE_SECURE === 'true';

const url = process.env.TURSO_DATABASE_URL;
if (process.env.VERCEL && !url) throw new Error('Set TURSO_DATABASE_URL in Vercel.');
if (!url) mkdirSync('data', { recursive: true });
const db = createClient({ url: url || 'file:data/savings.db', authToken: process.env.TURSO_AUTH_TOKEN });
const today = "date('now','+330 minutes')"; // India time
const q = async (sql, args = []) => (await db.execute({ sql, args })).rows;
await db.batch([
  `CREATE TABLE IF NOT EXISTS days(day INTEGER PRIMARY KEY CHECK(day BETWEEN 1 AND 365), saved_on TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS extras(id INTEGER PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount>0), note TEXT NOT NULL DEFAULT '', saved_on TEXT NOT NULL)`,
], 'write');

const app = express();
if (secure || process.env.VERCEL) app.set('trust proxy', 1); // behind one HTTPS proxy
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } } }));
app.use(express.json({ limit: '10kb' }), cookies());

const opts = { httpOnly: true, sameSite: 'strict', secure };
app.post('/api/login', rateLimit({ windowMs: 15 * 60e3, limit: 10, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Try again in 15 minutes.' } }), async (req, res) => {
  const { username, password } = req.body ?? {};
  const ok = await bcrypt.compare(String(password ?? ''), ADMIN_HASH);
  if (!ok || username !== ADMIN_USERNAME) return res.status(401).json({ error: 'Wrong username or password.' });
  res.cookie('session', jwt.sign({ u: username }, JWT_SECRET, { expiresIn: '7d' }), { ...opts, maxAge: 7 * 864e5 }).json({ ok: true });
});
app.post('/api/logout', (req, res) => res.clearCookie('session', opts).json({ ok: true }));

app.use('/api', (req, res, next) => {
  try { jwt.verify(req.cookies.session, JWT_SECRET, { algorithms: ['HS256'] }); next(); }
  catch { res.status(401).json({ error: 'Please log in.' }); }
});

const state = async () => ({
  days: await q('SELECT * FROM days'),
  extras: await q('SELECT * FROM extras ORDER BY id DESC'),
});
app.get('/api/state', async (req, res) => res.json(await state()));

app.put('/api/days/:day', async (req, res) => {
  const d = Number(req.params.day);
  if (!Number.isInteger(d) || d < 1 || d > 365) return res.status(400).json({ error: 'Day must be 1 to 365.' });
  await q(`INSERT OR IGNORE INTO days(day,saved_on) VALUES(?,${today})`, [d]);
  res.json(await state());
});
app.delete('/api/days/:day', async (req, res) => {
  await q('DELETE FROM days WHERE day=?', [Number(req.params.day)]);
  res.json(await state());
});
app.post('/api/extras', async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > 1e8) return res.status(400).json({ error: 'Enter a whole amount from 1 to 10,00,00,000.' });
  await q(`INSERT INTO extras(amount,note,saved_on) VALUES(?,?,${today})`, [amount, String(req.body.note ?? '').slice(0, 100)]);
  res.json(await state());
});
app.delete('/api/extras/:id', async (req, res) => {
  await q('DELETE FROM extras WHERE id=?', [Number(req.params.id)]);
  res.json(await state());
});
app.get('/api/export.csv', async (req, res) => {
  const { days, extras } = await state();
  // neutralise spreadsheet formulas and quotes in notes
  const cell = s => `"${String(s).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [...days.map(d => `${d.saved_on},day ${d.day},${d.day},""`), ...extras.map(e => `${e.saved_on},extra,${e.amount},${cell(e.note)}`)];
  res.attachment('savings.csv').send(['date,type,amount,note', ...rows].join('\n'));
});

app.use(express.static('dist'));
app.use((req, res) => res.sendFile(resolve('dist/index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ error: 'Something went wrong. Try again.' }); });
if (!process.env.VERCEL) app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
export default app;
