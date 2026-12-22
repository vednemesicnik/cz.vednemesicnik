-- The authors follow the newsroom's roster in Publikace (#1653): which person an
-- author is, whether they are in the newsroom, and the roles they have there.
-- Columns are added in place, so "Author" and what refers to it stay untouched.

-- AlterTable
ALTER TABLE "Author" ADD COLUMN "rosterId" TEXT;
ALTER TABLE "Author" ADD COLUMN "rosterReleasedAt" DATETIME;
ALTER TABLE "Author" ADD COLUMN "isInNewsroom" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "NewsroomRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "webLabel" TEXT NOT NULL,
    "position" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "_AuthorToNewsroomRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_AuthorToNewsroomRole_A_fkey" FOREIGN KEY ("A") REFERENCES "Author" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_AuthorToNewsroomRole_B_fkey" FOREIGN KEY ("B") REFERENCES "NewsroomRole" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Author_rosterId_key" ON "Author"("rosterId");

-- CreateIndex
CREATE UNIQUE INDEX "_AuthorToNewsroomRole_AB_unique" ON "_AuthorToNewsroomRole"("A", "B");

-- CreateIndex
CREATE INDEX "_AuthorToNewsroomRole_B_index" ON "_AuthorToNewsroomRole"("B");
