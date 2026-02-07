# Create Projects Table

Run this SQL script in your PostgreSQL database to create the `projects` table:

```sql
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

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_projects_project_code ON projects(project_code);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects(deleted_at) WHERE deleted_at IS NULL;
```

## How to run:

1. Connect to your PostgreSQL database using psql or any database client
2. Select the database: `\c trenching_master` (or your database name)
3. Copy and paste the SQL above
4. Execute it

Or using psql command line:
```bash
psql -U postgres -d trenching_master -f apps/server/src/projects/create-projects-table.sql
```

