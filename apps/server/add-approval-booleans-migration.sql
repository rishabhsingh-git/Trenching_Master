-- Migration: Add boolean approval fields to panchayat_pop_surveys table
-- Run this SQL script to add the boolean approval columns

ALTER TABLE panchayat_pop_surveys
ADD COLUMN IF NOT EXISTS "districtManagerApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "projectManagerApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "projectHeadApproved" BOOLEAN NOT NULL DEFAULT false;

-- Update existing records based on verification IDs
UPDATE panchayat_pop_surveys
SET "districtManagerApproved" = CASE WHEN "districtManagerVerifiedById" IS NOT NULL THEN true ELSE false END,
    "projectManagerApproved" = CASE WHEN "projectManagerVerifiedById" IS NOT NULL THEN true ELSE false END,
    "projectHeadApproved" = CASE WHEN "projectHeadVerifiedById" IS NOT NULL THEN true ELSE false END;

