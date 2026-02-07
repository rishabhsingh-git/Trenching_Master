-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code VARCHAR UNIQUE NOT NULL,
  project_name VARCHAR NOT NULL,
  project_type VARCHAR NOT NULL,
  description TEXT,
  owner_organization VARCHAR,
  start_date DATE,
  end_date DATE,
  status VARCHAR NOT NULL DEFAULT 'active',
  created_by_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT fk_projects_created_by FOREIGN KEY (created_by_id) REFERENCES users(id)
);

-- Create index on project_code for faster lookups
CREATE INDEX IF NOT EXISTS idx_projects_project_code ON projects(project_code);

-- Create index on status
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);

-- Create index on deleted_at for soft delete queries
CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects(deleted_at) WHERE deleted_at IS NULL;

