// 'mock' = in-memory sample data (default). 'live' = call the sandbox through a
// backend proxy at `proxyBase`; the proxy signs the RSA JWT and holds the key.
// Never put the client secret / private key in this app.
export const athenaConfig = {
  mode: 'mock' as 'mock' | 'live',
  proxyBase: '/athena-api',
  practiceid: '195900',
};
