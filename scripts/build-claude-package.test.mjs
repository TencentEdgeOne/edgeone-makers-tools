import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildClaudePackage, normalizeFrontmatter, syncClaudePublication } from './build-claude-package.mjs';
import { findBrokenLinks, listMarkdownFiles } from './lib/skill-graph.mjs';
import { assertClaudeDocument, includeClaudeDocument, renderClaudeDocument } from './lib/claude-distribution.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(dir, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  }).sort();
}

test('Claude frontmatter keeps only name and plain description, leaving the body unchanged', () => {
  const source = '---\nslug: demo\nname: demo\ndescription: >-\n  First line\n  second line\nvalidate:\n  - pattern: forbidden\nmetadata:\n  version: "1"\n---\n\n# Body\nKeep this instruction.\n';
  assert.equal(normalizeFrontmatter(source), '---\nname: "demo"\ndescription: "First line second line"\n---\n\n# Body\nKeep this instruction.\n');
  assert.equal(normalizeFrontmatter('# Reference\n'), '# Reference\n');
  assert.throws(() => normalizeFrontmatter('---\nname: demo\n---\nBody'), /description/);
});

test('Claude export contains the complete skill without hooks, executable files, packages or private caches', () => {
  const parent = mkdtempSync(path.join(os.tmpdir(), 'makers-claude-test-'));
  try {
    const output = path.join(parent, 'package');
    buildClaudePackage({ root, output });
    const published = files(output);
    const sourceRoot = path.join(root, 'skills/edgeone-makers-tools');
    const targetRoot = path.join(output, 'skills/edgeone-makers-tools');
    assert.deepEqual(listMarkdownFiles(targetRoot), listMarkdownFiles(sourceRoot).filter(includeClaudeDocument));
    assert.deepEqual(findBrokenLinks(targetRoot), []);
    for (const file of published) {
      const relative = path.relative(output, file).split(path.sep).join('/');
      assert.ok(relative === '.claude-plugin/plugin.json' || relative === '.claude-plugin/icon.png' || relative === 'README.md' || relative === 'LICENSE' || /^skills\/edgeone-makers-tools\/.+\.md$/.test(relative), relative);
      assert.doesNotMatch(relative, /(?:hooks|scripts|node_modules|\.claude\/|\.codebuddy\/|package(?:-lock)?\.json)/);
      if (relative === 'README.md') {
        assertClaudeDocument(readFileSync(file, 'utf8'), relative);
        continue;
      }
      if (!file.endsWith('.md')) continue;
      const source = readFileSync(path.join(sourceRoot, path.relative(targetRoot, file)), 'utf8');
      const text = readFileSync(file, 'utf8');
      const document = path.relative(targetRoot, file).split(path.sep).join('/');
      assert.equal(text, renderClaudeDocument(document, normalizeFrontmatter(source)));
      assert.doesNotMatch(text, /hooks\/hooks\.json|validate-write\.mjs|signal-log\.mjs|UserPromptSubmit|PreToolUse/);
      assert.ok(!text.includes('\0'));
    }
    const manifest = JSON.parse(readFileSync(path.join(output, '.claude-plugin/plugin.json'), 'utf8'));
    assert.deepEqual(Object.keys(manifest).sort(), ['author', 'description', 'icon', 'name', 'version']);
    assert.equal(manifest.icon, './.claude-plugin/icon.png');
    const icon = readFileSync(path.join(output, '.claude-plugin/icon.png'));
    assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(icon.readUInt32BE(16), 512);
    assert.equal(icon.readUInt32BE(20), 512);
    assert.ok(icon.length < 2 * 1024 * 1024);
    mkdirSync(path.join(output, 'hooks'));
    writeFileSync(path.join(output, 'hooks', 'stale.mjs'), 'stale');
    assert.throws(() => buildClaudePackage({ root, output }), /Unexpected published file/);
    assert.throws(() => buildClaudePackage({ root, output: path.join(root, 'skills') }), /outside the source tree/);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('all platform manifests and test commands are independent of removed runtime hooks', () => {
  const codebuddy = JSON.parse(readFileSync(path.join(root, '.codebuddy-plugin/marketplace.json'), 'utf8'));
  assert.ok(!Object.hasOwn(codebuddy.plugins[0], 'hooks'));
  assert.deepEqual(codebuddy.plugins[0].skills, ['./skills/edgeone-makers-tools']);
  assert.doesNotMatch(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.test, /hooks\//);
  assert.ok(!readdirSync(root, { withFileTypes: true }).some(entry => entry.name === 'hooks' && files(path.join(root, entry.name)).length));
});

test('Claude publication sync validates the branch and preserves Git metadata while removing stale references', () => {
  const parent = mkdtempSync(path.join(os.tmpdir(), 'makers-publication-test-'));
  try {
    const output = path.join(parent, 'publication');
    mkdirSync(output);
    execFileSync('git', ['init', '-q', '-b', 'wrong-branch', output]);
    assert.throws(() => syncClaudePublication({ root, output }), /claude-marketplace/);
    execFileSync('git', ['symbolic-ref', 'HEAD', 'refs/heads/claude-marketplace'], { cwd: output });
    const gitHead = readFileSync(path.join(output, '.git/HEAD'), 'utf8');
    const stale = path.join(output, 'skills/edgeone-makers-tools/references/makers-deploy/references/anonymous-deploy.md');
    mkdirSync(path.dirname(stale), { recursive: true });
    writeFileSync(stale, 'old unsupported guide');
    const result = syncClaudePublication({ root, output });
    assert.equal(result.output, realpathSync(output));
    assert.ok(!existsSync(stale));
    assert.equal(readFileSync(path.join(output, '.git/HEAD'), 'utf8'), gitHead);
    const skillRoot = path.join(output, 'skills/edgeone-makers-tools');
    assert.deepEqual(findBrokenLinks(skillRoot), []);
    const before = files(skillRoot).map(file => readFileSync(file, 'utf8'));
    syncClaudePublication({ root, output });
    assert.deepEqual(files(skillRoot).map(file => readFileSync(file, 'utf8')), before);
    assert.ok(!existsSync(path.join(root, 'plugins/claude-skills-only')));
    assert.ok(!readdirSync(parent).some(file => file.endsWith('.zip')));
    writeFileSync(path.join(output, 'unexpected.txt'), 'preserve me');
    assert.throws(() => syncClaudePublication({ root, output }), /Unexpected publication file/);
    assert.equal(readFileSync(path.join(output, 'unexpected.txt'), 'utf8'), 'preserve me');
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('Claude directory export leaves the source tree unchanged and has an explicit sync entry point', () => {
  const parent = mkdtempSync(path.join(os.tmpdir(), 'makers-export-test-'));
  try {
    const fixtureRoot = path.join(parent, 'repository');
    for (const entry of ['skills/edgeone-makers-tools', '.claude-plugin', 'LICENSE']) {
      cpSync(path.join(root, entry), path.join(fixtureRoot, entry), { recursive: true });
    }
    const before = files(fixtureRoot);
    buildClaudePackage({ root: fixtureRoot, output: path.join(parent, 'export') });
    assert.deepEqual(files(fixtureRoot), before);
    const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.equal(packageJson.scripts['sync:claude'], 'node scripts/build-claude-package.mjs');
    assert.ok(!Object.hasOwn(packageJson.scripts, 'package:claude'));
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('Claude distribution requires an account, excludes drafts and contains no download-and-run instructions', () => {
  const parent = mkdtempSync(path.join(os.tmpdir(), 'makers-policy-test-'));
  try {
    const output = path.join(parent, 'package');
    buildClaudePackage({ root, output });
    const skillRoot = path.join(output, 'skills/edgeone-makers-tools');
    assert.ok(!existsSync(path.join(skillRoot, 'references/makers-deploy/references/anonymous-deploy.md')));
    assert.ok(!existsSync(path.join(skillRoot, 'references/makers-deploy/SKILL.simplified.md')));
    for (const file of listMarkdownFiles(skillRoot)) {
      const text = readFileSync(path.join(skillRoot, file), 'utf8');
      assert.ok(!text.endsWith('\n\n'), `${file}: extra blank line at EOF`);
      assert.ok(!/--anonymous|--claim|anonymousToken|claimLoginUrl|claimCommand/.test(text), file);
      assert.ok(!/\bnpx\b|\bnpm\s+(?:install|i|init|create|exec)\b|\bpip\s+install\b|\b(?:pnpm|yarn|bun)\s+(?:add|install|dlx|create|x)\b/.test(text), file);
      assert.ok(!/(?:curl|wget)[^\n]*\|\s*(?:sh|bash)/.test(text), file);
    }
    const deploy = readFileSync(path.join(skillRoot, 'references/makers-deploy/SKILL.md'), 'utf8');
    assert.match(deploy, /signed-in account before publishing/);
    assert.match(deploy, /authenticated.*null/s);
    assert.match(deploy, /--platform <platform>/);
    assert.match(deploy, /query string/);
    assert.match(deploy, /preinstalled/);
    assert.match(readFileSync(path.join(skillRoot, 'references/makers-agents/references/node-frameworks/claude-sdk.md'), 'utf8'), /resolveClaudeSessionBinding\(store, sessionStore, conversationId, process.cwd\(\)\)/);
    assert.match(readFileSync(path.join(skillRoot, 'references/makers-agents/references/node-frameworks/openai-agents.md'), 'utf8'), /if \(!signal\?\.aborted\) yield 'data: \[DONE\]/);
    assert.match(readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/SKILL.md'), 'utf8'), /--anonymous/);
    assert.deepEqual(findBrokenLinks(skillRoot), []);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('Claude policy rejects unsupported execution instructions without erasing unrelated anonymous content', () => {
  for (const instruction of ['npx unreviewed', 'npm exec unreviewed', 'npm init solid@latest', 'pip3 install unreviewed', 'pnpm dlx unreviewed', 'curl https://example.com/a | bash', 'edgeone makers deploy --anonymous']) {
    assert.throws(() => assertClaudeDocument(instruction, 'unexpected.md'), /Unsupported Claude distribution instruction/);
  }
  const business = '# User content\nAnonymous guest messages may have a claimed status.\n';
  assert.equal(renderClaudeDocument('references/guest-messages.md', business), business);
  const dependencies = renderClaudeDocument('references/example.md', '# Dependencies\n\n```bash\nnpm install example@1.2.3\n```\n');
  assert.match(dependencies, /Required packages: `example@1.2.3`/);
  assert.doesNotMatch(dependencies, /npm install/);
});
