import test from 'node:test';
import assert from 'node:assert/strict';
import { committeeQuestionLinks } from './lib/site-build/current_edition_surfaces.mjs';

test('shows a direct, labelled source alongside the topic links', () => {
  const html = committeeQuestionLinks({links:['ai'], references:[{label:'Coding-agent preprint',url:'https://arxiv.org/abs/2612.12229'}]});
  assert.match(html, /href="\/signals\/ai\/"/);
  assert.match(html, /href="https:\/\/arxiv\.org\/abs\/2612\.12229"[^>]*>Coding-agent preprint<\/a>/);
});
test('rejects unsafe or unlabelled source links', () => {
  assert.throws(() => committeeQuestionLinks({references:[{label:'source',url:'javascript:alert(1)'}]}));
  assert.throws(() => committeeQuestionLinks({references:[{url:'https://example.com/'}]}));
});
