// Draft order is provisional unless the editorial review supplied an explicit
// ranking. Fresh-candidate counts are a convenience, not a materiality score.
export function rankBriefTopics(signalsData, summary) {
  const byId = new Map((signalsData.topics || []).map((topic) => [topic.id, topic]));
  const fresh = new Map((summary?.topics || []).map((topic) => [topic.id, topic.freshCount || 0]));
  const ranking = summary?.editorialRanking;
  if (ranking !== undefined) {
    if (!Array.isArray(ranking) || ranking.length !== 5 || new Set(ranking).size !== 5 || ranking.some((id) => !byId.has(id))) {
      throw new Error('editorialRanking must contain five distinct, existing topic IDs in reviewed order.');
    }
    return ranking.map((id) => ({ id, topic: byId.get(id), freshCount: fresh.get(id) || 0 }));
  }
  return [...byId.keys()].sort((a, b) => (fresh.get(b) || 0) - (fresh.get(a) || 0) || a.localeCompare(b))
    .slice(0, 5).map((id) => ({ id, topic: byId.get(id), freshCount: fresh.get(id) || 0 }));
}
