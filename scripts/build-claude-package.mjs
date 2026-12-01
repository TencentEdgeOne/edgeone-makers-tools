import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertClaudeDocument, claudePublicationReadme, includeClaudeDocument, renderClaudeDocument } from './lib/claude-distribution.mjs';
import { findBrokenLinks } from './lib/skill-graph.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function plainScalar(header, key) {
  const lines = header.split(/\r?\n/);
  const index = lines.findIndex(line => line.startsWith(`${key}:`));
  if (index < 0) throw new Error(`Missing frontmatter ${key}`);
  let value = lines[index].slice(key.length + 1).trim();
  if (/^[>|][-+]?$/.test(value)) {
    const content = [];
    for (let i = index + 1; i < lines.length && (!lines[i].trim() || /^\s/.test(lines[i])); i++) {
      content.push(lines[i].trim());
    }
    value = content.join(' ').replace(/\s+/g, ' ').trim();
  } else if (value.startsWith('"')) {
    value = JSON.parse(value);
  } else if (value.startsWith("'")) {
    if (!value.endsWith("'")) throw new Error(`Invalid frontmatter ${key}`);
    value = value.slice(1, -1).replace(/''/g, "'");
  }
  if (typeof value !== 'string' || !value || /^[!&*[{]/.test(value)) {
    throw new Error(`Invalid frontmatter ${key}`);
  }
  return value;
}

export function normalizeFrontmatter(text) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) return text;
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  if (!match) throw new Error('Unclosed frontmatter');
  const name = plainScalar(match[1], 'name');
  const description = plainScalar(match[1], 'description');
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid skill name: ${name}`);
  return `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(description)}\n---${match[2]}${text.slice(match[0].length)}`;
}

function walk(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error(`Symlink is not allowed: ${relative}`);
    if (entry.isDirectory()) return walk(path.join(dir, entry.name), relative);
    if (!entry.isFile()) throw new Error(`Unsupported file: ${relative}`);
    return [relative];
  });
}

export function buildClaudePackage({ root = repoRoot, output } = {}) {
  if (!output) throw new Error('A temporary output directory is required');
  root = path.resolve(root);
  output = path.resolve(output);
  const source = path.join(root, 'skills/edgeone-makers-tools');
  const relativeOutput = path.relative(root, output);
  if (!relativeOutput || (!relativeOutput.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeOutput))) {
    throw new Error('Staging output must be outside the source tree');
  }
  const sourceFiles = walk(source).filter(file => path.basename(file) !== '.DS_Store');
  if (sourceFiles.some(file => !file.endsWith('.md'))) throw new Error('Canonical skill tree must contain only Markdown');
  const markdown = sourceFiles.filter(includeClaudeDocument);
  const content = markdown.map(file => {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path.join(source, file)));
    if (text.includes('\0') || text.startsWith('#!') || /hooks\/hooks\.json|validate-write\.mjs|signal-log\.mjs|UserPromptSubmit|PreToolUse/.test(text)) {
      throw new Error(`Unsupported content or hook reference: ${file}`);
    }
    const normalized = renderClaudeDocument(file, normalizeFrontmatter(text));
    if (Buffer.byteLength(normalized) >= 256 * 1024) throw new Error(`Oversized Markdown: ${file}`);
    return [file, normalized];
  });
  assertClaudeDocument(claudePublicationReadme, 'README.md');
  const expected = new Set(['.claude-plugin/plugin.json', '.claude-plugin/icon.png', 'README.md', 'LICENSE', ...markdown.map(file => `skills/edgeone-makers-tools/${file}`)]);
  if (existsSync(output)) {
    for (const file of walk(output)) {
      if (!expected.has(file)) throw new Error(`Unexpected published file: ${file}`);
    }
  }
  const manifest = JSON.parse(readFileSync(path.join(root, '.claude-plugin/plugin.json'), 'utf8'));
  const publishedManifest = {
    name: manifest.name,
    description: `${manifest.description} Requires authenticated publishing and preinstalled tools.`,
    version: manifest.version,
    author: manifest.author,
    icon: './.claude-plugin/icon.png',
  };
  const icon = path.join(root, '.claude-plugin/icon.png');
  const png = readFileSync(icon);
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || png.length >= 2 * 1024 * 1024) throw new Error('Invalid PNG icon');
  const width = png.readUInt32BE(16);
  if (width !== png.readUInt32BE(20) || width < 512 || width > 2048) throw new Error('Icon must be square, 512–2048 pixels');
  mkdirSync(path.join(output, '.claude-plugin'), { recursive: true });
  writeFileSync(path.join(output, '.claude-plugin/plugin.json'), `${JSON.stringify(publishedManifest, null, 2)}\n`);
  copyFileSync(icon, path.join(output, '.claude-plugin/icon.png'));
  copyFileSync(path.join(root, 'LICENSE'), path.join(output, 'LICENSE'));
  writeFileSync(path.join(output, 'README.md'), claudePublicationReadme);
  for (const [file, text] of content) {
    const destination = path.join(output, 'skills/edgeone-makers-tools', file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, text);
  }
  const broken = findBrokenLinks(output);
  if (broken.length) throw new Error(`Broken Claude publication links: ${JSON.stringify(broken)}`);
  return { output, markdownCount: markdown.length };
}

export function syncClaudePublication({ root = repoRoot, output = path.resolve(root, '../edgeone-makers-tools-claude-marketplace') } = {}) {
  root = realpathSync(root);
  output = realpathSync(output);
  const relativeOutput = path.relative(root, output);
  if (!relativeOutput || (!relativeOutput.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeOutput))) {
    throw new Error('Publication must be outside the source tree');
  }
  const git = args => execFileSync('git', args, { cwd: output, encoding: 'utf8' }).trim();
  if (realpathSync(git(['rev-parse', '--show-toplevel'])) !== output || git(['branch', '--show-current']) !== 'claude-marketplace') {
    throw new Error('Publication must be the root of a claude-marketplace worktree');
  }
  const allowed = new Set(['.git', '.claude-plugin', 'skills', 'README.md', 'LICENSE']);
  for (const entry of readdirSync(output, { withFileTypes: true })) {
    if (!allowed.has(entry.name) || entry.isSymbolicLink()) throw new Error(`Unexpected publication file: ${entry.name}`);
  }
  const existing = [];
  for (const directory of ['.claude-plugin', 'skills']) {
    if (!existsSync(path.join(output, directory))) continue;
    for (const file of walk(path.join(output, directory))) {
      const relative = `${directory}/${file}`;
      if (relative !== '.claude-plugin/plugin.json' && relative !== '.claude-plugin/icon.png' && !/^skills\/edgeone-makers-tools\/.+\.md$/.test(relative)) {
        throw new Error(`Unexpected publication file: ${relative}`);
      }
      existing.push(relative);
    }
  }
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'makers-claude-publication-'));
  try {
    const staging = path.join(temporary, 'publication');
    const result = buildClaudePackage({ root, output: staging });
    const expected = new Set(walk(staging));
    for (const file of expected) {
      const destination = path.join(output, file);
      mkdirSync(path.dirname(destination), { recursive: true });
      copyFileSync(path.join(staging, file), destination);
    }
    for (const file of existing) {
      if (!expected.has(file)) rmSync(path.join(output, file));
    }
    return { output, markdownCount: result.markdownCount };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length > 3) throw new Error('Usage: node scripts/build-claude-package.mjs [publication-worktree]');
  const result = syncClaudePublication({ output: process.argv[2] });
  console.log(`Claude publication: ${result.markdownCount} Markdown files → ${result.output}`);
}
