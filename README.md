# 365 Savings Tracker
A tracker only. No money moves through this app.

Needs Node 20.6 or newer.

    npm install
    npm run setup     # choose your admin username and password
    npm run build
    npm start         # open http://localhost:4000

Development (macOS/Linux): `npm run dev`, then open the Vite address.

## Going live on Vercel
Set ADMIN_USERNAME, ADMIN_HASH, JWT_SECRET, COOKIE_SECURE=true, TURSO_DATABASE_URL and TURSO_AUTH_TOKEN as environment variables.
