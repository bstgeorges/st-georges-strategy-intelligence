import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {editorialDigest, validateEditorialLock} from "./lib/editorial_lock.mjs";

test("editorial gate detects changes to the brief, judgement and selected source", () => {
  const edition = {publicationDate:"2026-12-06", judgement:{title:"Decision"}, topSignals:[{topic:"ai",title:"Lead"}]};
  const signals = {topics:[{id:"ai",top5:[{title:"Lead",url:"https://example.com/source"}]}]};
  const brief = "<!-- publisher-lock:start:brief-editorial -->Lead<!-- publisher-lock:end:brief-editorial -->";
  const lock = {version:1,publicationDate:edition.publicationDate,reviewMethod:"automated",reviewSummary:"Reviewed",reviewNotes:"notes",contentHash:editorialDigest(edition,signals,brief)};
  assert.deepEqual(validateEditorialLock(lock,edition,signals,brief), []);
  assert.ok(validateEditorialLock(lock,{...edition,judgement:{title:"Different"}},signals,brief).length);
  assert.ok(validateEditorialLock(lock,edition,{topics:[{id:"ai",top5:[{title:"Lead",url:"https://example.com/other"}]}]},brief).length);
  assert.ok(validateEditorialLock(lock,edition,signals,brief.replace("Lead","Different")).length);
});

test("resealing a published edition requires a matching public correction", () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"editorial-lock-"));
  const write=(name,data)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,typeof data==="string"?data:JSON.stringify(data));};
  try {
    write("site/data/current-edition.json",{publicationDate:"2026-12-06",judgement:{title:"First",archiveCorrection:"Updated."},topSignals:[]});
    write("site/data/signals.json",{topics:[]});
    fs.mkdirSync(path.join(root,"dashboard/data"),{recursive:true});
    write("site/brief/index.html","<!-- publisher-lock:start:brief-editorial -->Initial<!-- publisher-lock:end:brief-editorial -->");
    write("site/about/index.html","<p>Corrected a source date after publication.</p>");
    write("docs/weekly-refresh-notes-2026-12-06.md","Review notes");
    const script=fileURLToPath(new URL("./seal_weekly_editorial.mjs",import.meta.url));
    const run=(...args)=>spawnSync(process.execPath,[script,"--method","automated","--summary","Reviewed the primary sources and the editorial selection.",...args],{cwd:root,encoding:"utf8"});
    assert.equal(run().status,0);
    write("site/brief/index.html","<!-- publisher-lock:start:brief-editorial -->Changed<!-- publisher-lock:end:brief-editorial -->");
    assert.notEqual(run().status,0);
    assert.notEqual(run("--correction","This correction is absent from the public record.").status,0);
    assert.equal(run("--correction","Corrected a source date after publication.").status,0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root,"dashboard/data/editorial-lock.json"))).history.length,1);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});
