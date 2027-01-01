import { cn } from '@/lib/cn';
import { legalUrls } from '@/lib/http/legal';

const LegalLink = ({ href, children }: { href: string; children: string }): React.ReactElement => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="hover:text-ink underline underline-offset-2"
  >
    {children}
  </a>
);

/** Says what the user agrees to by going ahead. Renders nothing until the URLs are set. */
export const LegalAgreement = ({
  action,
  className,
}: {
  /** completes "By …", e.g. "creating an account" */
  action: string;
  className?: string;
}): React.ReactElement | null => {
  const { termsUrl, privacyUrl } = legalUrls();
  if (!termsUrl && !privacyUrl) return null;
  return (
    <p className={cn('text-ink-muted text-xs', className)}>
      By {action}, you{' '}
      {termsUrl && (
        <>
          agree to the <LegalLink href={termsUrl}>Terms</LegalLink>
        </>
      )}
      {termsUrl && privacyUrl && ' and '}
      {privacyUrl && (
        <>
          confirm you&rsquo;ve read the <LegalLink href={privacyUrl}>Privacy page</LegalLink>
        </>
      )}
      .
    </p>
  );
};
