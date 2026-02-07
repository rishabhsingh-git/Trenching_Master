import { Client } from "pg";
import { config } from "dotenv";
import { resolve } from "node:path";

const envPaths = [
  resolve(process.cwd(), ".env.development"),
  resolve(process.cwd(), ".env"),
  resolve(process.cwd(), "..", "..", ".env.development"),
  resolve(process.cwd(), "..", "..", ".env")
];

for (const envPath of envPaths) {
  config({ path: envPath });
}

async function createProjectsTable() {
  const client = new Client({
    host: process.env.DB_HOST ?? "localhost",
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
    user: "postgres", // Use postgres superuser to create table
    password: process.env.DB_PASSWORD ?? "postgres",
    database: process.env.DB_NAME ?? "trenching_master"
  });

  try {
    await client.connect();
    console.log("Connected to database");

    console.log("\nDropping existing projects table if it exists...");
    await client.query(`DROP TABLE IF EXISTS projects CASCADE;`);
    
    console.log("\nCreating projects table...");
    
    await client.query(`
      CREATE TABLE projects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectCode" VARCHAR UNIQUE NOT NULL,
        "projectName" VARCHAR NOT NULL,
        "projectType" VARCHAR NOT NULL,
        description TEXT,
        "ownerOrganization" VARCHAR,
        "startDate" DATE,
        "endDate" DATE,
        status VARCHAR NOT NULL DEFAULT 'active',
        "createdById" UUID,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "deletedAt" TIMESTAMPTZ,
        CONSTRAINT fk_projects_created_by FOREIGN KEY ("createdById") REFERENCES users(id)
      );
    `);

    console.log("✓ Created projects table");

    console.log("\nCreating indexes...");
    
    await client.query(`CREATE INDEX IF NOT EXISTS idx_projects_project_code ON projects("projectCode");`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects("deletedAt") WHERE "deletedAt" IS NULL;`);
    
    console.log("✓ Created indexes");

    // Change ownership to trenching_user
    const dbUser = process.env.DB_USER ?? process.env.DB_USERNAME ?? "trenching_user";
    await client.query(`ALTER TABLE projects OWNER TO ${dbUser};`);
    console.log(`✓ Changed ownership to ${dbUser}`);
    
    console.log("\n✅ Projects table created successfully!");
    
  } catch (error) {
    console.error("Error creating projects table:", error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

createProjectsTable();

