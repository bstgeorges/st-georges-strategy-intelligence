import test from 'node:test';
import assert from 'node:assert/strict';
import { publishReleaseStatus } from './production-release-status.mjs';
const sha = 'a'.repeat(40), id = 123;
const run = { id, name:'Site release (Cloudflare)', path:'.github/workflows/cloudflare-pages-publish.yml', event:'push', head_branch:'main', head_repository:{full_name:'bstgeorges/st-georges-strategy-intelligence'}, head_sha:sha, status:'completed', conclusion:'success' };
const names = ['Require ordered weekly release inputs','Require complete weekly release readiness','Build release bundle','Verify release bundle','Verify exact deployed release on Pages and production','Verify legacy redirects'];
function stub(runData=run, steps=names.map(name=>({name,conclusion:'success'})), total=1) {
  const posts=[];
  const request=async (url,options={})=> {
    if (options.method==='POST') { posts.push(JSON.parse(options.body)); return {ok:true}; }
    if (url.includes('/jobs?')) return {ok:true,json:async()=>({total_count:total,jobs:[{name:'release',conclusion:'success',steps}]})};
    return {ok:true,json:async()=>runData};
  };
  return {request,posts};
}
test('links success only to the completed exact-SHA canonical production run with all required gates', async()=>{
  const s=stub(); const result=await publishReleaseStatus({runId:id,sha,token:'test',request:s.request});
  assert.equal(result.verified,true); assert.equal(s.posts[0].state,'success'); assert.match(s.posts[0].target_url,/\/actions\/runs\/123$/);
});
test('never reports success for a failed run or a missing required step',async()=>{
  for (const s of [stub({...run,conclusion:'failure'}),stub(run,names.slice(1).map(name=>({name,conclusion:'success'})))]) {
    const result=await publishReleaseStatus({runId:id,sha,token:'test',request:s.request}); assert.equal(result.verified,false); assert.equal(s.posts[0].state,'failure');
  }
});
test('rejects mismatched SHA, branch, workflow and incomplete job pages without posting',async()=>{
  for (const s of [stub({...run,head_sha:'b'.repeat(40)}),stub({...run,head_branch:'dev'}),stub({...run,path:'other'}),stub(run,undefined,2)]) {
    await assert.rejects(()=>publishReleaseStatus({runId:id,sha,token:'test',request:s.request})); assert.equal(s.posts.length,0);
  }
});

test('accepts a successful manual production run only after production gates and rejects an ambiguous failed manual run',async()=>{
  const manual=stub({...run,event:'workflow_dispatch'});
  assert.equal((await publishReleaseStatus({runId:id,sha,token:'test',request:manual.request})).verified,true);
  const failed=stub({...run,event:'workflow_dispatch',conclusion:'failure'});
  await assert.rejects(()=>publishReleaseStatus({runId:id,sha,token:'test',request:failed.request}));
  assert.equal(failed.posts.length,0);
});
