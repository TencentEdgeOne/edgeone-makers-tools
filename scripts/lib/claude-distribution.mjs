const installDocs = 'https://www.npmjs.com/package/edgeone#readme';
const setupPolicy = `This Claude distribution uses preinstalled tools and dependencies only. Do not download, install, upgrade or run package-manager scaffolding through this plugin. If a prerequisite is missing, stop that operation and direct the user to the tool's official setup documentation; for EdgeOne CLI see [the published CLI documentation](${installDocs}). Reading guidance and writing source files remain available.`;
const publishingPolicy = 'Require a verified signed-in account before publishing or uploading to EdgeOne, through CLI or MCP. An access, edit or delete token is not a publisher account. If authentication is unavailable, stop cloud publishing; local development may continue. Preserve the confirmed project and workspace, and obtain consent before persisting credentials or changing targets.';

export const claudePublicationReadme = `# EdgeOne Makers for Claude

This Claude-only publication contains Markdown guidance, a plugin manifest, a PNG icon, and the MIT license. It provides framework, Agent, function, storage and deployment guidance without bundled executables or hooks.

## Installation and use

Once listed, install \`edgeone-makers-tools\` from the Claude plugin directory. The submitted GitHub source is [the claude-marketplace branch](https://github.com/TencentEdgeOne/edgeone-makers-tools/tree/claude-marketplace), not the general source branch.

Start with [the skill entry point](skills/edgeone-makers-tools/SKILL.md). Ask for a specific task, such as configuring a framework adapter, implementing a Cloud Function, or deploying to a confirmed project.

## Setup and authorization

${setupPolicy}

Require CLI ≥ \`1.7.7\` and verify capabilities using [the CLI guide](skills/edgeone-makers-tools/references/makers-cli/SKILL.md).

${publishingPolicy}

MCP is optional. This distribution does not support publishing first and signing in later; no account-independent deployment or claim instructions are included.

## Source and license

The [main branch](https://github.com/TencentEdgeOne/edgeone-makers-tools/tree/main) maintains the multi-platform source. This publication is generated using its Claude export rules. See [MIT License](LICENSE).
`;

const deployBody = `# Deploy to EdgeOne Makers

${publishingPolicy}

Only publish when the user explicitly requests deployment. If no platform was named, confirm EdgeOne Makers first. Do not treat a demo, local preview or missing account as deployment permission. This distribution does not support publishing first and signing in later.

## Environment Setup

Set \`PAGES_SOURCE=skills\` before CLI operations. Every deploy requires \`--platform <platform>\`; replace the placeholder using [platform attribution](../makers-cli/SKILL.md#deployment-platform-attribution). Use \`skill-claude\` only for confirmed Claude Code, otherwise use the documented host label or \`skill-unknown\`. MCP attribution follows its own documented schema; never invent a parameter.

## Step 1: Gather Project State

${setupPolicy}

Require CLI ≥ \`1.7.7\` and verify the invoked binary's capabilities with [makers-cli](../makers-cli/SKILL.md#install), including \`--platform\` in deploy help. Run checks separately in the actual project directory:

\`\`\`bash
PAGES_SOURCE=skills edgeone -v
PAGES_SOURCE=skills edgeone whoami --json
\`\`\`

Read \`.edgeone/project.json\` as project metadata, not credential files. \`edgeone.json\` is application configuration, not a project association. A link file or successful login alone does not verify project ownership.

## Step 2: Choose a Deploy Method

| State | Action |
|---|---|
| Verified account and owning project/workspace | Deploy to the existing association |
| Verified account, unbound directory | Confirm workspace/name and whether to link existing or create new |
| Explicit \`authenticated: false\` | Complete account login before publishing |
| \`authenticated: null\`, failed ownership lookup or pending selection | Stop business operations; verify or obtain the missing choice without changing targets |

### Login

Follow [makers-cli](../makers-cli/SKILL.md#login-workspace-switching-and-project-targets) for account authentication, workspace selection and safe project linking. Prompt the user before browser authentication. \`waiting\`, \`selection_required\` and exit 0 alone are not final success; retain the original pending operation and verify effective identity before deploying.

Browserless CI needs securely provisioned credentials for a verified account and workspace. Token presence alone is not enough. Do not extract private caches, create another token file or expose credentials. Local credential persistence, new project creation and env-file overwrite require the corresponding user consent.

Global workspace selection does not migrate a linked directory. Confirm an explicitly requested target change and verify the new association before deployment; never delete the association or copy the project elsewhere to bypass it.

### Deploy

Existing verified association:

\`\`\`bash
PAGES_SOURCE=skills edgeone makers deploy --platform <platform> --json
\`\`\`

New project, only after workspace/name and creation consent:

\`\`\`bash
PAGES_SOURCE=skills edgeone makers deploy --platform <platform> -n <project-name> --json
\`\`\`

If the user requests the preview environment, add \`-e preview\`; do not change the default environment otherwise. Existing projects omit replacement names. The CLI builds and uploads the output, including Agent projects; check [framework adapters](../makers-frameworks/SKILL.md) before deploying.

MCP is optional. An equivalent deployment tool must satisfy the same account, workspace and project checks; do not assume a connector's selected workspace is user-authorized.

## Output

Wait for the original operation's final result. Parse the last stdout JSON result and retain the real exit status; progress or a returned URL alone is not deployment success.

Return the actual \`url\` with its entire query string, including \`eo_token\` and \`eo_time\` when present. Never truncate access parameters or replace them with placeholders. Report the outcome in the user's language; use preview tools only when available and appropriate. Do not expose credential contents or raw headers.

## Troubleshooting

Report the concrete error. An unknown identity is not proof of missing login, a failed query is not proof of project absence, and paused output is not proof of a hang.

If an authentication or deployment operation is interrupted, verify its original status before retrying: remote completion may precede local persistence failure. Do not replay consumed authentication results, create replacement projects, switch targets, delete data or bypass host permissions to recover. Respect cancellation.

See [CLI retry boundaries](../makers-cli/SKILL.md#retry-and-approval-boundaries), [command reference](references/command-reference.md), and [environment guidance](../makers-env-adaption/SKILL.md). All publishing paths remain account-authenticated.
`;

export function includeClaudeDocument(file) {
  return file !== 'references/makers-deploy/references/anonymous-deploy.md'
    && !/(?:^|\/)SKILL\.simplified\.md$/.test(file)
    && !/(?:^|\/)[^/]+\.(?:draft|simplified)\.md$/.test(file);
}

function replaceSection(text, heading, replacement) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const level = heading.match(/^#+/)[0].length;
  const pattern = new RegExp(`^${escaped}\\r?\\n[\\s\\S]*?(?=^#{1,${level}} |$(?![\\s\\S]))`, 'm');
  if (!pattern.test(text)) throw new Error(`Missing Claude transformation section: ${heading}`);
  return text.replace(pattern, () => `${heading}\n\n${replacement}\n\n`);
}

function prerequisiteBlocks(text) {
  return text.replace(/```(?:bash|sh|shell|plaintext)\r?\n([\s\S]*?)```/g, (block, body) => {
    let changed = false;
    const lines = body.split(/\r?\n/).filter(line => {
      if (/^\s*(?:npm\s+(?:install|i)|pip3?\s+install)\b/.test(line)) changed = true;
      return !/^\s*(?:npm\s+(?:install|i)|pip3?\s+install)\b/.test(line);
    });
    if (!changed) return block;
    const packages = [...body.matchAll(/^\s*npm\s+(?:install|i)\s+(.+)$/gm)]
      .flatMap(match => match[1].split('#')[0].trim().split(/\s+/).filter(arg => !arg.startsWith('-')));
    const requirements = packages.length ? `Required packages: ${packages.map(pkg => `\`${pkg}\``).join(', ')}.` : 'Required dependencies are declared in `requirements.txt`.';
    const remaining = lines.join('\n').trim();
    return `${requirements} Prepare them outside this plugin using official package documentation.${remaining ? `\n\n\`\`\`bash\n${remaining}\n\`\`\`` : ''}`;
  });
}

export function assertClaudeDocument(text, file) {
  const forbidden = [
    /--anonymous\b|--claim\b|anonymousToken|claimLoginUrl|claimCommand|anonymous-deploy\.md/,
    /\bnpx\b|\bnpm\s+(?:install|i|init|create|exec)\b|\bpip3?\s+install\b/,
    /\b(?:pnpm|yarn|bun)\s+(?:add|install|dlx|create|exec|x)\b/,
    /\b(?:curl|wget)[^\n]*\|\s*(?:sh|bash|zsh|python|node)\b/,
  ];
  for (const pattern of forbidden) {
    if (pattern.test(text)) throw new Error(`Unsupported Claude distribution instruction: ${file} (${pattern})`);
  }
}

export function renderClaudeDocument(file, normalized) {
  let text = normalized;
  if (file === 'references/makers-deploy/SKILL.md') {
    const header = text.match(/^---\n[\s\S]*?\n---\n/);
    if (!header) throw new Error('Deployment frontmatter is required');
    const frontmatter = header[0].replace(/^description: .+$/m, `description: ${JSON.stringify('Use when deploying or redeploying projects to EdgeOne Makers with a verified account.')}`);
    text = `${frontmatter}\n${deployBody}`;
  } else if (file === 'references/makers-cli/SKILL.md') {
    text = replaceSection(text, '## Install', `${setupPolicy}\n\nRequire CLI ≥ \`1.7.7\`. Verify \`edgeone -v\`, \`login --help\`, \`whoami --help\`, \`makers link --help\` and \`makers deploy --help\` expose the JSON, agent-interaction, safe-link and platform-attribution capabilities used below. Missing capabilities require the user to prepare a supported release outside this plugin; do not fall back to guessed flags.`);
    text = text.split('\n').filter(line => !/--anonymous|--claim|makers claim|^> This Skill requires CLI .*anonymous/.test(line)).join('\n');
    text = text.replace(/^Pass `--platform` on .*$/m, 'Pass `--platform` on every deployment. It applies only to deploy, not login, whoami, dev, build, link or env; it does not select credentials or workspace. Source precedence is `--platform` > `PAGES_SOURCE` > `cli`.');
    text = text.replace(/^\*\*Capability gate:\*\*.*$/m, '**Capability gate:** check deploy help for `--platform`. If absent, stop and direct the user to the published CLI setup documentation; do not upgrade tools through this plugin or silently drop the flag.');
    text = text.replace('Install and check capabilities, then', 'Check preinstalled tools and capabilities, then');
    text = text.replace('# EdgeOne Makers CLI Reference\n', `# EdgeOne Makers CLI Reference\n\n${publishingPolicy}\n`);
  } else if (file === 'references/makers-deploy/references/command-reference.md') {
    text = replaceSection(text, '## Anonymous Deploy', '').replace(/^## Anonymous Deploy\n\n/gm, '');
    text = text.split('\n').filter(line => !/Anonymous Deploy|--anonymous|--claim|--sid|makers claim/.test(line)).join('\n');
    text = text.replace(/^\| Install CLI \|.*$/m, `| CLI prerequisite | Preinstalled CLI ≥ 1.7.7; [official setup documentation](${installDocs}), prepared outside this plugin |`);
    text = text.replace(/^\| `--site.*$/m, '| `--site china\\|global` | login | Explicitly chosen account API site |');
    text = text.replace('# Command Reference\n', `# Command Reference\n\n${publishingPolicy}\n`);
  } else if (file === 'references/makers-env-adaption/SKILL.md') {
    text = replaceSection(text, '### 14. Never hand the user a command to run', `${setupPolicy}\n\nUse supported host interactions for login choices and local previews. Cloud publishing requires account verification and explicit deployment intent.`);
    text = replaceSection(text, '### 14.1 Never let the key result get folded into a process message', 'Report deployment results after the original operation finishes, using the user’s language and available host UI.');
    text = text.replace('(all commands, including anonymous deploy / claim)', '(all supported commands)');
    text = text.replace(/^\| `npm install`.*$/m, '');
    text = text.replace(/^Use `create-next-app@latest`.*$/m, 'Prepare the supported Next.js version using its official setup instructions outside this plugin.');
    text = text.replace(/or deploy and share the live URL/g, 'or explain the preview limitation; deployment is a separate, account-authenticated, user-authorized operation');
  } else if (file === 'references/makers-cloud-functions/references/troubleshooting.md') {
    text = text.replace('**Deploy live directly** and verify with the real URL (closest to the production environment).', '**Verify an existing authenticated deployment** with its real URL. Do not publish merely to diagnose a local preview; a new deployment requires explicit user intent and a verified account.');
  }

  if (file === 'SKILL.md') text = text.replace('# EdgeOne Makers Skills\n', `# EdgeOne Makers Skills\n\n## Claude distribution scope\n\n${publishingPolicy}\n\n${setupPolicy}\n`);
  if (file === 'references/makers-agents/SKILL.md') text = replaceSection(text, '### Install the EdgeOne CLI', setupPolicy);
  if (file === 'references/makers-frameworks/SKILL.md') text = text.replace('write files, install, start the preview', 'write files, verify preinstalled dependencies, start the preview');
  if (file === 'references/makers-cloud-functions/references/node-functions.md') text = text.replace('Install dependencies in project root `package.json`', 'Declare dependencies in project root `package.json` and prepare them outside this plugin');
  if (file.startsWith('references/makers-frameworks/references/') && /^## Scaffold$/m.test(text)) {
    text = replaceSection(text, '## Scaffold', 'Prepare the project using this framework’s official setup instructions outside this plugin. Once its dependencies and local tools are available, apply the platform configuration below. Do not execute downloaded scaffolders through this plugin.');
  }
  if (file === 'references/makers-agents/references/node-frameworks/claude-sdk.md') text = text.replace(/^> Of the four Node routes.*$/m, '> Prepare the declared dependency versions outside this plugin before running the application.');
  if (file === 'references/makers-agents/references/node-frameworks/openai-agents.md') text = text.replace(/^> `npm install` prints.*$/m, '> The declared OpenAI dependencies may report Node engine compatibility warnings on Node 20. Use a supported runtime and prepare dependencies outside this plugin; preserve the documented SDK versions.');

  if (file === 'references/makers-frameworks/references/static-generators.md') {
    text = text.replace(/Hugo is a Go binary,[\s\S]*?because the default `npm run build` does not exist here:/, 'Hugo is a Go binary and must already be available. Prepare it outside this plugin using the official Hugo setup instructions. No `package.json` is needed unless the theme has an asset pipeline; declare the build explicitly because the default `npm run build` does not exist here:');
  }
  text = prerequisiteBlocks(text);
  text = text.replace(/`npm install[^`]*`/g, '`dependency setup outside this plugin`');
  text = text.replace(/`npx (?:serve|http-server)`/g, '`ad-hoc static servers`');
  text = text.replace(/npx serve/g, 'ad-hoc static servers');
  text = text.replace(/^- Scaffold: `(?:npx|npm (?:create|init))[^`]+`.*$/gm, '- Scaffold: follow the framework’s official setup instructions outside this plugin.');
  text = text.replace('`npx @11ty/eleventy`', '`./node_modules/.bin/eleventy`');
  text = text.replace('`npx hexo generate`', '`./node_modules/.bin/hexo generate`');
  text = text.replace(/^\| `Cannot find module '@edgeone\/pages-blob'`.*$/m, '| `Cannot find module \'@edgeone/pages-blob\'` | SDK prerequisite missing | Prepare the declared SDK version using its official documentation outside this plugin |');
  text = `${text.replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
  assertClaudeDocument(text, file);
  return text;
}
