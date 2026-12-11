import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const congregationId = 'f1000000-0000-0000-0000-000000000001';
const schemaPath = new URL('../supabase/schema.sql', import.meta.url);
const run = (command, args, { capture = false, ...options } = {}) => {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.error || result.status !== 0) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    throw result.error ?? new Error(`${command} exited with status ${result.status}`);
  }
  if (!capture && result.stdout) process.stdout.write(result.stdout);
  if (!capture && result.stderr) process.stderr.write(result.stderr);
  return capture ? result.stdout ?? '' : '';
};

let stackStarted = false;
try {
  run('npx', ['--yes', 'supabase', 'start', '-x', 'studio,imgproxy'], { stdio: 'ignore' });
  stackStarted = true;
  run('npx', ['--yes', 'supabase', 'db', 'reset']);

  const dumpDir = mkdtempSync(join(tmpdir(), 'supabase-schema-'));
  try {
    const dumpPath = join(dumpDir, 'schema.sql');
    run('npx', ['--yes', 'supabase', 'db', 'dump', '--schema', 'public', '-f', dumpPath], { stdio: 'ignore' });
    if (readFileSync(dumpPath, 'utf8') !== readFileSync(schemaPath, 'utf8')) {
      throw new Error('schema.sql desatualizado: rode npm run schema:dump');
    }
  } finally {
    rmSync(dumpDir, { recursive: true, force: true });
  }

  run('npx', ['--yes', 'supabase', 'test', 'db']);
  run('npx', ['--yes', 'supabase', 'db', 'query',
    `insert into public.congregations (id, name, city) values ('${congregationId}', 'Comum de Verificação', 'Campinas') on conflict (id) do nothing`], { stdio: 'ignore' });

  const status = run('npx', ['--yes', 'supabase', 'status', '--output', 'env'], { capture: true });
  const readEnv = (name) => {
    const line = status.split(/\r?\n/).find((entry) => entry.startsWith(`${name}=`));
    if (!line) throw new Error(`Local Supabase status did not include ${name}`);
    return line.slice(name.length + 1).replace(/^['"]|['"]$/g, '');
  };
  const environment = {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: readEnv('API_URL'),
    EXPO_PUBLIC_SUPABASE_ANON_KEY: readEnv('ANON_KEY'),
    CI: process.env.CI ?? '1',
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--max-old-space-size=8192'].filter(Boolean).join(' '),
  };
  run('npx', ['playwright', 'test'], { env: environment });
} finally {
  if (stackStarted) run('npx', ['--yes', 'supabase', 'stop'], { stdio: 'ignore' });
}
