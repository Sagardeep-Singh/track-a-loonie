import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { previewYearlySwitch, switchToYearly } from '@/lib/services/billing';
import { ServiceValidationError } from '@/lib/services/common';

/** What moving to yearly billing would charge right now. */
export const GET = async (): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  try {
    return NextResponse.json(await previewYearlySwitch(userId));
  } catch (error) {
    if (error instanceof ServiceValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
};

export const POST = async (): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  try {
    await switchToYearly(userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof ServiceValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
};
