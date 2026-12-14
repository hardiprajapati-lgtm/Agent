import { redact } from './redact';
import type { Candidate, TicketSource } from './zoho';

/** Defaults; change here. Only tickets whose Zoho status category is Closed are returned. */
export const SIMILAR_LIMIT = 5;
const SEARCH_POOL = 30;
const STOP = new Set('hello hi dear thanks thank please help looks like dont know how created specifically wanted need issue issues the and for with that this from have has not but are was were when after before still into than then them they their there what which would could should about been being does did its our out any all can may use used'.split(' '));

export interface SimilarTicket {
  number: string;
  subject: string;
  status: string;
  /** Keyword overlap with the new issue, 0-100. Not a probability. */
  match: number;
  outcome: string;
}

/** Zoho portals use custom status names, so go by the status category. */
function isClosed(c: Candidate): boolean {
  return (c.statusType ?? c.status ?? '').toLowerCase() === 'closed';
}

/** Zoho's `_all` search takes at most 100 characters. */
function searchQuery(words: string[]): string {
  let q = '';
  for (const w of words.slice(0, 8)) {
    if ((q + ' ' + w).trim().length > 100) break;
    q = (q + ' ' + w).trim();
  }
  return q;
}

export function keywords(text: string): string[] {
  const words = redact(text).toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  return [...new Set(words.filter((w) => !STOP.has(w) && !/^(name|date|phone|email|ssn)$/.test(w)))];
}

/** Overlap coefficient: shared words over the shorter text, so a short subject can still match well. Needs 2+ shared words. */
function overlap(query: Set<string>, text: string): number {
  const hay = new Set(keywords(text));
  if (query.size === 0 || hay.size === 0) return 0;
  let hits = 0;
  for (const w of query) if (hay.has(w)) hits++;
  return hits < 2 ? 0 : Math.round((hits / Math.min(query.size, hay.size)) * 100);
}

/** Agents often close with "done" or "na". Those say nothing, so show no outcome. */
const EMPTY_OUTCOME = /^(done|na|n\/a|ma|closed|resolved|completed|all done|issue (addressed|resolved)|none)\.?$/i;
function outcomeOf(resolution = ''): string {
  const t = resolution.trim();
  return t.length < 15 || EMPTY_OUTCOME.test(t) ? '' : t;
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
  const pool = await tickets.search(searchQuery(words), SEARCH_POOL);

  const ranked = pool
    .filter((c) => c.ticketNumber !== input.ticketNumber && isClosed(c))
    .map((c) => ({ c, match: overlap(query, `${c.subject} ${c.description} ${c.resolution ?? ''}`) }))
    .filter((x) => x.match > 0)
    .sort((a, b) => b.match - a.match)
    .slice(0, limit);

  return ranked.map(({ c, match }) => ({
    number: c.ticketNumber,
    subject: redact(c.subject),
    status: c.status ?? '',
    match,
    outcome: redact(outcomeOf(c.resolution)).slice(0, 300),
  }));
}
