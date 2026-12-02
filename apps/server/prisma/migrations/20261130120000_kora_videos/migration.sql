-- Videos made as Lessons with Kora: the Kora player plays them from a lesson.json kept in VideoFile.
-- Videos made before this stay "scenes" and play as they always did.
ALTER TABLE "Video" ADD COLUMN "format" TEXT NOT NULL DEFAULT 'scenes';
ALTER TABLE "Video" ADD COLUMN "koraLesson" TEXT;
