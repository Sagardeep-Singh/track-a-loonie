import { LogoMark } from '@/components/ui/logo-mark';
import { Ring, RingAmount } from '@/components/ui/ring';

/** The brand panel beside the signed-out forms. `compact` is one line on phones,
 * for pages where the form is the only thing that matters. */
export const AuthAside = ({ compact = false }: { compact?: boolean }): React.ReactElement => (
  <div className="bg-paper-raised rounded-card mx-5 mt-5 flex flex-col justify-between p-6 lg:mx-0 lg:mt-0 lg:rounded-none lg:p-14">
    <div className="font-display flex items-center gap-2.5 text-[22px] leading-[26px]">
      <LogoMark size={30} />
      trackaloonie
    </div>
    <div className={compact ? 'hidden lg:block' : undefined}>
      {/* an example, so it stays out of the page's text */}
      <div aria-hidden="true" className="mb-8 hidden lg:block">
        <Ring share={0.56} size={228}>
          <RingAmount amount="$840" label="left to spend" />
        </Ring>
      </div>
      <h1 className="font-display mt-[18px] max-w-[440px] text-2xl leading-[1.15] tracking-[-0.015em] lg:mt-0 lg:text-[40px]">
        Know what&rsquo;s left, not just what&rsquo;s gone.
      </h1>
      <p className="text-ink-muted mt-2.5 max-w-[420px] text-sm leading-snug lg:mt-3.5 lg:text-base">
        Import a statement, confirm a few categories, and see what you can still spend this month.
      </p>
    </div>
    <div className="text-ink-muted mt-6 hidden text-xs lg:block">
      Your data stays in your account. No bank credentials are stored.
    </div>
  </div>
);
