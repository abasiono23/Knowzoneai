-- The teacher-class tables (20261126120000_teacher_classes) were created without row-level security,
-- so Supabase's public Data API could read and change them with the publishable key. Like every other
-- table, they are reached only through the server (Prisma connects as the owner and isn't affected):
-- RLS on, no policies, so the anon and authenticated roles see nothing.
ALTER TABLE "TeachClass" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClassMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClassAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssignmentSubmission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClassAnnouncement" ENABLE ROW LEVEL SECURITY;
