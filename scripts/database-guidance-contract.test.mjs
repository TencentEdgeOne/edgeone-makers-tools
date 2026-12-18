import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillsDir = path.join(root, 'skills/edgeone-makers-tools');
const reference = (name) => readFileSync(path.join(skillsDir, 'references', name), 'utf8');

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(file);
    return entry.name.endsWith('.md') ? [file] : [];
  });
}

const docs = markdownFiles(skillsDir).map((file) => ({ file: path.relative(root, file), text: readFileSync(file, 'utf8') }));

test('no skill denies the managed relational database or routes relational data to Blob', () => {
  const denied = /no managed (?:relational )?database|Blob IS your database|use Blob as (?:your )?(?:relational )?database/i;
  for (const { file, text } of docs) assert.doesNotMatch(text, denied, file);
});

test('every skill that offers an external database also names the platform PostgreSQL', () => {
  for (const { file, text } of docs) {
    if (/external (?:database|DB)/i.test(text)) assert.match(text, /PostgreSQL/, file);
  }
});

test('the Pre-Deploy SOP treats database variables as injected by the binding', () => {
  const sop = reference('makers-agents/SKILL.md').split('### Pre-Deploy SOP')[1];
  assert.match(sop, /`<PREFIX>_URL`, `<PREFIX>_PUBLISHABLE_KEY`, `<PREFIX>_SECRET_KEY`/);
  assert.match(sop, /injected by a PostgreSQL binding/);
  assert.match(sop, /Do not upload them with `env set`/);
  assert.match(sop, /redeploy the project/);
});

test('the control plane is documented for the CLI and the SDK', () => {
  const cli = reference('makers-database/references/cli.md');
  assert.match(cli, /@edgeone\/makers-sdk/);
  const methods = ['CreateDatabase', 'DescribeDatabases', 'DescribeDatabaseDetail', 'DescribeDatabaseQuota', 'DeleteDatabase', 'RotateDatabaseCredential', 'RevealDatabaseCredential', 'ExecuteDatabaseStatement', 'DescribeDatabaseObjects', 'BindDatabase', 'UnbindDatabase', 'ModifyDatabaseBinding', 'DescribeProjectDatabases', 'DescribeDatabaseBindings'];
  for (const method of methods) assert.match(cli, new RegExp(`\`${method}\``));
  assert.match(cli, /no Data API query client/);

  const node = reference('makers-cloud-functions/references/node-functions.md');
  assert.match(node, /@edgeone\/makers-pg/);
  assert.match(node, /makers-pg-example/);
});
