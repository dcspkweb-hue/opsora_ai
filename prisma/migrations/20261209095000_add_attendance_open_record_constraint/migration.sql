CREATE UNIQUE INDEX "Attendance_one_open_per_employee"
ON "Attendance" ("companyId", "employeeId")
WHERE "clockOut" IS NULL;
