-- Each student chooses whether the app reads text to them.
ALTER TABLE "Student" ADD COLUMN "readAloud" BOOLEAN NOT NULL DEFAULT true;
