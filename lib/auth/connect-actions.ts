'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { APIError } from 'better-auth/api';
import { auth } from '@/lib/auth/auth';
import { nextQuery } from '@/lib/auth/return-to';
import { getServerAuthSession } from '@/lib/auth/session';
import { assertFeature } from '@/lib/services/entitlements';

const EXPIRED = 'This connection request expired. Start again from Claude.';

/**
 * Answers an app's request to connect, then sends the browser back to the app.
 * `oauthQuery` is the signed query Better Auth put on /connect; a changed or
 * expired one is refused there. The plan is checked here as well as on the
 * page, since a server action can be called without it.
 */
export const answerConnectionAction = async (
  oauthQuery: string,
  _prevState: string | undefined,
  formData: FormData,
): Promise<string | undefined> => {
  const accept = formData.get('answer') === 'connect';
  const session = await getServerAuthSession();
  if (!session) return EXPIRED;
  if (accept) await assertFeature(session.user.id, 'aiConnector');

  let url: string;
  try {
    ({ url } = await auth.api.oauth2Consent({
      body: { accept, oauth_query: oauthQuery },
      headers: await headers(),
    }));
  } catch (error) {
    if (error instanceof APIError) return EXPIRED;
    throw error;
  }
  redirect(url);
};

/** Signs out and comes back to the same request, to connect a different account. */
export const switchAccountAction = async (formData: FormData): Promise<void> => {
  await auth.api.signOut({ headers: await headers() });
  redirect(`/login${nextQuery(formData.get('next')?.toString())}`);
};
