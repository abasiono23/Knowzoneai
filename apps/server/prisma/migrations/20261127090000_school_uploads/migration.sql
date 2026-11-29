-- CreateTable
CREATE TABLE "SchoolUpload" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "rightsAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'live',
    "heldFor" TEXT,
    "reports" INTEGER NOT NULL DEFAULT 0,
    "removedBy" TEXT,
    "removedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolUploadReport" (
    "id" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolUploadReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SchoolUpload_token_key" ON "SchoolUpload"("token");

-- CreateIndex
CREATE INDEX "SchoolUpload_schoolId_courseCode_status_createdAt_idx" ON "SchoolUpload"("schoolId", "courseCode", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolUpload_status_reports_idx" ON "SchoolUpload"("status", "reports");

-- CreateIndex
CREATE INDEX "SchoolUpload_userId_createdAt_idx" ON "SchoolUpload"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolUploadReport_uploadId_userId_key" ON "SchoolUploadReport"("uploadId", "userId");

-- CreateIndex
CREATE INDEX "SchoolUploadReport_userId_createdAt_idx" ON "SchoolUploadReport"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "SchoolUpload" ADD CONSTRAINT "SchoolUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolUploadReport" ADD CONSTRAINT "SchoolUploadReport_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "SchoolUpload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolUploadReport" ADD CONSTRAINT "SchoolUploadReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the server (which bypasses RLS) reads these tables.
ALTER TABLE "SchoolUpload" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchoolUploadReport" ENABLE ROW LEVEL SECURITY;
