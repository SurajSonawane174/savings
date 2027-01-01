import { useEffect, useState } from 'react';

const inr = n => '₹' + n.toLocaleString('en-IN');
const GOAL = 66795; // 1 + 2 + ... + 365

async function api(url, method = 'GET', body) {
  const r = await fetch('/api/' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Server unreachable.'), { status: r.status });
  return data;
}

function Login({ onDone }) {
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault();
    try { await api('login', 'POST', Object.fromEntries(new FormData(e.target))); onDone(); }
    catch (x) { setError(x.message); }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-ink p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-paper p-8">
        <h1 className="text-4xl font-extrabold">365 savings</h1>
        <label className="block">Username<input name="username" autoComplete="username" required className="field" /></label>
        <label className="block">Password<input name="password" type="password" autoComplete="current-password" required className="field" /></label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button className="btn w-full">Log in</button>
      </form>
    </main>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [auth, setAuth] = useState(true);
  const [pick, setPick] = useState(null);
  const [error, setError] = useState('');

  const run = async (...args) => {
    try { setData(await api(...args)); setError(''); return true; }
    catch (x) { if (x.status === 401) setAuth(false); else setError(x.message); return false; }
  };
  useEffect(() => { if (auth) run('state'); }, [auth]);

  if (!auth) return <Login onDone={() => setAuth(true)} />;
  if (!data) return <p className="p-8">{error || 'Loading your savings…'}</p>;

  const done = new Map(data.days.map(d => [d.day, d.saved_on]));
  const fromDays = data.days.reduce((s, d) => s + d.day, 0);
  const extra = data.extras.reduce((s, e) => s + e.amount, 0);
  const open = Array.from({ length: 365 }, (_, i) => i + 1).filter(d => !done.has(d));
  const pct = (fromDays / GOAL) * 100;
  const surprise = () => setPick(open[Math.floor(Math.random() * open.length)]);

  const addExtra = async e => {
    e.preventDefault();
    const form = e.target;
    if (await run('extras', 'POST', Object.fromEntries(new FormData(form)))) form.reset();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 pb-32 sm:p-8 sm:pb-32">
      <header className="rounded-2xl bg-ink p-6 text-white">
        <div className="flex justify-between gap-2">
          <h1>Total saved</h1>
          <nav className="flex gap-4 text-sm underline">
            <a href="/api/export.csv">Download CSV</a>
            <button onClick={async () => { await api('logout', 'POST').catch(() => {}); setData(null); setAuth(false); }}>Log out</button>
          </nav>
        </div>
        <p className="text-5xl font-extrabold text-gold sm:text-7xl">{inr(fromDays + extra)}</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin="0" aria-valuemax="100">
          <div className="h-full bg-gold" style={{ width: pct + '%' }} />
        </div>
        <p className="mt-2">{done.size} of 365 days, {inr(fromDays)} of {inr(GOAL)} ({pct.toFixed(1)}%). Still to go: {inr(GOAL - fromDays)}. Extra savings: {inr(extra)}.</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-800">{error}</p>}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold">Choose today’s amount</h2>
          <button className="btn" onClick={surprise} disabled={!open.length}>Pick one for me</button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
          {Array.from({ length: 365 }, (_, i) => i + 1).map(d => (
            <button key={d} onClick={() => setPick(d)} aria-label={`${inr(d)}${done.has(d) ? ', saved' : ''}`}
              className={`aspect-square text-sm ${done.has(d) ? 'rounded-full bg-gold font-extrabold' : 'rounded-md bg-white hover:bg-ink/10'} ${pick === d ? 'ring-4 ring-ink' : ''}`}>
              {d}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5">
        <h2 className="mb-3 text-2xl font-semibold">Extra savings</h2>
        <form onSubmit={addExtra} className="flex flex-col gap-2 sm:flex-row">
          <input name="amount" type="number" min="1" step="1" required placeholder="Amount (₹)" aria-label="Amount in rupees" className="field" />
          <input name="note" maxLength="100" placeholder="Note, e.g. bonus" aria-label="Note" className="field" />
          <button className="btn whitespace-nowrap">Add savings</button>
        </form>
        {!data.extras.length && <p className="mt-3">No extra savings yet. Add any amount above.</p>}
        <ul className="mt-3 max-h-72 divide-y overflow-auto">
          {data.extras.map(e => (
            <li key={e.id} className="flex justify-between gap-3 py-2">
              <span><b className="text-leaf">{inr(e.amount)}</b> {e.note} <small>{e.saved_on}</small></span>
              <button className="text-sm underline" onClick={() => confirm('Delete this entry?') && run('extras/' + e.id, 'DELETE')}>Delete</button>
            </li>
          ))}
        </ul>
      </section>

      {pick && (
        <div className="fixed inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-3 bg-ink p-4 text-white" aria-live="polite">
          <p className="text-lg">{done.has(pick) ? `${inr(pick)} saved on ${done.get(pick)}` : `Set aside ${inr(pick)}, then mark it`}</p>
          <button className="rounded-lg bg-gold px-4 py-2 font-semibold text-ink"
            onClick={async () => (await run('days/' + pick, done.has(pick) ? 'DELETE' : 'PUT')) && setPick(null)}>
            {done.has(pick) ? 'Undo' : 'Mark as saved'}
          </button>
          <button className="underline" onClick={() => setPick(null)}>Close</button>
        </div>
      )}
    </div>
  );
}
