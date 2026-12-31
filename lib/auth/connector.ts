import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { appBaseUrl } from '@/lib/http/appUrl';

/** The Claude connector's OAuth settings. See docs/feature-plans/claude-connector.md. */

export const READ_SCOPE = 'budget:read';
/** Everything Claude can ask for. `offline_access` keeps it signed in between chats. */
export const CONNECTOR_SCOPES = ['offline_access', READ_SCOPE] as const;

/** The connector URL users paste into Claude. Tokens are only valid for exactly this address. */
export const connectorResource = (): string => `${appBaseUrl()}/api/mcp`;

const ALLOWED_CLIENT_HOSTS = ['claude.ai', 'claude.com'];

/** Only Claude can connect for now; another agent is one more host here. */
export const isAllowedClientUrl = (clientIdUrl: string): boolean => {
  const url = URL.canParse(clientIdUrl) ? new URL(clientIdUrl) : null;
  return url?.protocol === 'https:' && ALLOWED_CLIENT_HOSTS.includes(url.host);
};

// Test-only: e2e serves Claude's client metadata from a local fixture.
// Server-only env var, never request input, and ignored in production.
const metadataFixtureUrl =
  process.env.VERCEL_ENV === 'production' ? undefined : process.env.E2E_CLIENT_METADATA_URL;

/** Reads a client's metadata; the library's fetch refuses private addresses and redirects. */
export const fetchClientMetadata: typeof fetchClientMetadataResource = (input, init) =>
  metadataFixtureUrl ? fetch(metadataFixtureUrl, init) : fetchClientMetadataResource(input, init);
