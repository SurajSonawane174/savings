import express from 'express';
import helmet from 'helmet';
import cookies from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const { ADMIN_USERNAME, ADMIN_HASH, JWT_SECRET, PORT = 4000 } = process.env;
if (!ADMIN_USERNAME || !ADMIN_HASH || !JWT_SECRET) throw new Error('Run "npm run setup" first.');
const secure = process.env.COOKIE_SECURE === 'true';

mkdirSync('data', { recursive: true });
const db = new Database('data/savings.db');
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS days(day INTEGER PRIMARY KEY CHECK(day BETWEEN 1 AND 365), saved_on TEXT NOT NULL DEFAULT (date('now','localtime')));
CREATE TABLE IF NOT EXISTS extras(id INTEGER PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount>0), note TEXT NOT NULL DEFAULT '', saved_on TEXT NOT NULL DEFAULT (date('now','localtime')));
`);

const app = express();
if (secure) app.set('trust proxy', 1); // behind one HTTPS proxy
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

const state = () => ({
  days: db.prepare('SELECT * FROM days').all(),
  extras: db.prepare('SELECT * FROM extras ORDER BY id DESC').all(),
});
app.get('/api/state', (req, res) => res.json(state()));

app.put('/api/days/:day', (req, res) => {
  const d = Number(req.params.day);
  if (!Number.isInteger(d) || d < 1 || d > 365) return res.status(400).json({ error: 'Day must be 1 to 365.' });
  db.prepare('INSERT OR IGNORE INTO days(day) VALUES(?)').run(d);
  res.json(state());
});
app.delete('/api/days/:day', (req, res) => {
  db.prepare('DELETE FROM days WHERE day=?').run(Number(req.params.day));
  res.json(state());
});
app.post('/api/extras', (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > 1e8) return res.status(400).json({ error: 'Enter a whole amount from 1 to 10,00,00,000.' });
  db.prepare('INSERT INTO extras(amount,note) VALUES(?,?)').run(amount, String(req.body.note ?? '').slice(0, 100));
  res.json(state());
});
app.delete('/api/extras/:id', (req, res) => {
  db.prepare('DELETE FROM extras WHERE id=?').run(Number(req.params.id));
  res.json(state());
});
app.get('/api/export.csv', (req, res) => {
  const { days, extras } = state();
  // neutralise spreadsheet formulas and quotes in notes
  const q = s => `"${String(s).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [...days.map(d => `${d.saved_on},day ${d.day},${d.day},""`), ...extras.map(e => `${e.saved_on},extra,${e.amount},${q(e.note)}`)];
  res.attachment('savings.csv').send(['date,type,amount,note', ...rows].join('\n'));
});

app.use(express.static('dist'));
app.get('*', (req, res) => res.sendFile(resolve('dist/index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ error: 'Something went wrong. Try again.' }); });
app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
