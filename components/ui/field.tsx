import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const fieldClass =
  'min-h-11 w-full rounded-control border border-control bg-paper-raised px-3 py-2 text-base text-ink focus:border-iris lg:min-h-10 lg:text-sm';

export const Label = ({
  children,
  htmlFor,
}: {
  children: React.ReactNode;
  htmlFor: string;
}): React.ReactElement => (
  <label htmlFor={htmlFor} className="text-ink mb-1.5 block text-sm font-medium">
    {children}
  </label>
);

export const Input = ({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>): React.ReactElement => (
  <input className={cn(fieldClass, className)} {...props} />
);

export const Select = ({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>): React.ReactElement => (
  <select className={cn(fieldClass, className)} {...props} />
);

/** What went wrong with a form or an action, in the one style used everywhere. */
export const FormError = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.ReactElement => (
  <p
    role="alert"
    className={cn('bg-rose-soft text-rose rounded-control px-3 py-2 text-sm', className)}
  >
    {children}
  </p>
);
