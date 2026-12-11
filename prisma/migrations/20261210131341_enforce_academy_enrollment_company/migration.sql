/*
  Warnings:

  - A unique constraint covering the columns `[id,companyId]` on the table `Course` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "CourseEnrollment" DROP CONSTRAINT "CourseEnrollment_courseId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "Course_id_companyId_key" ON "Course"("id", "companyId");

-- AddForeignKey
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_courseId_companyId_fkey" FOREIGN KEY ("courseId", "companyId") REFERENCES "Course"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;
