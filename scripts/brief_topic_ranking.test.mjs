import test from 'node:test';
import assert from 'node:assert/strict';
import { rankBriefTopics } from './lib/brief_topic_ranking.mjs';

const signals = { topics: ['ai', 'cyber', 'data', 'resilience', 'technology-failure'].map(id => ({id})) };
test('honours the editorial materiality order without anchoring AI', () => {
  const order = ['technology-failure', 'cyber', 'ai', 'resilience', 'data'];
  assert.deepEqual(rankBriefTopics(signals, { editorialRanking: order }).map(row => row.id), order);
});
test('rejects duplicate or unknown editorial topics', () => {
  assert.throws(() => rankBriefTopics(signals, { editorialRanking: ['ai','ai','data','cyber','resilience'] }));
});
test('unranked draft is provisional and does not force AI first', () => {
  assert.equal(rankBriefTopics(signals, {topics: [{id: 'cyber', freshCount: 2}]} )[0].id, 'cyber');
});
