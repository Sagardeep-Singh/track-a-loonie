import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { ServiceValidationError } from '@/lib/services/common';
import { disconnectApp } from '@/lib/services/connectedApps';

export const DELETE = async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  const { id } = await params;
  try {
    await disconnectApp(userId, id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof ServiceValidationError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    throw error;
  }
};
