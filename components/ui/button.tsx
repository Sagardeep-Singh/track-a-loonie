import type { ButtonHTMLAttributes, ComponentProps } from 'react';
import Link from 'next/link';
import { Loader2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'danger';

type ButtonStyle = { variant?: ButtonVariant; icon?: LucideIcon };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & ButtonStyle & { loading?: boolean };

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-iris text-paper-raised hover:opacity-90',
  // only on the lake panels, where the accent would disappear
  gold: 'bg-gold text-gold-ink hover:opacity-90',
  secondary: 'border border-line bg-paper-raised text-ink hover:border-iris',
  ghost: 'text-ink-muted hover:text-ink',
  danger: 'border border-rose/40 text-rose hover:bg-rose-soft',
};

const buttonClass = (variant: ButtonVariant, hasLabel: boolean, className?: string): string =>
  cn(
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-9',
    hasLabel ? 'gap-2' : undefined,
    variantClasses[variant],
    className,
  );

export const Button = ({
  variant = 'primary',
  icon: Icon,
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps): React.ReactElement => (
  <button
    className={buttonClass(variant, Boolean(children), className)}
    disabled={disabled || loading}
    {...props}
  >
    {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={16} /> : null}
    {children}
  </button>
);

/** A link that looks like a `Button`, for actions that navigate. */
export const ButtonLink = ({
  variant = 'primary',
  icon: Icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & ButtonStyle): React.ReactElement => (
  <Link className={buttonClass(variant, Boolean(children), className)} {...props}>
    {Icon && <Icon size={16} />}
    {children}
  </Link>
);
