-- When an automatic refund claimed a payment, so one that never finished can be handed to staff.
ALTER TABLE "Payment" ADD COLUMN "refundClaimedAt" TIMESTAMP(3);
