import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const webpush = require('web-push');

const envPath = new URL('../.env', import.meta.url);
const existing = await readFile(envPath, 'utf8');
if (/^VAPID_PRIVATE_KEY=.+$/m.test(existing)) {
  throw new Error('VAPID keys already exist. Keep using the existing keys; do not regenerate them.');
}
const keys = webpush.generateVAPIDKeys();
const values = {
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  VITE_VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_SUBJECT: '',
};
let updated = existing;
for (const [name, value] of Object.entries(values)) {
  const pattern = new RegExp(`^${name}=.*$`, 'm');
  updated = pattern.test(updated) ? updated.replace(pattern, `${name}=${value}`) : `${updated.trimEnd()}\n${name}=${value}\n`;
}
await writeFile(envPath, updated, 'utf8');
console.log('Generated VAPID keys in ignored .env. Public key is available as VITE_VAPID_PUBLIC_KEY. Set VAPID_SUBJECT to a real mailto: or HTTPS contact before sending pushes.');
