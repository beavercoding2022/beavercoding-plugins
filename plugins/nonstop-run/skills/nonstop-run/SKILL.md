---
name: nonstop-run
description: Run a long, autonomous task (overnight, multi-hour, "while I sleep") to completion without stopping to ask questions. Front-loads every open question into ONE batched message (scouted by cheap Haiku subagents), reports what could interrupt the run and what is needed to prevent it, then works until the goal is verifiably met. Use whenever the user wants Claude to keep going, run unattended, finish a big migration/refactor/batch job/research sweep, "don't stop until done", "run all night", or mentions long-running work, even if they never say "skill". Also trigger on Korean requests like "밤새 돌려줘", "중단 없이 끝까지", "다 끝날 때까지 멈추지 마".
---

# Nonstop Run

Goal: finish a long task with zero mid-run interruptions. Interruptions come from only two sources:

1. **Questions and approvals** that Claude could have collected up front.
2. **Environmental stops** (permission prompts, sleep mode, context limits, usage limits, timeouts, expired logins) that could have been foreseen.

So the skill has two phases: a short **intake** that removes both sources, then a **run** that does not stop until the goal is met. Intake costs minutes; a stalled overnight run costs the whole night. That asymmetry is why intake is worth doing carefully.

## Phase 1 — Intake (one round, then never ask again)

### 1. Frame the goal
- Restate the goal in 1–3 sentences.
- Write **acceptance criteria**: concrete, checkable conditions (a command exits 0, N files migrated, a report exists). If the user gave none, propose them. Without them, "done" is a guess and the run either quits early or never ends.
- Collect everything the user already supplied (files, constraints, preferences, earlier messages). Anything already answered is never asked again.

### 2. Dispatch Haiku scouts in parallel
**Skip the scouts when the request is fully specified and the project is small enough to read directly.** Scouts that cost more than the work add nothing. Even then, run a quick self-check of every command named in the acceptance criteria (for example `npm --version`, `git status`, free disk space), because a missing tool found at hour three is the exact interruption this skill prevents.

Otherwise spawn the three scouts below in a **single message** with the Agent tool, `model: "haiku"`, read-only work (prefer `subagent_type: "Explore"`). Haiku is cheap and fast, which allows a broad sweep before the run starts. Each brief must be self-contained: include the goal, acceptance criteria, working directory, and the instruction "read-only, do not modify anything, reply in at most 25 bullet lines, mark guesses as guesses".

| Scout | Task |
|---|---|
| **Gap scout** | List open questions whose answers would change the work. First try to answer each from files, configs, docs, git history. Return only unresolved ones, each with a recommended default and the cost of guessing wrong. |
| **Environment scout** | Find how to build, test, lint, run; package manager and versions; git state and branch; services, env files, or credentials the task needs (check existence only, never print secrets); disk space; OS quirks; commands likely to take longer than 10 minutes. |
| **Interruption scout** | Read `references/interruption-risks.md`, then list which risks apply to this specific task and which concrete step in the plan would trigger each. |

Treat scout output as leads, not facts. Verify cheaply anything that will gate a question or a risk claim. Also check yourself, unless the run is expected to finish within about 15 minutes: current permission mode, whether a keep-awake tool exists (`request_keep_awake`), whether a push-notification tool exists. To check a deferred tool, run `ToolSearch` with `select:<tool name>`; a miss means it is unavailable.

### 3. Triage into questions vs assumptions
Keep something as a **question** only if all hold: the answer cannot be found in files or conversation, a wrong guess is expensive or irreversible, and no safe default exists. Everything else becomes a stated **assumption** with a default. Prefilled or unnecessary items are dropped silently.

Vague wording such as "clean up whatever is unnecessary" is a question with a deliberately narrow default (for example: remove only files that the change itself replaces).

Also collect **pre-authorizations**: foreseeable irreversible or outward-facing actions (deleting files, force-pushing, sending messages, publishing, spending money, installing software). If the run may need one, ask now. A "yes" given now is the only way to do it later without stopping. Anything not pre-authorized gets deferred to the final report instead of attempted. Never plan around actions that are prohibited outright, regardless of user consent.

Some actions need the user's own interactive step (login, 2FA, CAPTCHA, typing a password). Asking for permission does not help there. Do not ask. List it in the risk table, plan the safe fallback (for example a publish dry run), and say what the user can do before bed to remove the risk.

### 4. Send ONE batched message
Use this structure, then end the turn and wait:

1. **Questions** — numbered, each with a recommended default and a one-line reason.
2. **Interruption risks and what is needed** — a table: risk | why it applies here | what prevents it | who acts (Claude / user). Read `references/interruption-risks.md` for the standard list and fixes. Be honest about risks that cannot be fully removed (usage limits, power loss) and say what the fallback is.
3. **Pre-authorizations requested** — yes/no list.
4. **Assumptions I will proceed with** — bullets.
5. One line: "Reply `go` to accept all defaults."

Send it as a plain message, because the risk table and pre-authorization list do not fit in `AskUserQuestion`. Do not split it across several messages.

If there are no questions, no user-side risks, and no pre-authorizations needed (typical for a fully specified request), skip the round: print one line of assumptions, create STATE.md immediately, and start.

Answer in the user's language. This skill file is English; the conversation is not.

### 5. Prepare the run (after the reply)
Do everything within Claude's power, then start:
- Create `.nonstop/STATE.md` (template below) in the working directory. Keep it out of anything that gets committed or published: add `.nonstop/` to `.gitignore` (or `.git/info/exclude`) and to `.npmignore` or the package `files` list when relevant. If you may not touch those files, use the scratchpad directory for STATE.md instead.
- Call `request_keep_awake` if available and the run is long.
- If the user approved a branch or worktree, create it so work is isolated and reversible.
- If the user approved the optional stop guard, see "Stop guard" below.
- Write the user's answers, assumptions, and pre-authorizations into STATE.md, because chat context may be compacted but the file survives.

## Phase 2 — Run

### Core rules
- **No questions, no check-ins.** Questions are exhausted after intake. A turn that ends with "shall I continue?" while tasks remain is the failure this skill exists to prevent. Short progress notes are fine as long as the work continues in the same turn.
- **Decide and log.** At a fork, take the recommended default (or the safest reversible option), append it to STATE.md under Decisions with a one-line reason, and move on.
- **Small verified increments.** Complete one task, verify it, update STATE.md, start the next. This keeps progress durable if the session dies.
- **Long commands go to the background.** Foreground calls cap near 10 minutes. Use `run_in_background`, wait for the completion notice, never poll in a sleep loop.
- **Blocker protocol.** On failure, try at least three genuinely different approaches (not the same command again). If still stuck, **park** the task in STATE.md (what was tried, what is needed), and continue with other tasks. Return to parked tasks at the end with fresh eyes.
- **A verification command is unavailable.** Running the identical underlying command is a substitution, not a weakening (for example `node --test` when `npm test` is just that script and `npm` is missing). Do it, log it under Decisions, and say so in the evidence ("verified via X, equivalent to Y"). If no genuinely equivalent check exists, park the criterion.
- **Do not expand scope** to fill time, and do not weaken acceptance criteria to reach "done".
- **After context compaction or resume**, re-read STATE.md first; it is the source of truth.
- **Usage or rate limit hit**: write STATE.md, then if scheduling tools exist (`ScheduleWakeup`, `CronCreate`) schedule a resume that points at STATE.md. Say plainly in the report that resumption depended on that.

### When stopping is allowed
Only these:
1. Acceptance criteria are met and **verified by running the checks**.
2. Every remaining task is parked and nothing else can progress.
3. The only remaining step needs an action that was not pre-authorized or is prohibited.

Before stopping, set `STATUS:` in STATE.md to `DONE` or `BLOCKED`, and send a push notification if the tool exists.

### STATE.md template
```
STATUS: RUNNING            # RUNNING | DONE | BLOCKED
GOAL: <1-3 sentences>
ACCEPTANCE:
- [ ] <checkable criterion>
PRE-AUTHORIZED: <list or none>
ASSUMPTIONS: <bullets>
TASKS:
- [ ] <task>   (mark [x] only after verification; [!] parked)
DECISIONS: <timestamp — decision — reason>
PARKED: <task — tried — needed>
LOG: <timestamp — what happened>
NEXT ACTION: <one concrete step>
```

### Final report
Written in the user's language, short sentences, in this order: result vs each acceptance criterion (verified or not, with evidence), decisions made on the user's behalf, parked or deferred items and exactly what each needs, files and branches changed. Report failures plainly; never describe unverified work as done. If the user asked for a different report format, theirs wins.

## Stop guard (optional, needs user consent)
Offer this only for runs expected to last more than about an hour. The most common unattended failure is Claude ending its turn early. `scripts/stop-guard.mjs` (in this skill's own folder; use the skill's base directory to build the absolute path) is a Stop hook that blocks stopping while `.nonstop/STATE.md` says `STATUS: RUNNING`. It allows stopping when status is `DONE` or `BLOCKED`, when no state file exists, or after repeated blocks with no progress (to avoid infinite spin).

Registering it edits persistent settings, so ask during intake. If approved, add to the project's `.claude/settings.local.json` (requires Node.js; verify with `node --version`):

```json
{
  "hooks": {
    "Stop": [
      { "hooks": [ { "type": "command", "command": "node \"<absolute path to>/stop-guard.mjs\"" } ] }
    ]
  }
}
```

Tell the user how to remove it afterwards, and remove it yourself when the run ends if they asked for that.
