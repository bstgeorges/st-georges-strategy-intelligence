import { pathToFileURL } from 'node:url';

const REPO = 'bstgeorges/st-georges-strategy-intelligence';
const PATH = '.github/workflows/cloudflare-pages-publish.yml';
const REQUIRED = [
  'Require ordered weekly release inputs',
  'Require complete weekly release readiness',
  'Build release bundle',
  'Verify release bundle',
  'Verify exact deployed release on Pages and production',
  'Verify legacy redirects',
];

// This status is a pointer to the canonical run, never a replacement for it.
export async function publishReleaseStatus({ runId, sha, token, request = fetch }) {
  if (!/^\d+$/.test(String(runId)) || !/^[a-f0-9]{40}$/i.test(sha || '') || !token) throw new Error('Invalid run, SHA or token');
  const base = `https://api.github.com/repos/${REPO}`;
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
  async function get(url) {
    const res = await request(url, { headers });
    if (!res.ok) throw new Error(`Cannot verify canonical run (HTTP ${res.status})`);
    return res.json();
  }
  const run = await get(`${base}/actions/runs/${runId}`);
  if (String(run.id) !== String(runId) || run.path !== PATH || run.name !== 'Site release (Cloudflare)' || !['push', 'workflow_dispatch'].includes(run.event) || run.head_branch !== 'main' || run.head_repository?.full_name !== REPO || run.head_sha !== sha || run.status !== 'completed') {
    throw new Error('Run is not the completed canonical main-branch release for the requested SHA');
  }
  // A failed manual dispatch might have targeted dev. Leave it unclassified;
  // only a successful run containing the production-only steps can qualify.
  if (run.event === 'workflow_dispatch' && run.conclusion !== 'success') throw new Error('Failed manual target cannot be established');
  let verified = false;
  if (run.conclusion === 'success') {
    const result = await get(`${base}/actions/runs/${runId}/jobs?per_page=100`);
    const jobs = result.jobs || [];
    if (result.total_count !== jobs.length) throw new Error('Incomplete job list');
    const matching = jobs.filter((j) => j.name === 'release' && j.conclusion === 'success');
    if (matching.length === 1) {
      const steps = matching[0].steps || [];
      verified = REQUIRED.every((name) => steps.some((step) => step.name === name && step.conclusion === 'success'));
    }
  }
  const body = {
    state: verified ? 'success' : 'failure',
    context: 'site-release/production',
    description: verified ? 'Canonical production release verified' : 'Canonical production release not verified',
    target_url: `https://github.com/${REPO}/actions/runs/${runId}`,
  };
  const posted = await request(`${base}/statuses/${sha}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!posted.ok) throw new Error(`Cannot post release status (HTTP ${posted.status})`);
  return { verified, runId: Number(runId), sha };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await publishReleaseStatus({ runId: process.env.SOURCE_RUN_ID, sha: process.env.SOURCE_SHA, token: process.env.GH_TOKEN });
    console.log(`Canonical release status ${result.verified ? 'verified' : 'failed'} for ${result.sha}; inspect the linked run.`);
  } catch (err) {
    console.error(`Release status was not posted: ${err.message}`);
    process.exitCode = 1;
  }
}
