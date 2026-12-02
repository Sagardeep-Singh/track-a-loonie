-- Accounts with no password were all created by a Google sign-in, and Google
-- verified the address. Those created before "emailVerified" existed
-- (20260924061651_add_email_verification, which didn't backfill) were left
-- null, which the Better Auth migration turned into false. Better Auth won't
-- link a Google sign-in to an unverified account, and these have no password
-- to sign in or reset with, so they'd be locked out.
UPDATE "User" u
SET "emailVerified" = true
WHERE u."emailVerified" = false
  AND NOT EXISTS (
    SELECT 1 FROM "AuthAccount" a
    WHERE a."userId" = u.id AND a."providerId" = 'credential'
  );
