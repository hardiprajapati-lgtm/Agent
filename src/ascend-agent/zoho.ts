/** Read-only Zoho Desk client. Only GET requests; never writes to tickets. */

export interface Ticket {
  ticketNumber: string;
  subject: string;
  description: string;
  status?: string;
}

export interface Candidate extends Ticket {
  id: string;
  /** Zoho's status category: "Open", "On Hold" or "Closed". Custom status names vary by portal. */
  statusType?: string;
  /** Zoho's native Resolution field. */
  resolution?: string;
}

export interface TicketSource {
  getByNumber(ticketNumber: string): Promise<Ticket | null>;
  /** Keyword search over past tickets. */
  search(query: string, limit: number): Promise<Candidate[]>;
  /** Text of the latest comment on a ticket, or '' if none. */
  lastReply(ticketId: string): Promise<string>;
}

export interface ZohoConfig {
  orgId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  /** e.g. https://desk.zoho.com (region specific) */
  deskBase?: string;
  /** e.g. https://accounts.zoho.com */
  accountsBase?: string;
}

/** Zoho returns HTML in text fields. */
function plain(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#?\w+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function zohoFromEnv(env = process.env): ZohoConfig {
  const need = (k: string) => {
    const v = env[k];
    if (!v) throw new Error(`Missing env var ${k}`);
    return v;
  };
  return {
    orgId: need('ZOHO_DESK_ORG_ID'),
    clientId: need('ZOHO_CLIENT_ID'),
    clientSecret: need('ZOHO_CLIENT_SECRET'),
    refreshToken: need('ZOHO_REFRESH_TOKEN'),
    deskBase: env.ZOHO_DESK_BASE,
    accountsBase: env.ZOHO_ACCOUNTS_BASE,
  };
}

export function createZohoTicketSource(cfg: ZohoConfig, fetchFn: typeof fetch = fetch): TicketSource {
  const desk = cfg.deskBase ?? 'https://desk.zoho.com';
  const accounts = cfg.accountsBase ?? 'https://accounts.zoho.com';
  let token: { value: string; expires: number } | undefined;

  async function accessToken(): Promise<string> {
    if (token && token.expires > Date.now() + 60_000) return token.value;
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: cfg.refreshToken,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
    });
    const res = await fetchFn(`${accounts}/oauth/v2/token`, { method: 'POST', body });
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!res.ok || !json.access_token) throw new Error(`Zoho token refresh failed (${res.status})`);
    token = { value: json.access_token, expires: Date.now() + (json.expires_in ?? 3600) * 1000 };
    return token.value;
  }

  async function get<T>(path: string): Promise<T | null> {
    const res = await fetchFn(`${desk}/api/v1${path}`, {
      headers: { Authorization: `Zoho-oauthtoken ${await accessToken()}`, orgId: cfg.orgId },
    });
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) throw new Error(`Zoho Desk ${path} failed (${res.status})`);
    return (await res.json()) as T;
  }

  return {
    async search(query, limit) {
      // `_all` is Zoho's keyword search (3-100 chars). `fields` keeps responses small.
      const fields = 'ticketNumber,subject,description,status,statusType,resolution';
      const r = await get<{
        data?: Array<{ id: string; ticketNumber: string; subject?: string; description?: string; status?: string; statusType?: string; resolution?: string | null }>;
      }>(`/tickets/search?_all=${encodeURIComponent(query.slice(0, 100))}&limit=${Math.min(limit, 100)}&sortBy=-modifiedTime&fields=${fields}`);
      return (r?.data ?? []).map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject ?? '',
        description: plain(t.description ?? ''),
        status: t.status,
        statusType: t.statusType,
        resolution: plain(t.resolution ?? ''),
      }));
    },
    async lastReply(ticketId) {
      const r = await get<{ data?: Array<{ content?: string; commentedTime?: string }> }>(
        `/tickets/${encodeURIComponent(ticketId)}/comments?limit=1&sortBy=-commentedTime`,
      );
      const latest = [...(r?.data ?? [])].sort((a, b) => (b.commentedTime ?? '').localeCompare(a.commentedTime ?? ''))[0];
      return plain(latest?.content ?? '');
    },
    async getByNumber(ticketNumber) {
      const found = await get<{ data?: Array<{ id: string }> }>(
        `/tickets/search?ticketNumber=${encodeURIComponent(ticketNumber)}&limit=1`,
      );
      const id = found?.data?.[0]?.id;
      if (!id) return null;
      const t = await get<{ ticketNumber: string; subject?: string; description?: string; status?: string }>(
        `/tickets/${id}`,
      );
      if (!t) return null;
      return {
        ticketNumber: t.ticketNumber,
        subject: t.subject ?? '',
        description: t.description ?? '',
        status: t.status,
      };
    },
  };
}
