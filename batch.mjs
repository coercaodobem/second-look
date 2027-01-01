import { endpoints, inspect, read } from './facts.mjs';
import { taskURL, inspectTask } from './taskmarket.mjs';
export async function collect(slugs, accept, fetchDoc = read, clock = Date.now) {
  const issues = [];
  for (const slug of new Set(slugs)) {
    let facts;
    try {
      if (slug.startsWith('taskmarket:')) {
        const id = slug.slice('taskmarket:'.length);
        facts = inspectTask(id, await fetchDoc(taskURL(id)), clock());
      } else {
        const [detail, terms] = await Promise.all(endpoints(slug).map(fetchDoc));
        facts = inspect(slug, detail, terms, clock());
      }
    } catch (error) {
      const label = /^[a-z0-9][a-z0-9-]{0,134}$/.test(slug) ? slug : 'invalid identifier';
      const reason =
        /^(HTTP \d{3}|Crossed sources|Deadline mismatch|Missing ranks|Rank conflict|Unit mismatch|Funding unconfirmed|Pool mismatch|Ambiguous privacy terms|Unknown money format|Invalid competition identifier|Oversize source)$/.test(
          error.message,
        )
          ? error.message
          : 'Source unavailable or unexpected format';
      issues.push({ label, reason });
      continue;
    }
    await accept(facts);
  }
  return issues;
}
