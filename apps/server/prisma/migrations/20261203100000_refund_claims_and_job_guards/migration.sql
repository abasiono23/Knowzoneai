-- Refunds: what a payment granted (taken back on refund) and why a payment failed (a payment that was
-- only given up on, not refused, is honoured if the money arrives late).
ALTER TABLE "Payment" ADD COLUMN "failedBy" TEXT;
ALTER TABLE "Payment" ADD COLUMN "creditsGranted" INTEGER;

-- Payments given up on before this was recorded.
UPDATE "Payment" SET "failedBy" = 'stale' WHERE "status" = 'failed' AND "failureReason" = 'The payment wasn’t completed.';
UPDATE "Payment" SET "failedBy" = 'provider' WHERE "status" = 'failed' AND "failureReason" = 'The payment didn’t go through. Nothing was charged.';

-- Videos and study packs: whether the making job has started spending, so deleting one mid-way
-- returns its credits only when nothing has been spent yet.
ALTER TABLE "Video" ADD COLUMN "spendStarted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Material" ADD COLUMN "spendStarted" BOOLEAN NOT NULL DEFAULT false;
