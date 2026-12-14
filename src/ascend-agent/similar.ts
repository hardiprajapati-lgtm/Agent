import { redact } from './redact';
import type { TicketSource } from './zoho';

/** Defaults; change here. Open tickets are excluded because they have no outcome yet. */
export const SIMILAR_LIMIT = 5;
const SEARCH_POOL = 30;
const DONE = new Set(['closed', 'resolved']);
const STOP = new Set('the and for with that this from have has not but are was were when after before still into than then them they their there what which would could should about been being does did its our out any all can may use used'.split(' '));

export interface SimilarTicket {
  number: string;
  subject: string;
  status: string;
  /** Keyword overlap with the new issue, 0-100. Not a probability. */
  match: number;
  outcome: string;
}

export function keywords(text: string): string[] {
  const words = redact(text).toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  return [...new Set(words.filter((w) => !STOP.has(w) && !/^(name|date|phone|email|ssn)$/.test(w)))];
}

function overlap(query: Set<string>, text: string): number {
  if (query.size === 0) return 0;
  const hay = new Set(keywords(text));
  let hits = 0;
  for (const w of query) if (hay.has(w)) hits++;
  return Math.round((hits / query.size) * 100);
}

export async function findSimilar(
  tickets: TicketSource,
  input: { ticketNumber: string; description: string },
  limit = SIMILAR_LIMIT,
): Promise<SimilarTicket[]> {
  const own = await tickets.getByNumber(input.ticketNumber);
  const words = keywords(`${own?.subject ?? ''} ${own?.description ?? ''} ${input.description}`);
  if (words.length === 0) return [];
  const query = new Set(words);
  const pool = await tickets.search(words.slice(0, 8).join(' '), SEARCH_POOL);

  const ranked = pool
    .filter((c) => c.ticketNumber !== input.ticketNumber && DONE.has((c.status ?? '').toLowerCase()))
    .map((c) => ({ c, match: overlap(query, `${c.subject} ${c.description}`) }))
    .filter((x) => x.match > 0)
    .sort((a, b) => b.match - a.match)
    .slice(0, limit);

  return Promise.all(
    ranked.map(async ({ c, match }) => ({
      number: c.ticketNumber,
      subject: redact(c.subject),
      status: c.status ?? '',
      match,
      outcome: redact(await tickets.lastReply(c.id)).slice(0, 300),
    })),
  );
}
