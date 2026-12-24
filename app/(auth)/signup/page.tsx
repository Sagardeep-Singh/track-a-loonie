import Link from 'next/link';
import { SignUpForm } from '@/components/auth/signup-form';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { AuthAside } from '@/components/auth/auth-aside';
import { LegalAgreement } from '@/components/legal/legal-agreement';
import { nextQuery } from '@/lib/auth/return-to';

// Forced dynamic so `googleConfigured` is read per-request, not baked into a
// static build — otherwise adding AUTH_GOOGLE_ID/SECRET later would need a
// rebuild for the button to appear.
export const dynamic = 'force-dynamic';

const SignUpPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}): Promise<React.ReactElement> => {
  const { next: rawNext } = await searchParams;
  const next = nextQuery(rawNext) ? rawNext : undefined;
  const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <>
      <AuthAside />
      <div className="flex flex-col px-6 py-8 lg:items-center lg:justify-center lg:p-14">
        <div className="w-full lg:max-w-[360px] lg:animate-[fade-up_0.3s_ease-out]">
          <h2 className="font-display text-2xl">Create your account</h2>
          <p className="text-ink-muted mt-2 mb-6.5 text-sm">Free, and it takes a minute.</p>
          <SignUpForm next={next} />
          {googleConfigured && (
            <>
              <div className="text-ink-muted my-5 flex items-center gap-3 text-xs">
                <span className="bg-line h-px flex-1" />
                or
                <span className="bg-line h-px flex-1" />
              </div>
              <GoogleSignInButton label="Continue with Google" next={next} />
            </>
          )}
          <LegalAgreement action="creating an account" className="mt-4 text-center" />
          <p className="text-ink-muted mt-6 text-center text-sm">
            Already have an account?{' '}
            <Link href={`/login${nextQuery(next)}`} className="text-iris font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </>
  );
};

export default SignUpPage;
