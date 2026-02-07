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

async function fixOwnership() {
  const client = new Client({
    host: process.env.DB_HOST ?? "localhost",
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
    user: "postgres", // Connect as postgres superuser
    password: process.env.DB_PASSWORD ?? "postgres",
    database: process.env.DB_NAME ?? "trenching_master"
  });

  try {
    await client.connect();
    console.log("Connected to database as postgres superuser");

    const dbUser = process.env.DB_USER ?? process.env.DB_USERNAME ?? "trenching_user";
    
    const tables = [
      "right_of_way_surveys",
      "panchayat_pop_surveys",
      "panchayat_pop_master",
      "master_data_extras",
      "right_of_way_masters",
      "users",
      "roles",
      "states",
      "districts",
      "audit_logs",
      "projects"
    ];

    console.log(`\nChanging ownership of tables to ${dbUser}...`);
    
    for (const table of tables) {
      try {
        await client.query(`ALTER TABLE IF EXISTS ${table} OWNER TO ${dbUser};`);
        console.log(`✓ ${table}`);
      } catch (error) {
        console.log(`✗ ${table} (may not exist)`);
      }
    }

    console.log(`\nGranting privileges to ${dbUser}...`);
    
    await client.query(`GRANT ALL PRIVILEGES ON DATABASE ${process.env.DB_NAME ?? "trenching_master"} TO ${dbUser};`);
    await client.query(`GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ${dbUser};`);
    await client.query(`GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ${dbUser};`);
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${dbUser};`);
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO ${dbUser};`);
    
    console.log("\n✓ All privileges granted");
    console.log("\n✅ Ownership fix completed successfully!");
    console.log("\nYou can now restart your server with DB_SYNC=true");
    
  } catch (error) {
    console.error("Error fixing ownership:", error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

fixOwnership();

