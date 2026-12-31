# Runbook: connector signing keys after rotating `BETTER_AUTH_SECRET`

The Claude connector signs its access tokens with keys stored in the `Jwks` table. Their private
halves are encrypted with `BETTER_AUTH_SECRET`, so changing that secret makes them unreadable and
every connection fails until they are replaced.

After deploying the new secret:

1. Remove the old keys. A new pair is created the next time an app connects.

   ```sql
   DELETE FROM "Jwks";
   ```

2. If the old secret leaked, disconnect every app too:

   ```sql
   DELETE FROM "OauthAccessToken";
   DELETE FROM "OauthRefreshToken";
   DELETE FROM "OauthConsent";
   ```

   Users then connect Claude again from its connector settings. Without this step Claude gets a new
   token by itself within 15 minutes.

No budget data is affected. The new secret also signs everyone out and makes stored Google tokens
unreadable, which only means signing in again.
