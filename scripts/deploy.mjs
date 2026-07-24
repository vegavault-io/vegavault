// The deploy entry point. ALWAYS deploy through this.
//
// It writes git/netlify-manifest.txt — the exact list of files we intend to publish —
// immediately before the upload. The build then prunes anything else (see
// git/netlify-prune.mjs), which is what makes a deletion actually take effect:
// Netlify's build workspace persists between deploys and our upload lands on top of
// it, so without this a deleted file keeps being served forever.
//
// Usage:
//   node scripts/deploy.mjs                 # write the manifest, print the next step
//   node scripts/deploy.mjs --run '<cmd>'   # write the manifest, then run the deploy
//
// The <cmd> is the signed one-shot command from the Netlify MCP deploy-site tool.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLISH = join(ROOT, 'git');
const MANIFEST = join(PUBLISH, 'netlify-manifest.txt');

// Never publish: VCS, build plumbing, the manifest itself, the pruner.
const SKIP_DIRS = new Set(['.git', '.netlify', 'node_modules', '.cache']);
const SKIP_FILES = new Set(['netlify-manifest.txt', 'netlify-prune.mjs']);

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name));
    } else {
      const rel = relative(PUBLISH, join(dir, e.name)).split('\\').join('/');
      if (!SKIP_FILES.has(rel)) files.push(rel);
    }
  }
})(PUBLISH);

files.sort();
writeFileSync(MANIFEST, files.join('\n') + '\n', 'utf8');

const bytes = files.reduce((n, f) => n + statSync(join(PUBLISH, f)).size, 0);
console.log(`[deploy] manifest written: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB`);
console.log(`[deploy] the build will delete anything in Netlify's workspace that is not in this list.`);

const runIdx = process.argv.indexOf('--run');
if (runIdx !== -1 && process.argv[runIdx + 1]) {
  const cmd = process.argv[runIdx + 1];
  console.log(`[deploy] running: ${cmd.slice(0, 80)}…\n`);
  execSync(cmd, { cwd: PUBLISH, stdio: 'inherit' });
} else {
  console.log(`\nNext: get the signed command from the Netlify MCP deploy-site tool and run it from git/,`);
  console.log(`or re-run this with:  node scripts/deploy.mjs --run '<that command>'`);
}
