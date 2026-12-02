# St Georges Strategy — scheduled intelligence cadence

Last reviewed: 2 December 2026. Next review: 2 January 2027, or sooner after any schedule or publishing-control change.

## Ownership and sources of truth

The site owner/editor is accountable for cadence, evidence quality and publication controls. ChatGPT task settings govern private briefings; repository workflow YAML governs GitHub Actions. The Sunday editorial task is documented in [Weekly Refresh Workflow](weekly-refresh-workflow.md); its current scheduler and execution environment must be checked separately. A configured schedule is not evidence of execution or delivery.

## Private intelligence collection

| Product | Verified schedule (Europe/London) | Purpose |
| --- | --- | --- |
| Daily Intelligence & Risk Radar | Every day, 07:00 | UK/EMEA-first operational risk, supervisory signals and consequential AI/macro context |
| AI Risk & Frontier Brief | Friday, 12:00 | Frontier AI strategy, agentic governance and operational risk |

ChatGPT task settings were inspected on 2 December 2026. Both tasks were enabled. The separate Daily Intelligence Preparation, former Daily Intelligence Briefing, Daily AI Intelligence and monthly Frontier AI Lab comparison were disabled. The older speech watch, control digest and thought-leadership schedules are not confirmed active and are not operating dependencies. Telegram relay infrastructure was retired in November; do not reintroduce it or its credentials.

Daily research, editorial selection and delivery occur in one run. Register failure does not prevent independently verified research or private handoff. Use the existing canonical incident register, preserve history and corrections, and disclose continuity gaps rather than inventing records.

## Private publisher handoff

- Daily: private handoff directory `briefing-handoff/daily/YYYY-MM-DD.md`.
- Weekly: private handoff directory `briefing-handoff/weekly/`, dated issue file.
- Use the authorised private repository only. Never include private briefing contents, personal or employer-specific material, credentials or private execution details in the public repository or its logs.
- Include issue date, coverage cutoff, exact direct source URLs, publisher/date, confidence, corrections and limitations. Briefs are discovery aids, not primary evidence.
- Verify repository identity, private visibility, write permission and target branch before writing. Fetch the dated file first; preserve existing records, use version-safe updates and reconcile conflicts without overwriting concurrent changes.
- Read back the entire file and compare exact intended content. Record path, status and blob SHA; report actual errors. Exception-only records are not verified editions and must not count towards coverage. Recover missing issues only from authentic original content and independently checked sources.
- Keep briefing delivery independent of handoff failure; disclose failures and unresolved dates. Unattended persistence is not established merely by a successful interactive write.

## Weekly editorial and release train

GitHub cron times below are UTC (London time is one hour later during BST).

| Stage | Trigger | Output / gate |
| --- | --- | --- |
| Signals candidates weekly refresh | Sunday 05:00 UTC; relevant pushes; manual | Validated candidates and pending shortlist, not publication |
| Reg Horizon weekly private scan | Sunday 06:00 UTC; manual | Private scan for editorial review; verify actual accepted revision and QA |
| Weekly editorial prep | Sunday 07:30 UTC; manual | Dated editorial artifact, evidence health and candidate review |
| Sunday editorial review | Sunday 12:00 London, as documented in weekly refresh workflow | Review daily and weekly handoffs, primary sources, archive and shortlist; record reviewer and editorial decisions |
| Cloud weekly edition validation | Eligible weekly-edition PRs or manual | Cloud validation of private inputs and release checks; not publication |
| Signals weekly publish draft | Manual | Draft helper; not an approved edition |
| Site release (Cloudflare) | Relevant main/dev pushes or manual dispatch | Canonical build, validation, deployment and exact revision verification |
| Record verified production release | Completion of canonical release workflow; eligible main runs | Record verified production status against exact release SHA |

Migration readiness runs on pushes, PRs and manual dispatch. OpenAI credential check and Cloudflare Workers emergency deploy are manual workflows, not recurring editorial stages.

The Sunday editorial task's documented schedule is not independently verified here. Its existing runbook describes a local Codex automation; cloud validation and connector rehearsals do not establish a fully unattended editorial-to-production cycle. Confirm actual execution environment and evidence before claiming Mac independence.

## Evidence and delivery rules

- Prefer primary official documents for regulatory, supervisory, legal, capital, enforcement, sanctions and deadline claims. Use direct item-specific URLs and dates; distinguish proposals, effective rules, reported claims and judgement. Use independent corroboration for incident cards (two independent sources before public promotion). Flag statistics older than 90 days.
- Retain the source universe in [Regulatory source universe](regulatory-source-universe.md) and the relevant feed registries. Review source health, regional concentration, duplication and coverage gaps without filling quotas with weak items.
- Review the previous public editions before selecting new signals. Record promotion, hold and rejection decisions. Missing briefings require independent research and explicit coverage limitations, not invented backfill.
- Follow [Weekly Refresh Workflow](weekly-refresh-workflow.md), [Weekly release contract](weekly-release-contract.md), and [Release automation](release-automation.md). Use the dated refresh packet and approved shortlist; keep current edition, Signals, Brief and Committee Questions consistent.
- Run the documented release readiness, order, build, verification and source-link gates. Public links must resolve; restricted sources require the controlled verification exceptions described in the weekly workflow. Regulatory Horizon has its own freshness, evidence, coverage and QA gates.
- Publish only the reviewed public package via the canonical Cloudflare workflow. Do not treat a commit, candidate artifact, draft or green unrelated workflow as publication proof. Confirm the exact deployed revision at Pages and production and the linked production status; preserve dated archive snapshots.
- Use the verified distribution pack for Monday LinkedIn/newsletter preparation. Private intelligence tasks do not send external messages or publish the site. Public outputs remain read-only and free of private content.

## Review checklist

Monthly and after changes, compare actual enabled task settings, workflow triggers, private handoff receipts, source health, editorial coverage and exact production release evidence. Record discrepancies and owners. Do not create duplicate schedules to compensate for a failed run.
