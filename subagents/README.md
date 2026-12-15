# Default-on subagent compatibility

This layer is enabled by default on supported hosts. Pi and T3 need no opt-in environment variable. Set `PI_TOOLING_SUBAGENTS_COMPAT=0` to disable it and restart Pi after changing the switch. An explicit `1` remains supported; other explicitly set values, including `true` and an empty string, disable it as before. Both alias-name and original-name permission hooks run through Pi's supported tool pipeline. Existing original-name rules still apply; an alias does not bypass an original deny rule.

The only supported third-party release is exact `@tintinweb/pi-subagents@0.27.0`. Other versions keep their original tools but do not receive this adapter. The minimum Pi version is 1.1.0; development checks use Pi 1.5.2. The adapters require public `ToolDefinition.prepareLoadout` with registered/callable tool inventories and `ExtensionToolContext.executeTool`. Pi 0.83.0 has only tool metadata in `getAllTools()` and cannot enable these adapters. On an unsupported host, an absent dependency, an unsupported dependency version, or an unavailable original executor, the original tools remain available and the affected aliases are inactive.

## T3 native delegation

When T3's injected `mcp__t3-code__orchestrator_capabilities`, `mcp__t3-code__delegate_task`, and `mcp__t3-code__task_status` are callable and their source paths match `T3_PI_MCP_EXTENSION_PATH`, native T3 delegation takes precedence. Environment presence or similarly named tools alone does not select it. Availability is rechecked during loadout preparation. A missing or disabled bridge leaves standalone behavior unchanged.

In this mode the reviewed upstream tools and owned aliases are hidden from provider requests and blocked at call time with native-delegation guidance. The model uses the existing T3 bridge directly. T3 owns child creation, task IDs, thread IDs, progress, permissions, result delivery, and cancellation. No additional HTTP client, credential handling, private child, fabricated thread, or duplicate `details.results` lifecycle is introduced. Existing T3 permission hooks still apply to native calls.

Use the native capabilities tool before selecting targets or execution modes. Follow returned `next` instructions. Discover thread read/send/wait and cancellation controls through the bridge's tool search. A timeout does not cancel a child. Pi agent definitions, agent-specific tool restrictions, memory, and workflow scripts are not translated into T3 tasks; requests requiring those settings must run in standalone Pi. Existing private Pi children are not adopted into T3.

`PI_TOOLING_SUBAGENTS_COMPAT=0` disables this entire layer, including the T3 preference. The execution contract below describes standalone Pi, or operation without a verified native bridge.

| Original tool         | Enabled tool        | Behavior                                                   |
| --------------------- | ------------------- | ---------------------------------------------------------- |
| `Agent`               | `subagent`          | Runs one child and waits until it settles                  |
| `get_subagent_result` | `subagent_result`   | Original status, wait, verbose, ID and handle behavior     |
| `steer_subagent`      | `subagent_steer`    | Original steering behavior                                 |
| `SubagentWorkflow`    | `subagent_workflow` | Original background workflow behavior, if enabled upstream |

`subagent_workflow` forwards to the upstream workflow engine. There is no separate Pi Tooling `workflow` tool or `/workflows` command. Upstream enables workflows by default; `workflowsEnabled: false` disables them. A competing extension's `workflow`, `Workflow`, or `SubagentWorkflow` can cause upstream to stand down unless explicitly enabled. The adapter respects that decision. Use `/agents` → Workflows for inspection and the bundled workflow skill for invocation guidance. Upstream owns scheduling and limits, without a Pi Tooling three-child cap. Standalone A2A child policy still excludes orchestration tools.

## Execution contract

The wrappers copy the live original parameter schemas and call originals through `ctx.executeTool(name, args, { signal, onUpdate })`. The returned `AgentToolCallOutcome.result` and `isError` are preserved, including denied, invalid and thrown-tool outcomes that resolve rather than reject. They do not reimplement model selection, agent discovery, resume, worktree isolation, result waiting, steering, usage reporting or workflow execution. Existing argument names remain unchanged. Human-facing schema descriptions use the enabled tool names.

Final `subagent` content and T3 messages come only from the pipeline-returned `Agent` outcome, or from the pipeline-returned `get_subagent_result` outcome after a join. Result hooks own both content and details. The wrapper never restores private record output, error text, or receipt metadata after those hooks. The pinned result reader now returns `details.agentId` and `details.status` for live and saved records. A joined final uses only the reader's processed details, even when a hook removes those fields.

There are two exceptions on the visible `subagent` tool:

- `run_in_background` defaults to `false`. An explicit `true` fails before a child starts.
- A nonempty `schedule` fails before a child starts. Scheduled execution cannot provide a foreground child lifecycle to the current T3 adapter.

The agent file's frontmatter can outrank caller parameters and select background execution. In that case the wrapper joins the exact returned child record, streams that child's session events, suppresses its separate completion notification through the pinned consume channel, and returns its terminal output. It does not return a detached receipt as a completed child. After settlement, a targeted read of `get_subagent_result` through the same public pipeline drains completed pending usage under the upstream reporting setting. A denied result read returns the denied outcome, not an unguarded result or private usage drain. This non-waiting read uses a fresh signal after child cancellation so completed accounting can settle, but still runs every validation and permission hook. Pi records nested usage on the outer transcript message. The wrapper omits duplicate usage from its outer return, so receipt and result-read deltas are counted once by the host. As upstream uses a shared pending pool, that delta can include other children's unreported spend; subsequent alias reads do not charge it again. Cancellation stops that child only. The pinned manager marks a stopped record immediately, so the wrapper also awaits that child's run promise before ending the call. Bus and child-session subscriptions are released on success, failure and cancellation. It never calls `abortAll()`, `waitForAll()` or enumerates unrelated agents.

Original tools stay active and callable. `prepareLoadout.hiddenDeclarations` hides only their declarations from parent provider requests when replacements have callable originals, matching pinned-package metadata, and active originals to wrap. An unrelated first-wins alias is left untouched and its original remains active. SDK tests cover this collision case; the real CLI instead refuses collision diagnostics before starting RPC. The adapter does not suppress that startup failure. Registration and session hooks work in either extension load order. Reload builds new wrappers and resolves current originals. Alias hooks run first; allowed aliases then invoke original-name hooks with the original arguments and a nested call ID. This applies to result, steering, workflow and joined usage reads too. If an original is disabled, its alias is withdrawn. A missing nested execution context fails closed, withdraws owned aliases and restores original declarations, with no raw-executor fallback.

Eligibility uses registered originals independently of their active state. Disabling an original withdraws its alias. Re-enabling it restores the alias at the next agent start without reload, including when every alias was withdrawn. Current pinned-source metadata, original-schema identity, alias ownership and result-reader availability are still required.

## Standalone foreground progress contract and limits

T3's PiAdapterV2 at source commit `0678e4e23d8675ef88f9ac08e1ae90cfe7d6ef2e` recognizes the exact tool name `subagent`. Pi forwards `onUpdate` as `tool_execution_update.partialResult` and the returned value as `tool_execution_end.result`.

The supported forwarding path emits an additional nested original `tool_call`, `tool_result` and `tool_execution_*` lifecycle with `parentToolCallId`. There is still one actual child spawn. T3 recognizes only exact `toolName: "subagent"` as a child card; the inner `Agent` is an ordinary dynamic tool, not a second child card. Foreground calls have one nested original call, and a frontmatter-background join adds at most one targeted result read. Pi stores a bounded `nestedCalls` record on the outer result rather than separate nested transcript messages. This extra event lifecycle is an accepted tradeoff for preserving authorization.

The wrapper supplies `details.results` with a stable one-child order and `step: 0`. Entries carry `agent`, `task`, `model`, normalized assistant-text `messages`, `finished`, terminal `exitCode` and `stopReason`, `errorMessage`, and `stderr`. Foreground progress comes from the original tool's live activity. Joined-background and resumed-child progress comes from that exact child's session events. Final messages come from the real upstream output or targeted child result, not a fabricated transcript. A pre-spawn rejection has no fabricated child result. Child failures and cancellation return unsuccessful terminal entries.

This fallback is foreground progress compatibility, not child-thread integration. Both the older reviewed T3 adapter and stable v0.1.6 assign `childThreadId: null` to these Pi-native observations, so their cards cannot open a child conversation. This is why verified T3 sessions now use native T3 delegation instead. T3 itself truncates fallback progress to 200 characters and final text to 10,000 characters. The wrapper retains pipeline-returned content, and Pi records nested usage on the outer transcript message. Its normalized `messages` are text observations, not a complete child conversation. Use `subagent_result` with `verbose: true` for the standalone Pi conversation.

Final-result redaction is not streaming redaction. Pi emits original activity updates before `tool_result` hooks run. Joined and resumed progress also uses the owned child's session events. Permission hooks still gate original execution and the joined result read, but a result-read denial or final redaction cannot retract earlier live activity. Do not use this progress layer as a streaming confidentiality boundary.

The dependency's cross-extension RPC is an in-process `pi.events` bus, not Pi's stdin/stdout RPC protocol. Its spawn API strips internal fields, overwrites activity callbacks, and cannot express the complete original tool contract. The adapters therefore use Pi's supported `ctx.executeTool` API, not the bus spawn API or raw executors. The bus is used only for targeted stop and consumption; the pinned manager registry supplies targeted records. A broken consume listener can prevent notification suppression, but cannot skip targeted abort or subscription cleanup.

## Completion delivery and package discovery

The foreground contract is unchanged. Joined background children still use the targeted consume channel, now canceling queued completion notifications before delivery. Real RPC tests verify that joins and cancellation do not produce a second completion notification, and that usage is counted once.

For detached upstream calls, `smart` no longer waits for siblings. A busy parent receives completions at its next tool-batch boundary; an idle parent receives them after a short hold. `group` batches by parent turn. Pending completions survive an interrupted parent turn. Ctrl+B can turn an upstream foreground call into background execution; the wrapper joins its returned child instead of treating the receipt as a finished child.

Installed packages may now contribute agents and workflow scripts by default. Set `packageAgents: false` and `packageWorkflows: false` in `subagents.json` to retain a locally curated roster. These settings do not disable the ordinary agents defined in global or project directories.

## Upstream 0.27.0 behavior

By default, a persisted child with a saved parent goes in `<parent session directory>/<parent session ID>/`. Pi skips it in `/resume`, `--continue`, and session ID lookup. Open it with `pi --session <path>` or use `subagent` with `resume` set to the agent ID. `sessionLayout: "flat"` restores the old layout for new files. Explicit agent session directories take precedence. Existing files stay put.

After reload, upstream can reopen a saved child under the same ID and recover a workflow via `resumeFromRunId`. It reports interrupted background work on the next prompt without restarting it. Read the latest `subagents:record` or `subagents:workflow-run` entry per ID, not the first. Each workflow reloads agent definitions when it starts. Preflight the current definitions before running it.

A child extension's `ctx.abort()` now fails the run. The foreground result shows any partial output after the error, subject to result hooks. Workflow `agent()` returns `null`; `agentError(label)` gives the reason. Parent cancellation remains a targeted stop.

The adapter still uses the original tool pipeline, targeted records, and consume channel. Upstream 0.26.2 expanded lifecycle events to nested and workflow children, identified by `parentAgentId` or `workflowId`. Those events are not additional top-level children. Its stop RPC can now wait up to five seconds for settlement; the adapter does not wait on that reply and still awaits its exact child run.

Upstream 0.26.3 waits for background work in print/JSON mode and SDK hosts bound without a mode. `headlessWaitMinutes` defaults to no time limit. A child also waits for its own background nested children. Workflows remain explicitly requested and upstream-owned; workflow schemas now use strict draft-07 validation.

Since 0.25.0, upstream’s built-in `general-purpose` agent allows nested delegation. The adapter does not add that permission or a second limiter. Use a curated agent definition without `allowed_subagents`, or upstream’s `maxSubagentDepth: 1`, when nesting must be disabled. Standalone A2A orchestration restrictions and verified T3 native precedence remain independent.

## Roll back

Set `PI_TOOLING_SUBAGENTS_COMPAT=0` and restart the Pi process and T3 backend. In PowerShell, use `$env:PI_TOOLING_SUBAGENTS_COMPAT = "0"`. Unsetting the variable enables the adapter again on supported hosts. This naming adapter does not modify the separate subagents package. Native MCP comes from upstream; the old patch command has been removed.

## Verify upstream upgrades

Dependabot is configured to open weekly upgrade PRs for the separate upstream package. Review release changes before replacing the exact version in `subagents/versions.ts`; unreviewed upgrades fail the dependency guard instead of silently disabling aliases. Do not retain positive compatibility lanes for older releases.

Run `npm run verify:subagents` with the locked Pi 1.5.2 development dependencies. Repeat in isolated fixtures for Pi 1.8.0 and 1.10.0 without changing the development pin. The checks exercise SDK sessions, T3 routing, permissions, redaction, cancellation, workflows, native MCP, and real CLI RPC without model inference. Run `npm run verify` for the complete repository checks.

CI checks the locked development fixture against the single reviewed version. The RPC checks include persisted child resume after reload and a child extension abort in both foreground and workflow runs. The SDK tests use a T3 bridge fixture, not the T3 UI. Consumer rollout must separately couple an immutable matching tested Pi Tooling pin with exact `@tintinweb/pi-subagents@0.27.0` and prove its non-recursion and fallback policy before any live update.
