import dotenv from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = dirname(fileURLToPath(import.meta.url));
const rootEnvPath = resolve(serverDir, '../../.env');
const envResult = dotenv.config({ path: rootEnvPath });

if (envResult.error) {
  throw new Error(`Could not load root .env file at ${rootEnvPath}: ${envResult.error.message}`);
}
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
  throw new Error('Root .env loaded, but SUPABASE_URL or SUPABASE_ANON_KEY is empty.');
}

const { app } = await import('./app.js');
const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
