// A static project. No runtime middleware, bindings or external data build.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { appendFile, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { prepare } from './prepare.mjs';

const source = fileURLToPath(new URL('./site/', import.meta.url));
const prefix = '/projects/hamilton/';
const headers = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self' https://archive.org https://*.archive.org; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const mime = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  bin: 'application/octet-stream',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  txt: 'text/plain',
};

async function verify() {
  const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)));
  const files = new Map();
  function walk(folder) {
    for (const entry of readdirSync(join(source, folder), { withFileTypes: true })) {
      const key = folder + entry.name;
      if (entry.isDirectory()) {
        walk(key + '/');
        continue;
      }
      const type = mime[key.split('.').at(-1)];
      if (!type || !entry.isFile() || !Object.hasOwn(manifest, key))
        throw Error('Unexpected project file ' + key);
      const path = join(source, key);
      const content = readFileSync(path);
      if (createHash('sha256').update(content).digest('hex') !== manifest[key])
        throw Error('Snapshot mismatch ' + key);
      if (
        /\.(m?js|css|html|json|txt)$/.test(key) &&
        /__review|\.ts\.net|localhost|127\.0\.0\.1|\/home\/|[?&]tkn=|["'`]\/api\//i.test(
          content.toString(),
        )
      ) {
        throw Error('Private reference in ' + key);
      }
      files.set(key, { type, path });
    }
  }
  walk('');
  if (files.size !== Object.keys(manifest).length) throw Error('Incomplete Hamilton snapshot');
  return prepare(files);
}

export default function hamilton() {
  return {
    name: 'hamilton',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({ vite: { define: { 'import.meta.env.HAMILTON_ENABLED': 'true' } } });
      },
      'astro:server:setup': async ({ server }) => {
        const files = await verify();
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0];
          if (!path.startsWith(prefix)) return next();
          const key = path.slice(prefix.length) + (path.endsWith('/') ? 'index.html' : '');
          const entry = files.get(key);
          if (!entry) return next();
          res.writeHead(200, { ...headers, 'Content-Type': entry.type });
          res.end(entry.body ?? readFileSync(entry.path));
        });
      },
      'astro:build:done': async ({ dir }) => {
        const files = await verify();
        const dest = new URL('.' + prefix, dir);
        if (existsSync(dest)) throw Error('Hamilton route already exists');
        const folders = new Set();
        for (const [key, { path, body }] of files) {
          const file = new URL(key, dest);
          const folder = new URL('.', file);
          if (!folders.has(folder.href)) {
            await mkdir(folder, { recursive: true });
            folders.add(folder.href);
          }
          if (body !== undefined) await writeFile(file, body);
          else await copyFile(path, file);
        }
        const rules = Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value);
        await appendFile(new URL('_headers', dir), '\n' + prefix + '*\n' + rules.join('\n') + '\n');
      },
    },
  };
}
