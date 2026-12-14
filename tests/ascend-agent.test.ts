import { describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAgent, type Llm } from '../src/ascend-agent/agent';
import { redact } from '../src/ascend-agent/redact';
import { createApp } from '../src/ascend-agent/server';
import { createZohoTicketSource, type TicketSource } from '../src/ascend-agent/zoho';

const tickets = (t: Awaited<ReturnType<TicketSource['getByNumber']>>): TicketSource => ({
  getByNumber: async () => t,
  search: async () => [],
});

describe('redact', () => {
  it('removes emails, phones, dates, SSNs and labelled names', () => {
    const out = redact('Patient John Smith DOB 04/12/1985 call 555-123-4567 john@x.com ssn 123-45-6789');
    expect(out).not.toMatch(/John|Smith|1985|555|john@|6789/);
    expect(out).toContain('[NAME]');
  });
  it('leaves technical text alone', () => {
    const t = 'Extension shows Disconnected on live7.dentrixascend.com, version 1.0.0.63';
    expect(redact(t)).toBe(t);
  });
});

describe('agent', () => {
  const good: Llm = async () => ({
    bucket: 'extension', confidence: 'high', summary: 's', likelyCause: 'c',
    checks: ['Check extension'], docSections: ['§5.1'], ownerTeam: 'Dev', docGap: false,
  });

  it('sends only redacted text to the model', async () => {
    let seen = '';
    const agent = createAgent({
      tickets: tickets({ ticketNumber: '1', subject: 'Sync', description: 'patient Jane Doe jane@x.com' }),
      llm: async (_s, u) => ((seen = u), good(_s, u)),
    });
    await agent.diagnose({ ticketNumber: '1', description: 'DOB 01/02/1990 missing' });
    expect(seen).not.toMatch(/Jane|Doe|jane@|1990/);
  });

  it('maps owner team to §13 contacts and flags ticket found', async () => {
    const d = await createAgent({ tickets: tickets({ ticketNumber: '1', subject: '', description: '' }), llm: good })
      .diagnose({ ticketNumber: '1', description: 'x' });
    expect(d.owner.contacts).toContain('Yash Chanda');
    expect(d.ticketFound).toBe(true);
  });

  it('works when the ticket is not found', async () => {
    const d = await createAgent({ tickets: tickets(null), llm: good }).diagnose({ ticketNumber: '9', description: 'x' });
    expect(d.ticketFound).toBe(false);
  });

  it('coerces malformed model output to unknown/low', async () => {
    const d = await createAgent({ tickets: tickets(null), llm: async () => ({ bucket: 'made_up', confidence: 'high' }) })
      .diagnose({ ticketNumber: '9', description: 'x' });
    expect(d.bucket).toBe('unknown');
    expect(d.confidence).toBe('low');
    expect(d.checks).toEqual([]);
  });
});

describe('server', () => {
  async function call(body: unknown, key = 'k') {
    const agent = createAgent({ tickets: tickets(null), llm: async () => ({ bucket: 'backup_delay', confidence: 'medium' }) });
    const server = createApp({ agent, apiKey: 'k' }).listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/diagnose`, {
        method: 'POST', headers: { 'x-api-key': key }, body: JSON.stringify(body),
      });
      return { status: res.status, json: (await res.json()) as Record<string, unknown> };
    } finally {
      server.close();
    }
  }

  it('rejects a wrong API key', async () => expect((await call({}, 'bad')).status).toBe(401));
  it('rejects a bad ticket number', async () => expect((await call({ ticketNumber: '../x', description: 'd' })).status).toBe(400));
  it('rejects an empty description', async () => expect((await call({ ticketNumber: '12', description: ' ' })).status).toBe(400));
  it('returns a diagnosis and strips a leading #', async () => {
    const r = await call({ ticketNumber: '#123', description: 'appointments late' });
    expect(r.status).toBe(200);
    expect(r.json.ticketNumber).toBe('123');
    expect(r.json.bucket).toBe('backup_delay');
  });
});

describe('similar tickets', () => {
  const pool = [
    { id: 'a', ticketNumber: '100', subject: 'Extension missing on new workstation', description: 'appointments not syncing workstation', statusType: 'Closed', status: 'Missing Information', resolution: 'Reinstalled extension for patient Jane Doe, call 555-123-4567' },
    { id: 'b', ticketNumber: '101', subject: 'Analytics production lag', description: 'day sheet mismatch', statusType: 'Closed', status: 'Closed' },
    { id: 'c', ticketNumber: '102', subject: 'Workstation extension logged out', description: 'appointments late', statusType: 'On Hold', status: 'Pending Customer' },
    { id: 'd', ticketNumber: '103', subject: 'Appointments not syncing from workstation', description: 'extension disconnected', statusType: 'Closed', status: 'Closed' },
    { id: 'self', ticketNumber: '999', subject: 'Appointments not syncing workstation extension', description: '', statusType: 'Closed', status: 'Closed' },
  ];
  const source: TicketSource = {
    getByNumber: async () => null,
    search: async () => pool,
  };

  it('keeps only tickets whose status category is Closed (custom status names allowed), drops the ticket itself, ranks by overlap', async () => {
    const { findSimilar } = await import('../src/ascend-agent/similar');
    const out = await findSimilar(source, { ticketNumber: '999', description: 'appointments not syncing from workstation, extension disconnected' });
    expect(out.map((t) => t.number)).toEqual(['103', '100']);
    expect(out[0]!.match).toBeGreaterThan(out[1]!.match);
  });

  it('redacts patient data in the outcome and respects the limit', async () => {
    const { findSimilar } = await import('../src/ascend-agent/similar');
    const out = await findSimilar(source, { ticketNumber: '999', description: 'appointments workstation extension' }, 1);
    expect(out).toHaveLength(1);
    expect(out[0]!.outcome).not.toMatch(/Jane|Doe|555/);
  });

  it('returns nothing when the description has no usable words', async () => {
    const { findSimilar } = await import('../src/ascend-agent/similar');
    expect(await findSimilar(source, { ticketNumber: '999', description: 'a b' })).toEqual([]);
  });

  it('serves POST /api/similar', async () => {
    const agent = createAgent({ tickets: source, llm: async () => ({}) });
    const server = createApp({ agent, apiKey: 'k' }).listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/similar`, {
        method: 'POST', headers: { 'x-api-key': 'k' },
        body: JSON.stringify({ ticketNumber: '999', description: 'appointments workstation extension' }),
      });
      const json = (await res.json()) as { similar: unknown[] };
      expect(res.status).toBe(200);
      expect(json.similar.length).toBeGreaterThan(0);
    } finally {
      server.close();
    }
  });
});

describe('module selection', () => {
  const llm = (module: unknown): Llm => async () => ({ bucket: 'extension', confidence: 'high', module });

  it('returns the module the model picked', async () => {
    const d = await createAgent({ tickets: tickets(null), llm: llm('patient_notes') }).diagnose({ ticketNumber: '1', description: 'notes missing' });
    expect(d.module).toBe('patient_notes');
  });

  it('falls back to "other" for an unknown module from the model', async () => {
    const d = await createAgent({ tickets: tickets(null), llm: llm('made_up') }).diagnose({ ticketNumber: '1', description: 'x' });
    expect(d.module).toBe('other');
  });

  it('keeps a user-chosen module and tells the model about it', async () => {
    let seen = '';
    const agent = createAgent({ tickets: tickets(null), llm: async (_s, u) => ((seen = u), llm('scheduler')(_s, u)) });
    const d = await agent.diagnose({ ticketNumber: '1', description: 'x', module: 'adit_pay' });
    expect(d.module).toBe('adit_pay');
    expect(seen).toContain('adit_pay');
  });

  it('rejects an invalid module over HTTP', async () => {
    const agent = createAgent({ tickets: tickets(null), llm: llm('other') });
    const server = createApp({ agent, apiKey: 'k' }).listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/diagnose`, {
        method: 'POST', headers: { 'x-api-key': 'k' },
        body: JSON.stringify({ ticketNumber: '1', description: 'x', module: 'nope' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('real-data findings', () => {
  const closed = (n: string, subject: string, resolution: string) =>
    ({ id: n, ticketNumber: n, subject, description: '', statusType: 'Closed', status: 'Closed', resolution });
  const src = (pool: ReturnType<typeof closed>[]): TicketSource => ({ getByNumber: async () => null, search: async () => pool });

  it('shows no outcome when the resolution is filler like "na" or "done"', async () => {
    const { findSimilar } = await import('../src/ascend-agent/similar');
    const out = await findSimilar(src([closed('1', 'Ascend EHR connection disconnected', 'na'), closed('2', 'Ascend EHR connection lost', 'Reconnected the Ascend login on the VM')]), { ticketNumber: '9', description: 'Ascend EHR connection disconnected' });
    expect(out.find((t) => t.number === '1')!.outcome).toBe('');
    expect(out.find((t) => t.number === '2')!.outcome).toContain('Reconnected');
  });

  it('ignores filler words and needs two shared keywords', async () => {
    const { findSimilar, keywords } = await import('../src/ascend-agent/similar');
    expect(keywords('Hello, I dont know how to reconnect it')).toEqual(['reconnect']);
    const out = await findSimilar(src([closed('1', 'Clifton terminal', 'x'.repeat(20))]), { ticketNumber: '9', description: 'terminal reconnect' });
    expect(out).toEqual([]);
  });

  it('reads the first inbound thread when the ticket description is empty', async () => {
    const calls: string[] = [];
    const fetchFn = (async (url: string) => {
      calls.push(url);
      const body = url.includes('oauth') ? { access_token: 't', expires_in: 3600 }
        : url.includes('/threads') ? { data: [{ direction: 'out', summary: 'agent reply' }, { direction: 'in', summary: '<p>EHR disconnected &amp; I cannot reconnect</p>' }] }
        : url.includes('/tickets/search') ? { data: [{ id: '55' }] }
        : { ticketNumber: '7', subject: 'S', description: null, status: 'Open' };
      return { ok: true, status: 200, json: async () => body } as Response;
    }) as unknown as typeof fetch;
    const t = await createZohoTicketSource({ orgId: '1', clientId: 'a', clientSecret: 'b', refreshToken: 'c' }, fetchFn).getByNumber('7');
    expect(t!.description).toBe('EHR disconnected & I cannot reconnect');
    expect(calls.some((u) => u.includes('/tickets/55/threads'))).toBe(true);
  });
});
