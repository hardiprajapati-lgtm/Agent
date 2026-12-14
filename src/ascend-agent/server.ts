import { createServer, type IncomingMessage, type Server } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { anthropicLlm, createAgent } from './agent';
import { MODULE_IDS, type AditModule } from './knowledge';
import { createZohoTicketSource, zohoFromEnv } from './zoho';

type Agent = ReturnType<typeof createAgent>;

const MAX_BODY = 20_000;
const TICKET_RE = /^[A-Za-z0-9-]{1,20}$/;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too_large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createApp(opts: { agent: Agent; apiKey: string; allowedOrigin?: string }): Server {
  return createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        ...(opts.allowedOrigin && {
          'Access-Control-Allow-Origin': opts.allowedOrigin,
          'Access-Control-Allow-Headers': 'content-type,x-api-key',
          'Access-Control-Allow-Methods': 'POST,OPTIONS',
        }),
      });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') return send(204, {});
    if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
    const route = req.url === '/api/diagnose' ? 'diagnose' : req.url === '/api/similar' ? 'similar' : null;
    if (req.method !== 'POST' || !route) return send(404, { error: 'not_found' });
    if (!safeEqual(String(req.headers['x-api-key'] ?? ''), opts.apiKey)) return send(401, { error: 'unauthorized' });

    try {
      const body = JSON.parse(await readBody(req)) as { ticketNumber?: unknown; description?: unknown; module?: unknown };
      const ticketNumber = typeof body.ticketNumber === 'string' ? body.ticketNumber.trim().replace(/^#/, '') : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const module = body.module === undefined ? undefined : MODULE_IDS.find((m) => m === body.module);
      if (body.module !== undefined && !module) return send(400, { error: 'invalid_module' });
      if (!TICKET_RE.test(ticketNumber)) return send(400, { error: 'invalid_ticket_number' });
      if (!description || description.length > 5000) return send(400, { error: 'invalid_description' });
      if (route === 'similar') return send(200, { similar: await opts.agent.similar({ ticketNumber, description }) });
      return send(200, await opts.agent.diagnose({ ticketNumber, description, module: module as AditModule | undefined }));
    } catch (e) {
      if (e instanceof SyntaxError) return send(400, { error: 'invalid_json' });
      if (e instanceof Error && e.message === 'too_large') return send(413, { error: 'too_large' });
      console.error('request failed:', e instanceof Error ? e.message : e);
      return send(500, { error: 'diagnosis_failed' });
    }
  });
}

/** Entry point: `npm start`. */
if (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js')) {
  const apiKey = process.env.AGENT_API_KEY;
  if (!apiKey) throw new Error('Missing env var AGENT_API_KEY');
  const agent = createAgent({
    tickets: createZohoTicketSource(zohoFromEnv()),
    llm: anthropicLlm(),
  });
  const port = Number(process.env.PORT ?? 3000);
  createApp({ agent, apiKey, allowedOrigin: process.env.ALLOWED_ORIGIN }).listen(port, () =>
    console.log(`Ascend issue agent listening on :${port}`),
  );
}
