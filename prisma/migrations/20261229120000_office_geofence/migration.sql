-- Office geofence: a branch can require web clock-in/out within its radius.
-- Off by default so branches that already store coordinates keep working.
ALTER TABLE "Location" ADD COLUMN "geofence" BOOLEAN NOT NULL DEFAULT false;

-- Where a web clock-out happened (clock-in already has inLat/inLng).
ALTER TABLE "Attendance" ADD COLUMN "outLat" DOUBLE PRECISION;
ALTER TABLE "Attendance" ADD COLUMN "outLng" DOUBLE PRECISION;
