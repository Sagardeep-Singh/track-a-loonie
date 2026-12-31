import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { subscriptionUpdateSchema } from '@/lib/validators/billing';
import { setCancelAtPeriodEnd } from '@/lib/services/billing';
import { ServiceValidationError } from '@/lib/services/common';

export const PATCH = async (request: Request): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  const parsed = subscriptionUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  try {
    await setCancelAtPeriodEnd(userId, parsed.data.cancelAtPeriodEnd);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof ServiceValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
};
