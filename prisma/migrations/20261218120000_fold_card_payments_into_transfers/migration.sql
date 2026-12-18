-- A card payment is now just a transfer: carry every existing payment over
-- before the column goes, so its totals don't change on deploy.
UPDATE "Transaction" SET "isTransfer" = true WHERE "isPayment" = true;

-- AlterTable
ALTER TABLE "Transaction" DROP COLUMN "isPayment";
