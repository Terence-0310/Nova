-- CreateTable
CREATE TABLE "KnowledgeSource" (
    "sourceId" TEXT NOT NULL,
    "canonicalUrl" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publisher" TEXT,
    "sourceType" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "accessStatus" TEXT NOT NULL,
    "licenseCategory" TEXT NOT NULL,
    "commercialUse" BOOLEAN,
    "attribution" BOOLEAN,
    "licenseUrl" TEXT,
    "contentHash" TEXT,
    "retrievedAt" TIMESTAMP(3),
    "data" JSONB NOT NULL,
    "retiredAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeSource_pkey" PRIMARY KEY ("sourceId")
);

-- CreateTable
CREATE TABLE "KnowledgeTaxonomyNode" (
    "id" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "parentId" TEXT,
    "titleVi" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "cs2023Ka" TEXT[],
    "priority" INTEGER,

    CONSTRAINT "KnowledgeTaxonomyNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeUnit" (
    "kuId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "titleVi" TEXT NOT NULL,
    "termEn" TEXT NOT NULL,
    "definitionVi" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "estMinutes" INTEGER NOT NULL,
    "reviewStatus" TEXT NOT NULL,
    "contentVersion" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "retiredAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeUnit_pkey" PRIMARY KEY ("kuId")
);

-- CreateTable
CREATE TABLE "KnowledgeClaim" (
    "claimId" TEXT NOT NULL,
    "kuId" TEXT NOT NULL,
    "statementVi" TEXT NOT NULL,
    "statementEn" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "verification" TEXT[],
    "importance" TEXT NOT NULL,
    "testCaseIds" TEXT[],
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeClaim_pkey" PRIMARY KEY ("claimId")
);

-- CreateTable
CREATE TABLE "KnowledgeEvidence" (
    "evidenceId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "anchorUrl" TEXT NOT NULL,
    "heading" TEXT,
    "excerpt" TEXT NOT NULL,
    "summaryVi" TEXT NOT NULL,
    "snapshotHash" TEXT,
    "result" TEXT NOT NULL,
    "reviewerType" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeEvidence_pkey" PRIMARY KEY ("evidenceId")
);

-- CreateTable
CREATE TABLE "KnowledgeRelation" (
    "relId" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "rationaleVi" TEXT NOT NULL,
    "reviewStatus" TEXT NOT NULL,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeRelation_pkey" PRIMARY KEY ("relId")
);

-- CreateTable
CREATE TABLE "KnowledgeAssessment" (
    "questionId" TEXT NOT NULL,
    "questionType" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "loId" TEXT NOT NULL,
    "kuIds" TEXT[],
    "reviewStatus" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeAssessment_pkey" PRIMARY KEY ("questionId")
);

-- CreateTable
CREATE TABLE "KnowledgeExercise" (
    "exerciseId" TEXT NOT NULL,
    "kuIds" TEXT[],
    "reviewStatus" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "KnowledgeExercise_pkey" PRIMARY KEY ("exerciseId")
);

-- CreateTable
CREATE TABLE "KnowledgeTestResult" (
    "testCaseId" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "engineVersion" TEXT,
    "result" TEXT NOT NULL,
    "detail" TEXT,
    "ranAt" TIMESTAMP(3) NOT NULL,
    "definition" JSONB NOT NULL,

    CONSTRAINT "KnowledgeTestResult_pkey" PRIMARY KEY ("testCaseId")
);

-- CreateTable
CREATE TABLE "KnowledgeLessonLink" (
    "kuId" TEXT NOT NULL,
    "lessonSlug" TEXT NOT NULL,

    CONSTRAINT "KnowledgeLessonLink_pkey" PRIMARY KEY ("kuId","lessonSlug")
);

-- CreateTable
CREATE TABLE "KnowledgeReview" (
    "id" SERIAL NOT NULL,
    "recordType" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "reviewerId" INTEGER,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnowledgeReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeIngestionRun" (
    "id" SERIAL NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "datasetVersion" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "counts" JSONB NOT NULL DEFAULT '{}',
    "log" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "KnowledgeIngestionRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeSource_canonicalUrl_key" ON "KnowledgeSource"("canonicalUrl");

-- CreateIndex
CREATE INDEX "KnowledgeSource_licenseCategory_idx" ON "KnowledgeSource"("licenseCategory");

-- CreateIndex
CREATE INDEX "KnowledgeSource_accessStatus_idx" ON "KnowledgeSource"("accessStatus");

-- CreateIndex
CREATE INDEX "KnowledgeTaxonomyNode_parentId_idx" ON "KnowledgeTaxonomyNode"("parentId");

-- CreateIndex
CREATE INDEX "KnowledgeTaxonomyNode_level_status_idx" ON "KnowledgeTaxonomyNode"("level", "status");

-- CreateIndex
CREATE INDEX "KnowledgeUnit_topicId_idx" ON "KnowledgeUnit"("topicId");

-- CreateIndex
CREATE INDEX "KnowledgeUnit_reviewStatus_idx" ON "KnowledgeUnit"("reviewStatus");

-- CreateIndex
CREATE INDEX "KnowledgeClaim_kuId_idx" ON "KnowledgeClaim"("kuId");

-- CreateIndex
CREATE INDEX "KnowledgeEvidence_claimId_idx" ON "KnowledgeEvidence"("claimId");

-- CreateIndex
CREATE INDEX "KnowledgeEvidence_sourceId_idx" ON "KnowledgeEvidence"("sourceId");

-- CreateIndex
CREATE INDEX "KnowledgeRelation_toId_idx" ON "KnowledgeRelation"("toId");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeRelation_fromId_type_toId_key" ON "KnowledgeRelation"("fromId", "type", "toId");

-- CreateIndex
CREATE INDEX "KnowledgeAssessment_reviewStatus_idx" ON "KnowledgeAssessment"("reviewStatus");

-- CreateIndex
CREATE INDEX "KnowledgeLessonLink_lessonSlug_idx" ON "KnowledgeLessonLink"("lessonSlug");

-- CreateIndex
CREATE INDEX "KnowledgeReview_recordType_recordId_idx" ON "KnowledgeReview"("recordType", "recordId");

-- AddForeignKey
ALTER TABLE "KnowledgeTaxonomyNode" ADD CONSTRAINT "KnowledgeTaxonomyNode_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "KnowledgeTaxonomyNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeUnit" ADD CONSTRAINT "KnowledgeUnit_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "KnowledgeTaxonomyNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeClaim" ADD CONSTRAINT "KnowledgeClaim_kuId_fkey" FOREIGN KEY ("kuId") REFERENCES "KnowledgeUnit"("kuId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeEvidence" ADD CONSTRAINT "KnowledgeEvidence_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "KnowledgeClaim"("claimId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeEvidence" ADD CONSTRAINT "KnowledgeEvidence_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "KnowledgeSource"("sourceId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeLessonLink" ADD CONSTRAINT "KnowledgeLessonLink_kuId_fkey" FOREIGN KEY ("kuId") REFERENCES "KnowledgeUnit"("kuId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeReview" ADD CONSTRAINT "KnowledgeReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
