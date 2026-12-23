import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { createStarterPlan } from '@/lib/services/onboarding';
import { createStarterPlanSchema } from '@/lib/validators/onboarding';

export const POST = async (request: Request): Promise<NextResponse> => {
  const userId = await requireUserId();
  if (userId instanceof NextResponse) {
    return userId;
  }

  const parsed = createStarterPlanSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  return NextResponse.json(await createStarterPlan(userId, parsed.data), { status: 201 });
};
