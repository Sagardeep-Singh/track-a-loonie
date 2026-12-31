/**
 * Test-only stand-in for Claude's side of connecting an app: the client
 * metadata the Next.js server reads (`E2E_CLIENT_METADATA_URL`), and the page
 * the browser is sent back to with an authorization code.
 *
 * Run standalone: `npx tsx tests/e2e/fixtures/claude-client-server.ts`
 */
import { createServer } from 'node:http';

const PORT = Number(process.env.CLAUDE_FIXTURE_PORT ?? 4597);

export const CLIENT_ID = 'https://claude.ai/e2e/client.json';
export const REDIRECT_URI = `http://localhost:${PORT}/callback`;

if (process.argv[1]?.endsWith('claude-client-server.ts')) {
  createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', REDIRECT_URI);
    if (pathname === '/client.json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          client_id: CLIENT_ID,
          client_name: 'Claude',
          redirect_uris: [REDIRECT_URI],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
        }),
      );
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<h1>Back in Claude</h1>');
  }).listen(PORT, () => {
    console.log(`Claude client fixture listening on ${PORT}`);
  });
}
