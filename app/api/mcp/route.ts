import { requireMcpAuth } from '@better-auth/mcp';
import { auth } from '@/lib/auth/auth';
import { connectorResource, READ_SCOPE } from '@/lib/auth/connector';
import { handleMcpRequest } from '@/lib/mcp/server';

export const maxDuration = 60;

/** The Claude connector. Only a token issued for this exact address gets past `requireMcpAuth`. */
export const POST = requireMcpAuth(
  auth,
  (request, claims) =>
    handleMcpRequest(request, {
      userId: String(claims.sub),
      clientId: String(claims.client_id ?? claims.azp),
    }),
  { resource: connectorResource(), requiredScopes: [READ_SCOPE] },
);
