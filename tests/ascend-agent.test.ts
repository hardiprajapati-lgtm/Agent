import { describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAgent, type Llm } from '../src/ascend-agent/agent';
import { redact } from '../src/ascend-agent/redact';
import { createApp } from '../src/ascend-agent/server';
import type { TicketSource } from '../src/ascend-agent/zoho';

const tickets = (t: Awaited<ReturnType<TicketSource['getByNumber']>>): TicketSource => ({ getByNumber: async () => t });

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
