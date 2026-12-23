-- Sessions are database rows now, and a password change or reset deletes them,
-- so the timestamp that revoked older JWTs is no longer read.
ALTER TABLE "User" DROP COLUMN "passwordChangedAt";
