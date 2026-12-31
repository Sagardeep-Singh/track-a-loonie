import { auth } from '@/lib/auth/auth';

/** Tells an app connecting to /api/mcp where to sign in. Has to live at the site root. */
export const GET = (request: Request): Promise<Response> => auth.handler(request);
