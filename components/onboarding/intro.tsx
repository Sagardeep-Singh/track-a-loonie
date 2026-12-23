'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { FirstRunSetup } from '@/components/onboarding/first-run-setup';
import { Button } from '@/components/ui/button';
import { Ring, RingAmount } from '@/components/ui/ring';
import { FormError } from '@/components/ui/field';
import { MoneyInput } from '@/components/ui/money-input';
import { postJSON } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatAmount } from '@/lib/format';
import {
  PLAN_STEP,
  STARTER_BILLS,
  suggestEveryday,
  sumPlan,
  type PlanLine,
} from '@/lib/onboarding/plan';

type Bill = { name: string; on: boolean; amount: string };

const STEP_COUNT = 3;

const PLAIN_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control px-3 text-sm font-semibold hover:underline disabled:opacity-50';

const StepButton = ({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): React.ReactElement => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="border-control rounded-control hover:border-ink flex size-11 shrink-0 cursor-pointer items-center justify-center border disabled:cursor-not-allowed disabled:opacity-40"
  >
    {children}
  </button>
);

/**
 * A new user's first look at Overview: what comes in, what's already spoken
 * for, and a first plan for the rest. Take-home pay only does the arithmetic
 * and is never sent anywhere; finishing saves the categories and budgets.
 */
export const Intro = ({ month }: { month: number }): React.ReactElement => {
  const router = useRouter();
  const [skipped, setSkipped] = useState(false);
  const [step, setStep] = useState(1);
  const [income, setIncome] = useState('');
  const [bills, setBills] = useState<Bill[]>(
    STARTER_BILLS.map((b) => ({ name: b.name, on: false, amount: String(b.amount) })),
  );
  const [everyday, setEveryday] = useState<PlanLine[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);

  // each step replaces the last, so send the keyboard and screen readers to it
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  if (skipped) return <FirstRunSetup hasAccount={false} hasCategories={false} />;

  const pay = Number(income) || 0;
  const billLines = bills
    .filter((b) => b.on && Number(b.amount) > 0)
    .map((b) => ({ name: b.name, amount: Number(b.amount) }));
  const afterBills = pay - sumPlan(billLines);
  const left = step === 3 ? afterBills - sumPlan(everyday) : afterBills;
  const share = pay > 0 ? (pay - left) / pay : 0;
  const planLines = [...billLines, ...everyday.filter((line) => line.amount > 0)];

  const goToPlan = (): void => {
    setEveryday(suggestEveryday(afterBills));
    setStep(3);
  };

  const changeLine = (name: string, by: number): void =>
    setEveryday((lines) =>
      lines.map((line) =>
        line.name === name ? { ...line, amount: Math.max(line.amount + by, 0) } : line,
      ),
    );

  const finish = async (): Promise<void> => {
    setPending(true);
    setError(null);
    const res = await postJSON('/api/onboarding/plan', {
      month,
      budgets: planLines.map((line) => ({ name: line.name, limitAmount: line.amount })),
    });
    setPending(false);
    if (!res.ok) {
      setError('Could not save your plan. Try again.');
      return;
    }
    router.refresh();
  };

  const heading = [
    'What do you take home in a month?',
    'What’s already spoken for?',
    'Here’s a plan to start from',
  ][step - 1];

  const summary =
    left < 0
      ? `${formatAmount(-left)} more than you take home`
      : step === 3 && left === 0
        ? 'Every dollar has a job.'
        : step === 3
          ? `${formatAmount(left)} left to place`
          : `${formatAmount(left)} left`;

  return (
    <section
      aria-labelledby="intro-title"
      data-testid="intro"
      className="bg-paper-raised rounded-card mt-5 p-5 lg:mt-6.5 lg:p-10"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-ink-muted text-sm">
          Step {step} of {STEP_COUNT}
        </p>
        <button
          type="button"
          onClick={() => setSkipped(true)}
          className={cn(PLAIN_BUTTON, '-mr-3')}
        >
          Skip
        </button>
      </div>

      <div className="mt-2 grid items-center gap-6 lg:grid-cols-[1fr_auto] lg:gap-14">
        <div className="order-2 min-w-0 lg:order-1">
          <h2
            id="intro-title"
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[25px] leading-[29px] tracking-[-0.01em] text-balance outline-none lg:text-[36px] lg:leading-10"
          >
            {heading}
          </h2>

          {step === 1 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pay > 0) setStep(2);
              }}
            >
              <p className="text-ink-muted mt-3 max-w-lg text-base">
                A rough number is fine. We never ask for your bank login, and this only does the
                math on this page.
              </p>
              <label htmlFor="intro-income" className="mt-6 block text-sm font-medium">
                Take-home pay a month
              </label>
              <div className="mt-1.5 flex max-w-sm gap-2.5">
                <MoneyInput
                  id="intro-income"
                  value={income}
                  onValueChange={setIncome}
                  placeholder="4,000"
                  required
                />
                <Button type="submit" disabled={pay <= 0}>
                  Next
                </Button>
              </div>
            </form>
          )}

          {step === 2 && (
            <>
              <p className="text-ink-muted mt-3 max-w-lg text-base">
                Turn on the bills you pay every month and fix the amounts. You can add more later.
              </p>
              <ul className="divide-line border-line mt-5 max-w-lg divide-y border-y">
                {bills.map((bill, index) => {
                  const update = (change: Partial<Bill>): void =>
                    setBills((all) => all.map((b, i) => (i === index ? { ...b, ...change } : b)));
                  return (
                    <li key={bill.name} className="flex min-h-16 items-center gap-3 py-2">
                      <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 font-medium">
                        <input
                          type="checkbox"
                          checked={bill.on}
                          onChange={(e) => update({ on: e.target.checked })}
                          className="accent-ink size-5"
                        />
                        {bill.name}
                      </label>
                      <div className={cn('w-32', !bill.on && 'opacity-50')}>
                        <MoneyInput
                          aria-label={`${bill.name} a month`}
                          value={bill.amount}
                          disabled={!bill.on}
                          onValueChange={(amount) => update({ amount })}
                          className="text-right"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-6 flex items-center gap-2">
                <Button type="button" onClick={goToPlan}>
                  See my plan
                </Button>
                <button type="button" onClick={() => setStep(1)} className={PLAIN_BUTTON}>
                  <ArrowLeft size={16} /> Back
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <p className="text-ink-muted mt-3 max-w-lg text-base">
                These become this month&rsquo;s budgets. Move them around until they look like you.
              </p>
              <ul className="divide-line border-line mt-5 max-w-lg divide-y border-y">
                {billLines.map((line) => (
                  <li key={line.name} className="flex min-h-12 items-center justify-between gap-3">
                    <span className="font-medium">{line.name}</span>
                    <span className="font-money">{formatAmount(line.amount)}</span>
                  </li>
                ))}
                {everyday.map((line) => (
                  <li key={line.name} className="flex min-h-15 items-center gap-2.5">
                    <span className="flex-1 font-medium">{line.name}</span>
                    <StepButton
                      label={`Less for ${line.name}`}
                      disabled={line.amount === 0}
                      onClick={() => changeLine(line.name, -PLAN_STEP)}
                    >
                      <Minus size={16} />
                    </StepButton>
                    <span className="font-money w-16 text-center" aria-live="polite">
                      {formatAmount(line.amount)}
                    </span>
                    <StepButton
                      label={`More for ${line.name}`}
                      onClick={() => changeLine(line.name, PLAN_STEP)}
                    >
                      <Plus size={16} />
                    </StepButton>
                  </li>
                ))}
              </ul>
              {error && <FormError className="mt-4 max-w-lg">{error}</FormError>}
              <div className="mt-6 flex items-center gap-2">
                <Button
                  type="button"

                  loading={pending}
                  disabled={planLines.length === 0}
                  onClick={() => void finish()}
                >
                  Start with this plan
                </Button>
                <button type="button" onClick={() => setStep(2)} className={PLAIN_BUTTON}>
                  <ArrowLeft size={16} /> Back
                </button>
              </div>
            </>
          )}
        </div>

        <div className="order-1 flex items-center gap-4 lg:order-2 lg:w-60 lg:flex-col lg:text-center">
          <Ring share={share} status={left < 0 ? 'over' : 'fine'} size={88} className="lg:hidden" />
          <Ring
            share={share}
            status={left < 0 ? 'over' : 'fine'}
            size={228}
            className="max-lg:hidden"
          >
            {pay > 0 && (
              <RingAmount
                amount={formatAmount(Math.trunc(Math.abs(left)))}
                label={left < 0 ? 'too much' : step === 3 ? 'left to place' : 'left'}
              />
            )}
          </Ring>
          <p className="font-display text-section" aria-live="polite">
            {pay > 0 ? summary : 'Your month, in one ring'}
          </p>
        </div>
      </div>
    </section>
  );
};
