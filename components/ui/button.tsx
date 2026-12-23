import type { ButtonHTMLAttributes, ComponentProps } from 'react';
import Link from 'next/link';
import { Loader2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'suggest' | 'danger';

type ButtonStyle = { variant?: ButtonVariant; icon?: LucideIcon };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & ButtonStyle & { loading?: boolean };

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-hover',
  secondary: 'border border-control text-ink hover:border-ink',
  ghost: 'text-ink hover:underline',
  // a category to apply with one tap
  suggest: 'border border-iris text-iris hover:bg-iris-soft',
  danger: 'border border-rose text-rose hover:bg-rose-soft',
};

const buttonClass = (variant: ButtonVariant, hasLabel: boolean, className?: string): string =>
  cn(
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-4 py-2 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10',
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
