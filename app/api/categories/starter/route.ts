import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { addStarterCategories } from '@/lib/services/defaults';

export const POST = async (): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  return NextResponse.json(await addStarterCategories(userId), { status: 201 });
};
