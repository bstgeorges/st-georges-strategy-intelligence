# Weekly Refresh Workflow

Use this workflow for the Sunday refresh of the live Intelligence and AI Signals pages, ready for Monday distribution on LinkedIn.

## Sunday Operating Cadence

Target day: Sunday

The configured Codex task starts at 09:00 Europe/London on Sundays. The site owner has authorised it to prepare and publish the edition without a separate human sign-off, provided every source, freshness, quality, build and release check passes. Record Codex review as automated review, not human review. A human can still run or repair the process manually.

The task is a **local Codex automation**. It needs the desktop app and the Mac to be available, and it may be interrupted by authentication or execution approvals. The 15 November 2026 edition was prepared and verified interactively; a full future unattended run has not yet been demonstrated. Scheduling the task is not proof of publication.

Before preparing an edition, check whether that Sunday's edition already has a successful exact-SHA `Site release (Cloudflare)` run. If it does, do not publish a duplicate. If its release is running, wait for that run; if it failed, inspect its first failing step. Never overwrite a concurrent change or force-push.

## Automated Editorial Prep

GitHub Actions now prepares a weekly editorial pack automatically:

- workflow: `Weekly editorial prep`
- schedule: Sundays at 07:30 UTC
- manual rerun: `Actions` -> `Weekly editorial prep` -> `Run workflow`

The workflow produces an artifact named `weekly-editorial-prep-YYYY-MM-DD` containing:

- a dated weekly refresh packet
- current AI Signals JSON
- current candidate signals JSON and state
- a current Signals source-date audit and health report
- a pending, dated Signals promotion review generated from the five highest-ranked candidates in each topic
- current Reg Horizon JSON and feed
- the weekly workflow and packet template docs

This means the weekly process can start from the GitHub Actions artifact rather than a local terminal build.

## Signals Editorial Gate

Candidate collection and editorial approval are separate stages:

Before a new weekly edition is released, review the lead, all five selected signals, the judgement and the committee questions together against this week's original sources, the available briefing handoffs, the candidate feed and the previous edition. Rank by materiality and decision relevance rather than reserving the lead for a topic. A draft without an explicit editorial ranking is provisional; candidate volume is not evidence of importance. Check the most consequential credible developments even if they were ranked below the shortlist, account for material omissions in the dated notes, and verify titles, dates, claims, caveats and source links. Record whether the review was automated or human; an automated review is not a human sign-off.

After that review, run `npm run editorial:seal -- --method automated --summary "<specific selection and source-review rationale>"` (use `human` for human review). The seal records a digest of the edition, five lead sources and locked Brief text and requires the dated `docs/weekly-refresh-notes-YYYY-MM-DD.md`. `release:readiness` fails if those decisions change after the seal. The seal records a review; it cannot prove the judgement or source checks were good, so the substantive review remains essential. Do not seal unreviewed material simply to pass a check.

If the sealed draft changes before publication, verify that no production release has succeeded for that edition, complete the review again and reseal with `--prepublication`; the lock records that reason. After publication, record any substantive change in the public corrections section and the edition's visible archive-correction note, revise the dated review notes, then complete a new review and seal. For a changed published edition, add `--correction "<exact text of the new public corrections entry>"`; the seal keeps the previous digest and checks that the correction text appears on the About page. Layout-only changes outside the editorial digest do not need a new seal. This does not add a separate approval requirement to the already authorised automatic publication.

1. The Sunday Reg Horizon scan prepares private review data. Its attempt to create a private review PR failed on 8 November 2026 because repository settings did not allow GitHub Actions to create PRs. Check the scan result and the private repository's actual `main` revision; do not assume the scan was merged. Scanner output is a candidate, not a confirmation: a date becomes eligible for QA only when its `confirmed` source-date decision and quoted primary evidence are recorded in `dashboard/regulatory-deadline-register/approvals.json`. Accepting private data is not a public release, which still requires a separate checked site change and passing canonical release gates.
2. `Signals candidates weekly refresh` collects and validates Signals candidates, then generates `dashboard/data/signals-promotion-review.generated.json` with `reviewStatus: pending`. The compact review begins with decision types (rule change, enforcement, active threat, outage and research), then shows source-owner concentration, UK/EMEA versus US balance, new-versus-continuing counts, and source-health actions. Candidate generation never publishes the site.
3. Signals candidate generation remains independent of the private Horizon scan. If the current Horizon QA gate fails, bridge sources report `horizon-withheld` rather than treating a zero-yield Horizon as healthy. Weekly editorial prep may continue for the public Signals edition; it includes the private Horizon status for awareness only. A separate per-edition pre-approval is not required when the Horizon quality gate passes.
4. The editor reviews topic-readiness first, then any source-health `investigate` actions, concentration and duplication, before selecting only supported URLs and rationales in `dashboard/data/signals-promotion-shortlist.json`. Preserve the exact `candidateGeneratedAt` and set `reviewStatus` to `approved`. Resilience is a materiality gate, not a quota: do not promote a weak item merely to fill coverage; retain a verified anchor and record the gap when no candidate clears the editorial test. Every published Top 5 title must read as a concise editorial signal—the decision, control, dependency, or exposure it reveals—not as raw article, press-release, or incident-status copy. Retain the literal provider wording in `evidence.sourceTitle` and link directly to the source. arXiv is a supplementary research input: it may inform research discovery, but a quiet run does not create a primary-source coverage claim.
   - Source-owner and regional concentration warnings are an editorial review prompt, never a target. Resolve them through a materiality decision or a documented continuation; do not manufacture variety with a weaker signal.
5. Prepare the edition from the verified shortlist and record the reviewer and evidence. `Signals weekly publish draft` is a manual draft helper: it produces placeholder copy that must be completed before publication. Update `site/data/current-edition.json` with the new judgement and committee questions in the same checked change. The scheduled Codex task may perform this editorial review and publish after all gates pass; do not represent its review as human review.
   - Before approving the Judgement or LinkedIn copy, compare both with the previous three published editions. Record `judgement.editorialAngle` and `judgement.distinctFromPrevious` in `current-edition.json`. Reject a recurring generic action bundle; the new edition must state a specific decision type, failure mode and next move.
6. Push or merge to `main` only after Signals, the current judgement, Brief, Committee Questions, and homepage all agree on the new publication date and lead signals. Regulatory Horizon is independently checked: a Signals refresh must not change its source data or route without current evidence and a QA-ready release gate; no separate pre-approval is required.
7. Run `npm run signals:health:verify` after selecting the five Signals and before the release-readiness check. A restricted or date-inextractable Top 5 source requires a dated, reasoned `manual-verified` record in `evidence.sourceDateVerification`; otherwise the gate fails. The record is a controlled exception, not a substitute for a primary source, and expires after 28 days. The weekly editorial-prep and production-release workflows both enforce this check.
8. The `Site release (Cloudflare)` workflow runs the ordered-release gate. It refuses publication when candidate generation is newer than the approved shortlist, Signals are not current, the health report is absent, stale or unresolved, or the judgement is carried forward unchanged. Regulatory Horizon publishes in the same deployment only when its current source, freshness, coverage and QA gates pass.
   - The same release transaction generates a versioned distribution pack. Use its LinkedIn and newsletter copy verbatim for the three Judgement beats; review the cover and send a test email before distribution.

`npm run reg-horizon:freshness` permits `withheld` when no current edition is approved. Use `-- --require-published` to verify a proposed public edition; deadline-register validation and current edition approvals remain the gates for its private evidence.

This prevents ranking from being treated as editorial approval and prevents a previous week's shortlist from being reused silently.

## Refresh Packet

Start from `docs/weekly-refresh-packet-template.md`.

### Cross-brief review

Review both the week's Daily Intelligence Briefing and Weekly AI Risk brief before settling the shortlist, lead signal, or judgement. Record each brief's date in the packet and reconcile its material AI, regulatory, market, and operational-risk developments against the primary-source sweep and previous editions. Follow cited reporting back to the regulator, government, company, research paper, or other directly accountable source; label proposals, reported claims, and uncertainty accurately. Record which candidates were promoted, held for later, or dropped, with a short reason. These briefs are discovery and synthesis aids, not primary evidence, and their observations do not replace source-health, archive-deduplication, or materiality gates.

Read all available daily issues since the prior edition and the current weekly AI Risk brief, including continuations in a newer chat and any corrections. A single missing daily issue does not mean the whole source is unavailable: search related chats and dated workspace records, record the gap, and sweep primary sources for that day. Do not invent an issue or claim to have read it. If an entire required briefing source is inaccessible, or the current weekly brief is unavailable, look for a complete current dated workspace record; if neither is accessible, stop and report the missing coverage.

For accessible chats, save the complete `read_thread` response pages as temporary JSON files outside the repository, then run `node scripts/reconcile_briefing_coverage.mjs --previous YYYY-MM-DD --through YYYY-MM-DD --daily /path/to/daily-page.json --weekly /path/to/weekly-page.json`. Pass `--daily` or `--weekly` more than once for paginated or continued chats. For each paginated response, save an envelope `{"requestCursor": null, "response": <tool response>}` for the first page and use the exact `nextCursor` supplied to each subsequent request as that page's `requestCursor`. The helper verifies the cursor chain so a missing middle page is not silently treated as an absent issue. A single unwrapped response is accepted when it has no more pages. The output lists issue dates and message IDs and flags individual missing dates without failing; unavailable sources, incomplete pagination, truncated current issues and a missing current weekly brief fail. Use it to account for coverage, then actually read the issues and later corrections; a date list is not an editorial review. Remove the temporary briefing files after use and do not commit them. When an inaccessible chat is replaced by a complete current workspace record, document that fallback and its coverage separately.

Run this review before drafting the judgement so a useful through-line is not lost when turning the shortlist into a concise issue. The judgement can synthesize evidence from either brief only where that evidence has been verified and the edition's lead signal supports the conclusion.

Minimum source standard:

- Prefer primary official sources for regulators, central banks, legislation, consultations, deadlines, enforcement, prudential policy, and legal obligations.
- For each research task, use `web_fetch` on regulator, central-bank, standard-setter, government, or official tracker pages first. Use general search only after the primary-source sweep leaves a specific gap.
- Compute dates at runtime from the refresh date and current date. Do not hard-code the calendar year inside prompts, source queries, or draft copy except when citing a source's published date.
- Cite the primary document, notice, consultation, enforcement release, or official tracker. Do not cite aggregators as the lead support for regulatory, horizon, enforcement, prudential, legal, or official-deadline claims.
- Read the archive copy of the previous edition before drafting and drop any item already covered unless its status, date, rule text, enforcement posture, or implementation consequence changed.
- Flag any statistic, survey result, consultation count, enforcement total, incident count, or market figure whose source is older than 90 days from the publication date.
- Use press or trade sources only for market structure, company strategy, funding, product launches, or where no primary source is available.
- Keep every public claim source-linked.
- Remove or rewrite any item whose source is weak, stale, unavailable, or too speculative.
- Keep private employer names, chat identifiers, credentials, local paths, and client-sensitive content out of the public pages.

Primary-source anchors for Regulatory Horizon and Board Newsletter:

| Lane | Start with |
| --- | --- |
| UK conduct and regulatory pipeline | FCA news, Regulatory Initiatives Grid, and FCA enforcement notices |
| UK prudential and financial stability | Bank of England news filtered for Prudential Regulation Authority and prudential-regulation items |
| EU banking and markets | ECB Banking Supervision press, SSM newsletter, supervisory priorities, EBA publications, EBA consultations, ESMA press/news, and ESMA consultations |
| EU insurance and pensions | EIOPA news and publications |
| Global standards | BIS press, Basel Committee publications, IOSCO news, and FSB press |
| Financial crime and sanctions | FATF publications, OFSI updates, FinCEN enforcement actions, OFAC recent actions, AMF sanctions, and ECB sanctions |
| AI regulation | European Commission EU AI Act pages, Artificial Intelligence Act tracker, and NIST AI RMF updates |
| Interpretation and corroboration | FT regulation and banking, Reuters regulatory news, ORX, Regulation Tomorrow, Sidley, and A&O Shearman |

Primary-source anchors for Control Failure Digest:

- Enforcement cards should start with FCA enforcement notices, FinCEN enforcement actions, OFAC recent actions, AMF sanctions releases, ECB sanctions, and other regulator notices before using press.
- Incident cards should start with regulator, authority, company, exchange, infrastructure, vendor, or official incident statements. Use FT, Reuters, Bloomberg, ORX, or specialist press only for corroboration or implementation detail.
- Require two independent sources before an incident earns a public card. At least one source should be primary or directly accountable for the incident whenever available.
- DORA major-incident coverage should start with ESA joint publications and the relevant EBA, ESMA, or EIOPA release before using commentary.

AI Signals pipeline:

- The scheduled AI Signals task writes `dashboard/data/ai-signals.json`; the page at `dashboard/ai-signals/index.html` renders that JSON through `dashboard/ai-signals/app.js`.
- Do not rebuild AI Signals by manually editing 15 static cards in the HTML. Update the JSON, run validation, then let the renderer populate the page.
- Apply the same archive dedupe rule: read the previous dated AI Signals archive and drop anything already covered unless model capability, product availability, governance status, benchmark position, or industry consequence changed.
- Anchor model-release research on Anthropic, OpenAI, Google DeepMind, Meta AI, Mistral, and xAI first; use TechCrunch, The Verge, and Ars Technica for industry news; use Epoch AI, LMArena/Arena, and Stanford HAI AI Index for capability and benchmark data; use the EU AI Act tracker and NIST AI RMF updates for governance overlap with the Virtual Officer brief; use Import AI and The Batch as curated weekly catch-all sweeps that must be traced back to primary documents before publication.

## Build Sequence

1. Download the latest `Weekly editorial prep` artifact from GitHub Actions and start from the generated packet.
2. If new sources are being considered, add them to `dashboard/data/source-candidates.json` and run the intake gate:

```bash
npm run sources:intake
```

Approved candidates can be promoted with:

```bash
npm run sources:promote
```

3. Check the source registry:

```bash
npm run sources:audit
```

4. Confirm that the prior weekly brief exists under `dashboard/signals-archive/brief/` for its publication date; the site build maintains that archive. The legacy dashboard and AI Signals archive helper below is separate: use it only when each selected legacy source actually carries the date being archived. It refuses to relabel an older source as a newer edition. If their dates differ, archive each independently with `--target intelligence` or `--target ai-signals` and its own source date; do not overwrite an existing snapshot.

```bash
npm run archive:current -- --date YYYY-MM-DD
```

Use the source page's actual edition date for `YYYY-MM-DD`, not the current weekly brief's date by assumption.

5. Update the live pages:

- `dashboard/index.html`
- `dashboard/data/ai-signals.json`
- Draft five options for `This Week’s Judgement` in the refresh packet, record the reasoning for each, and copy only the editor-selected version into `site/data/current-edition.json` under `judgement`. Apply the context and reasoning-chain quality bar in `site/EDITORIAL_STYLE_GUIDE.md`; the build enforces an 80–180-word limit and renders its three paragraphs on the homepage.

Validate AI Signals after the scheduled task writes the JSON:

```bash
npm run ai-signals:validate -- --date YYYY-MM-DD
```

6. Run local preflight:

```bash
npm run signals:health:verify
npm run refresh:preflight -- --date YYYY-MM-DD
```

7. Run responsive QA against local files or public URLs:

```bash
npm run verify:responsive -- file:///Users/benstgai/Documents/Project%20Virtual%20Officer/dashboard/index.html file:///Users/benstgai/Documents/Project%20Virtual%20Officer/dashboard/ai-signals/index.html
```

8. Commit the approved refresh and push or merge it to `main`.

9. The GitHub Actions workflow publishes `site-dist` to Cloudflare Pages automatically.

10. Run public link QA after deployment:

```bash
npm run verify:public-links -- https://stgeorgesstrategy.com/intelligence/ https://stgeorgesstrategy.com/ai-signals/
```

11. Confirm the routed public pages contain the new edition date and no horizontal overflow:

```bash
npm run verify:responsive -- https://stgeorgesstrategy.com/intelligence/ https://stgeorgesstrategy.com/ai-signals/
```

## Editorial Checklist

Before publishing, confirm:

- Intelligence edition line uses `Live edition · D Mon YYYY · Vol. N`.
- AI Signals edition line uses `Live edition / Updated D Mon YYYY`.
- Archive entries exist for the previous live editions.
- The top nav order remains Home, Virtual Officer, Intelligence, AI Signals, Archive.
- AI Signals has 15 cards: 5 model releases, 5 feature launches, 5 industry news.
- Intelligence has a coherent lead signal and executive pulse.
- Each key Top 5 display title reads as an editorial signal; exact source wording is retained only in its evidence record.
- Paywalled sources are acceptable only where the URL is known to exist.
- No article relies on unsupported precise claims.
- No old live-edition dates remain in the live pages unless they are intentional source dates.
- Mobile, small-mobile, tablet, desktop, and 1366 × 768 laptop responsive QA pass.
- At 1366 × 768, the homepage hero CTA row remains fully visible above the publication-metric strip with no overlap.
