import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth/auth';
import { clientIpFromHeaders } from '@/lib/http/clientIp';
import { checkRateLimit, RateLimitedError } from '@/lib/services/rateLimit';

// Starting an app connection makes the server fetch the app's metadata, so it's
// limited by IP: that request comes from the user's own browser. The token
// endpoint isn't, because all of Claude's users share one address range.
const AUTHORIZE_PATH = '/api/auth/oauth2/authorize';
const AUTHORIZE_LIMIT = 60;
const AUTHORIZE_WINDOW_MS = 15 * 60 * 1000;
const rateLimitDisabled = process.env.E2E_DISABLE_RATE_LIMIT === '1';

type Handler = (request: Request) => Promise<Response>;

const limitAuthorize =
  (handle: Handler): Handler =>
  async (request) => {
    if (!rateLimitDisabled && new URL(request.url).pathname === AUTHORIZE_PATH) {
      const ip = clientIpFromHeaders(request.headers);
      try {
        await checkRateLimit('oauth-authorize:ip', ip, AUTHORIZE_LIMIT, AUTHORIZE_WINDOW_MS);
      } catch (error) {
        if (error instanceof RateLimitedError) {
          return new Response('Too many attempts. Try again in a few minutes.', { status: 429 });
        }
        throw error;
      }
    }
    return handle(request);
  };

const handlers = toNextJsHandler(auth);

export const GET = limitAuthorize(handlers.GET);
export const POST = limitAuthorize(handlers.POST);
