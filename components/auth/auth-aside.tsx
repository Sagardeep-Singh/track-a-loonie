import { Coin } from '@/components/ui/coin';
import { LogoMark } from '@/components/ui/logo-mark';
import { cn } from '@/lib/cn';

/** The brand panel beside the signed-out forms. `compact` is one line on phones,
 * for pages where the form is the only thing that matters. */
export const AuthAside = ({ compact = false }: { compact?: boolean }): React.ReactElement => (
  <div className="bg-lake mx-5 mt-5 flex flex-col justify-between rounded-2xl p-6 text-white lg:mx-0 lg:mt-0 lg:rounded-none lg:p-14">
    <div className="font-display flex items-center gap-2.5 text-xl font-semibold">
      <LogoMark size={30} />
      trackaloonie
    </div>
    <div className={compact ? 'hidden lg:block' : undefined}>
      <Coin
        level={0.56}
        days={{ total: 30, gone: 13 }}
        size={210}
        className="mb-8 hidden lg:block"
      />
      <h1
        className={cn(
          'font-display mt-[18px] max-w-[440px] text-2xl leading-[1.15] font-bold tracking-[-0.02em] lg:mt-0 lg:text-[40px]',
        )}
      >
        Know what&rsquo;s left, not just what&rsquo;s gone.
      </h1>
      <p className="text-lake-muted mt-2.5 max-w-[420px] text-sm leading-snug lg:mt-3.5 lg:text-base">
        Import a statement, confirm a few categories, and see what you can still spend this month.
      </p>
    </div>
    <div className="text-lake-muted mt-6 hidden text-xs lg:block">
      Your data stays in your account. No bank credentials are stored.
    </div>
  </div>
);
