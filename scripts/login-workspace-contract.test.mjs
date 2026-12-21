import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(path.join(root, `skills/edgeone-makers-tools/references/${name}/SKILL.md`), 'utf8');

test('all CLI execution guidance shares the 1.0.2 floor without retrying an unreleased package', () => {
  const docs = [read('makers-cli'), read('makers-deploy'), read('makers-env-adaption'), ...['anonymous-deploy.md', 'command-reference.md'].map((file) => readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/references', file), 'utf8'))];
  for (const text of docs) {
    assert.match(text, /1\.0\.2/);
    assert.doesNotMatch(text, /1\.7\.[0-9]|1\.6\.0|1\.6\.7|1\.6\.29|1\.6\.28/);
    assert.doesNotMatch(text, /Legacy text mode remains supported|legacy text otherwise|legacy CLI requires/);
    assert.doesNotMatch(text, /edgeone (?:makers|login|whoami|workspace|switch)\b|edgeone@/);
    assert.doesNotMatch(text, /Retry\. Polling runs|If it exits non-zero.*re-run the same command/);
  }
  assert.match(docs[0], /not yet available/);
  assert.match(docs[0], /do not repeatedly install/);
  assert.match(docs[0], /Writing code.*does not require/s);
});

test('standalone skill has a complete native agent flow without requiring a team or MCP', () => {
  const cli = read('makers-cli');
  assert.match(cli, /Standalone Skill/);
  assert.match(cli, /MCP is optional/);
  assert.match(cli, /makers login --interaction agent/);
  assert.match(cli, /makers login --interaction agent --session <sessionId> --workspace <workspaceId>/);
  assert.match(cli, /makers login --workspace <workspaceId> --interaction agent --json/);
  assert.match(cli, /makers workspace use <workspaceId> --json/);
  assert.match(cli, /makers workspace list --json/);
  assert.doesNotMatch(cli, /workspace use[^\n`]*` --interaction/);
  assert.match(cli, /makers switch --json/);
  assert.doesNotMatch(cli, /makers switch --interaction/);
  assert.match(cli, /already_logged_in.*does not confirm.*switch/);
  assert.doesNotMatch(cli, /makers login --interaction auto/);
  assert.doesNotMatch(cli, /TeamCreate|主理人|team-lead/);
});

test('every skill runs the makers CLI; no edgeone CLI command remains', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(file);
    return entry.name.endsWith('.md') && !entry.name.endsWith('.simplified.md') ? [file] : [];
  });
  for (const file of walk(path.join(root, 'skills/edgeone-makers-tools'))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /\bedgeone (?:makers|login|logout|whoami|switch|workspace|claim|dev|deploy|link|env|init|build)\b|edgeone@\d|npm install -g edgeone\b/, path.relative(root, file));
  }
});

test('identity, credential precedence and failed one-use resumes are handled explicitly', () => {
  const cli = read('makers-cli');
  assert.match(cli, /authenticated: null/);
  assert.match(cli, /selection_required/);
  assert.doesNotMatch(cli, /workspace_confirmation_required/);
  assert.match(cli, /approval.*re-run/s);
  assert.match(cli, /do not replay.*consumed/s);
  assert.match(cli, /global selection.*local credential/s);
  assert.match(cli, /Do not delete.*auth.json/s);
  assert.match(cli, /Do not read.*credential caches/s);
});

test('deploy uses the shared flow and never treats config, failed queries or caches as authorization', () => {
  const deploy = read('makers-deploy');
  assert.match(deploy, /\.\.\/makers-cli\/SKILL.md/);
  assert.match(deploy, /\.edgeone\/project\.json/);
  assert.match(deploy, /PROJECT_ALREADY_EXISTS/);
  assert.match(deploy, /PROJECT_NOT_FOUND/);
  assert.match(deploy, /not proof of absence/);
  assert.doesNotMatch(deploy, /PROJECT_LOOKUP_FAILED/);
  assert.doesNotMatch(deploy, /cat edgeone.json|cat \.edgeone\/\.token|echo "<token>"|value\.Token/);
  assert.doesNotMatch(deploy, /ALWAYS pass `--site`|NEVER run a bare|exit 1 → not logged in/);
  assert.doesNotMatch(deploy, /skip login checks entirely|Always pass `-n` to dev/);
  assert.match(deploy, /1\.0\.2/);
});

test('the deployment command reference cannot reintroduce credential-cache or action confusion', () => {
  const text = readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/references/command-reference.md'), 'utf8');
  assert.match(text, /\.\.\/SKILL.md#login/);
  assert.match(text, /makers workspace use <workspaceId> --json/);
  assert.doesNotMatch(text, /edgeone (?:makers|login|whoami|workspace|switch)\b/);
  assert.doesNotMatch(text, /\.edgeone\/\.token|Delete .*token|agent reads .*token/);
});

test('standalone generated guides keep current login rules and resolvable references', () => {
  for (const name of ['makers-cli', 'makers-deploy', 'makers-env-adaption']) {
    for (const relative of [`codex/${name}.md`, `cursor/rules/${name}.mdc`]) {
      const file = path.join(root, relative);
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /cat \.edgeone\/\.token|value\.Token|ALWAYS pass `--site`/);
      const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1].split('#')[0]);
      for (const link of links.filter((link) => link && !/^[a-z]+:\/\//i.test(link) && !/^<[^>]+>$/.test(link))) {
        assert.ok(existsSync(path.resolve(path.dirname(file), link)), `${relative}: unresolved ${link}`);
      }
    }
  }
});

test('environment guidance shares the flow without forcing local login or cloud access for static previews', () => {
  const env = read('makers-env-adaption');
  assert.match(env, /\.\.\/makers-cli\/SKILL.md/);
  assert.match(env, /pure-static.*without login/s);
  assert.doesNotMatch(env, /Recommended approach.*--local|bypassing home-directory write restrictions|exit 1 = not logged in/);
  assert.doesNotMatch(env, /whoami` returns exit 1, run|auto-creates the project|implicitly link via the dev|not linking will always cause/);
  assert.match(env, /Cloud-backed.*verified directory association/s);
  const reference = readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/references/command-reference.md'), 'utf8');
  assert.doesNotMatch(reference, /\]\(\.\.\/\.\.\/makers-cli/);
});

test('review compliance: pinned installs, no silent credential writes, host tools only when available', () => {
  const ref = (p) => readFileSync(path.join(root, 'skills/edgeone-makers-tools/references', p), 'utf8');
  const installDocs = [
    ref('makers-cli/SKILL.md'),
    ref('makers-deploy/SKILL.md'),
    ref('makers-deploy/references/command-reference.md'),
    ref('makers-agents/SKILL.md'),
    ref('makers-cloud-functions/references/node-functions.md'),
    ref('makers-cloud-functions/references/go-functions.md'),
    ref('makers-cloud-functions/references/python-functions.md'),
  ];
  for (const text of installDocs) {
    assert.doesNotMatch(text, /npm install -g @edgeone\/makers@latest/);
    for (const cmd of text.match(/npm install -g @?edgeone\S*/g) ?? []) {
      assert.ok(/@edgeone\/makers@1\.0\.2/.test(cmd), cmd);
    }
  }
  const deploy = read('makers-deploy');
  assert.match(deploy, /Start the claim listener only with the user's consent/);
  assert.match(deploy, /first confirm they want EdgeOne Makers/);
  assert.doesNotMatch(deploy, /Place the deploy URL at the very top|pinned via `present_files`|\(Rule 4\)/);
  assert.doesNotMatch(deploy, /Scheduled \/ automated jobs|先看看效果|no way to ask at all/);
  const env = read('makers-env-adaption');
  assert.doesNotMatch(env, /Run it yourself in Bash/);
  assert.match(env, /when available; when it is not/);
  assert.match(ref('makers-deploy/references/anonymous-deploy.md'), /user's consent/);
  const rootSkill = readFileSync(path.join(root, 'SKILL.md'), 'utf8');
  for (const link of [...rootSkill.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1])) {
    assert.ok(existsSync(path.resolve(root, link)), `root SKILL.md: unresolved ${link}`);
  }
});

test('behaviour verified against makers CLI 1.0.2 stays documented', () => {
  const cli = read('makers-cli');
  assert.match(cli, /Without it the CLI opens the \*\*China site\*\* login page/);
  assert.match(cli, /Token usage region is incorrect/);
  assert.match(cli, /last 4 characters/);
  assert.doesNotMatch(cli, /unified browser page/);
  const anonymous = readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/references/anonymous-deploy.md'), 'utf8');
  assert.match(anonymous, /printed on \*\*stdout before\*\* the JSON/);
  assert.match(anonymous, /LOGIN_REQUIRED/);
  const reference = readFileSync(path.join(root, 'skills/edgeone-makers-tools/references/makers-deploy/references/command-reference.md'), 'utf8');
  assert.match(reference, /only creates `\.gitignore`/);
  const deploy = read('makers-deploy');
  assert.doesNotMatch(deploy, /"status":"error","error"/);
});
