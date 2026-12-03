-- Safety and social fixes (December 2026 security review).

-- Study rooms are join-by-code or invite only. A school is free text anyone can type, so rooms that
-- were listed "for a school" become code-only like the rest.
UPDATE "StudyRoom" SET "visibility" = 'private', "school" = NULL WHERE "visibility" <> 'private' OR "school" IS NOT NULL;

-- Teachers say they teach when they sign up; staff mark the ones they have checked.
ALTER TABLE "User" ADD COLUMN "teacherVerified" BOOLEAN NOT NULL DEFAULT false;

-- Limits on class announcements (per day) and reminders (per assignment).
ALTER TABLE "TeachClass" ADD COLUMN "announcedDay" TEXT;
ALTER TABLE "TeachClass" ADD COLUMN "announcedCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClassAssignment" ADD COLUMN "remindedAt" TIMESTAMP(3);

-- People a room's host removed.
CREATE TABLE "StudyRoomBan" (
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyRoomBan_pkey" PRIMARY KEY ("roomId","userId")
);
CREATE INDEX "StudyRoomBan_userId_idx" ON "StudyRoomBan"("userId");
ALTER TABLE "StudyRoomBan" ADD CONSTRAINT "StudyRoomBan_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "StudyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudyRoomBan" ADD CONSTRAINT "StudyRoomBan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudyRoomBan" ENABLE ROW LEVEL SECURITY;

-- One report per learner per room message.
CREATE TABLE "StudyRoomMessageReport" (
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyRoomMessageReport_pkey" PRIMARY KEY ("messageId","userId")
);
CREATE INDEX "StudyRoomMessageReport_userId_createdAt_idx" ON "StudyRoomMessageReport"("userId", "createdAt");
ALTER TABLE "StudyRoomMessageReport" ADD CONSTRAINT "StudyRoomMessageReport_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "StudyRoomMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudyRoomMessageReport" ADD CONSTRAINT "StudyRoomMessageReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudyRoomMessageReport" ENABLE ROW LEVEL SECURITY;

-- One report per learner per reel comment.
CREATE TABLE "ReelCommentReport" (
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReelCommentReport_pkey" PRIMARY KEY ("commentId","userId")
);
CREATE INDEX "ReelCommentReport_userId_createdAt_idx" ON "ReelCommentReport"("userId", "createdAt");
ALTER TABLE "ReelCommentReport" ADD CONSTRAINT "ReelCommentReport_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "ReelComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReelCommentReport" ADD CONSTRAINT "ReelCommentReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReelCommentReport" ENABLE ROW LEVEL SECURITY;

-- Knowzone World rewards already paid (a level once, a daily quest once a day, a weekly one once a week).
CREATE TABLE "RewardClaim" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardClaim_pkey" PRIMARY KEY ("userId","key")
);
ALTER TABLE "RewardClaim" ADD CONSTRAINT "RewardClaim_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RewardClaim" ENABLE ROW LEVEL SECURITY;
