-- Add boolean approval columns to right_of_way_surveys table
ALTER TABLE right_of_way_surveys
ADD COLUMN IF NOT EXISTS "districtManagerApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "projectManagerApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "projectHeadApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "districtManagerComments" TEXT,
ADD COLUMN IF NOT EXISTS "rejectedById" UUID,
ADD COLUMN IF NOT EXISTS "rejectedAt" TIMESTAMPTZ;

-- Add foreign key for rejectedBy
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FK_right_of_way_surveys_rejected_by'
  ) THEN
    ALTER TABLE right_of_way_surveys
    ADD CONSTRAINT FK_right_of_way_surveys_rejected_by
    FOREIGN KEY ("rejectedById") REFERENCES users(id);
  END IF;
END $$;

-- Update existing records based on verifiedById fields
UPDATE right_of_way_surveys
SET "districtManagerApproved" = CASE WHEN "districtManagerVerifiedById" IS NOT NULL THEN true ELSE false END,
    "projectManagerApproved" = CASE WHEN "projectManagerVerifiedById" IS NOT NULL THEN true ELSE false END,
    "projectHeadApproved" = CASE WHEN "projectHeadVerifiedById" IS NOT NULL THEN true ELSE false END;

