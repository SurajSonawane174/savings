import { createInterface } from 'node:readline/promises';
import { writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const user = (await rl.question('Admin username: ')).trim();
const pass = await rl.question('Password (10+ characters, shown as you type): ');
rl.close();
if (!/^[\w.-]{3,30}$/.test(user) || pass.length < 10 || Buffer.byteLength(pass) > 72) {
  console.error('Username: 3-30 letters, numbers, . _ -   Password: 10-72 characters.');
  process.exit(1);
}
writeFileSync('.env', `ADMIN_USERNAME=${user}
ADMIN_HASH=${bcrypt.hashSync(pass, 12)}
JWT_SECRET=${randomBytes(48).toString('hex')}
PORT=4000
COOKIE_SECURE=false
`, { mode: 0o600 });
console.log('Saved to .env');
