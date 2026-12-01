# EdgeOne Makers for Claude

This Claude-only publication contains Markdown guidance, a plugin manifest, a PNG icon, and the MIT license. It provides framework, Agent, function, storage and deployment guidance without bundled executables or hooks.

## Installation and use

Once listed, install `edgeone-makers-tools` from the Claude plugin directory. The submitted GitHub source is [the claude-marketplace branch](https://github.com/TencentEdgeOne/edgeone-makers-tools/tree/claude-marketplace), not the general source branch.

Start with [the skill entry point](skills/edgeone-makers-tools/SKILL.md). Ask for a specific task, such as configuring a framework adapter, implementing a Cloud Function, or deploying to a confirmed project.

## Setup and authorization

This Claude distribution uses preinstalled tools and dependencies only. Do not download, install, upgrade or run package-manager scaffolding through this plugin. If a prerequisite is missing, stop that operation and direct the user to the tool's official setup documentation; for EdgeOne CLI see [the published CLI documentation](https://www.npmjs.com/package/edgeone#readme). Reading guidance and writing source files remain available.

Require CLI ≥ `1.7.7` and verify capabilities using [the CLI guide](skills/edgeone-makers-tools/references/makers-cli/SKILL.md).

Require a verified signed-in account before publishing or uploading to EdgeOne, through CLI or MCP. An access, edit or delete token is not a publisher account. If authentication is unavailable, stop cloud publishing; local development may continue. Preserve the confirmed project and workspace, and obtain consent before persisting credentials or changing targets.

MCP is optional. This distribution does not support publishing first and signing in later; no account-independent deployment or claim instructions are included.

## Source and license

The [main branch](https://github.com/TencentEdgeOne/edgeone-makers-tools/tree/main) maintains the multi-platform source. This publication is generated using its Claude export rules. See [MIT License](LICENSE).
