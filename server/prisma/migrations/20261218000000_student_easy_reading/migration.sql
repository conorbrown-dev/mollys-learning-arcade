-- Each student chooses easy reading (clear font, spacing, read-along) and the reading ruler inside it.
ALTER TABLE "Student" ADD COLUMN "easyReading" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Student" ADD COLUMN "readingRuler" BOOLEAN NOT NULL DEFAULT false;
