# Interruption risks for long unattended runs

Use this list in the Interruption scout and in the intake report. For each applicable row, state the fix and who performs it.

## Contents
- Approval and permission stops
- Machine stops
- Session stops
- Tool and network stops
- Judgment stops
- What cannot be fully prevented

## Approval and permission stops
| Risk | Prevention | Who |
|---|---|---|
| Permission prompt for a tool or command blocks the run | Start the session in a permission mode that fits the task (auto or accept-edits), or pre-approve the exact commands in the project's allowlist. Skipping all permission checks is a security decision that only the user may make. Never change it for them. | User |
| Prompt for an irreversible action (delete, force-push, send, publish) | Collect pre-authorization at intake. Defer anything not authorized. | User, then Claude |
| Network or MCP tool needs first-time approval | Trigger a harmless read call during intake so approval happens while the user is present. | Claude |

## Machine stops
| Risk | Prevention | Who |
|---|---|---|
| Computer sleeps or screen locks | Call `request_keep_awake`. On Windows also set sleep to "Never" while plugged in. | Claude, User |
| Battery dies | Plug in. | User |
| Forced restart for updates | Pause updates for the night. State file plus checkpoint commits limit the loss. | User |
| Disk fills (logs, build output, caches) | Check free space at intake. Keep outputs bounded. | Claude |

## Session stops
| Risk | Prevention | Who |
|---|---|---|
| Context window fills and gets compacted | Keep `.nonstop/STATE.md` current. Re-read it after compaction. | Claude |
| Claude ends its turn early | Optional stop guard hook (`scripts/stop-guard.mjs`). Acceptance criteria written up front. | User consent |
| Usage or rate limit (5-hour window, weekly cap) | Estimate size versus the plan's limits at intake. Schedule a resume with `ScheduleWakeup` or `CronCreate` when available. Cannot be guaranteed. | Claude |
| App or terminal closed | Keep the window open. Resume from STATE.md in a new session. | User |
| Foreground command hits the ~10 minute cap | `run_in_background` for anything long. | Claude |

## Tool and network stops
| Risk | Prevention | Who |
|---|---|---|
| Login or token expires mid-run (cloud CLI, MCP connector, registry) | Check expiry at intake. Re-authenticate first. Never enter passwords or tokens for the user. | User |
| CAPTCHA, 2FA, or interactive prompt | Cannot be bypassed. Park that task, continue others. | Claude |
| Flaky network or rate-limited API | Retry with backoff. Park after repeated failure. | Claude |
| Dev server or service dies | Restart it and log it. Verify before relying on it. | Claude |
| Git conflicts or dirty tree | Work on a dedicated branch or worktree. Check `git status` at intake. | Claude |

## Judgment stops
| Risk | Prevention | Who |
|---|---|---|
| Ambiguous requirement appears mid-run | Decide-and-log protocol using the safest reversible default. | Claude |
| Same error repeats | After 3 identical failures, change approach, then park. | Claude |
| Scope creep or endless polishing | Acceptance criteria define done. Stop there. | Claude |
| Wrongly declaring success | Run every acceptance check before setting `DONE`. | Claude |

## What cannot be fully prevented
- Power loss, hardware failure, and account-level usage caps.
- Anything requiring a human (2FA, CAPTCHA, physical access).
- Say these openly in the intake report. The fallback is always: durable `STATE.md`, small verified increments, and a clear resume instruction.
