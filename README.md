# 365 Savings Tracker
A tracker only. No money moves through this app.

Needs Node 20.6 or newer.

    npm install
    npm run setup     # choose your admin username and password
    npm run build
    npm start         # open http://localhost:4000

Development (macOS/Linux): `npm run dev`, then open the Vite address.

## Going live
- Serve it over HTTPS through one reverse proxy and set `COOKIE_SECURE=true` in `.env`.
- Use a host with a persistent disk, or your data is lost on redeploy.
- Back up with the app stopped by copying the whole `data/` folder.
- To change the password, run `npm run setup` again and restart (this also resets PORT and COOKIE_SECURE).
