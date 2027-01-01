CREATE TYPE "ApplicationStatus" AS ENUM ('SAVED','APPLIED','INTERVIEWING','OFFER','REJECTED','WITHDRAWN');

CREATE TABLE "User" (
    "id" UUID PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "User_email_key" ON "User" ("email");

CREATE TABLE "Application" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "company" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SAVED',
    "appliedOn" DATE,
    "jobDescription" TEXT,
    "descriptionRevision" BIGINT NOT NULL DEFAULT 0 CHECK ("descriptionRevision" >= 0),
    "analysisLeaseToken" UUID,
    "analysisLeaseExpiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (("analysisLeaseToken" IS NULL) = ("analysisLeaseExpiresAt" IS NULL))
);
CREATE INDEX "Application_userId_createdAt_id_idx" ON "Application" ("userId","createdAt","id");
CREATE INDEX "Application_userId_status_idx" ON "Application" ("userId","status");

CREATE TABLE "Skill" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Skill_userId_normalizedName_key" ON "Skill" ("userId","normalizedName");

CREATE TABLE "JobAnalysis" (
    "id" UUID PRIMARY KEY,
    "applicationId" UUID NOT NULL REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "summary" TEXT NOT NULL,
    "requiredSkills" JSONB NOT NULL CHECK (jsonb_typeof("requiredSkills") = 'array'),
    "analyzedDescriptionRevision" BIGINT NOT NULL CHECK ("analyzedDescriptionRevision" >= 0),
    "analyzedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "JobAnalysis_applicationId_key" ON "JobAnalysis" ("applicationId");
