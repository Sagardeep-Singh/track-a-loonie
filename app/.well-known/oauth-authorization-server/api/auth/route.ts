import { auth } from '@/lib/auth/auth';

/** The sign-in server's own metadata, at the root path its issuer (`/api/auth`) maps to. */
export const GET = (request: Request): Promise<Response> => auth.handler(request);
