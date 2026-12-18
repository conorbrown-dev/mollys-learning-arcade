-- Paid voice recordings (ElevenLabs), cached by voice, model and text so the same words are only paid for once.
CREATE TABLE "TtsClip" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "voiceId" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "characters" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "audio" BYTEA NOT NULL,
    "wordStarts" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TtsClip_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "TtsClip_createdAt_idx" ON "TtsClip"("createdAt");
