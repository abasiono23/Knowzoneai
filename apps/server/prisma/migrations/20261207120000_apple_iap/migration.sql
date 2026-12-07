-- Apple In-App Purchase for the iOS app. Flutterwave stays for the web and Google Play for Android;
-- all three feed the same plan. Subscription.provider now also takes 'apple_app_store', and a Payment's
-- provider 'apple_app_store' (its reference/providerRef is Apple's transaction id).

-- CreateTable
CREATE TABLE "ApplePurchase" (
    "originalTransactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "latestTransactionId" TEXT,
    "environment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplePurchase_pkey" PRIMARY KEY ("originalTransactionId")
);

-- CreateIndex
CREATE INDEX "ApplePurchase_userId_idx" ON "ApplePurchase"("userId");

-- AddForeignKey
ALTER TABLE "ApplePurchase" ADD CONSTRAINT "ApplePurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the server (which bypasses RLS) reads this table.
ALTER TABLE "ApplePurchase" ENABLE ROW LEVEL SECURITY;
