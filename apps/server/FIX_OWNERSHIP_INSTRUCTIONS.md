# Fix Database Table Ownership

Your database user `trenching_user` needs to own the tables to allow TypeORM synchronize to work.

## Option 1: Run as PostgreSQL superuser (postgres)

Connect to PostgreSQL as the `postgres` superuser and run:

```bash
psql -U postgres -d trenching_master
```

Then run the SQL from `FIX_TABLE_OWNERSHIP.sql`:

```sql
-- Change ownership of all tables to trenching_user
ALTER TABLE right_of_way_surveys OWNER TO trenching_user;
ALTER TABLE panchayat_pop_surveys OWNER TO trenching_user;
ALTER TABLE panchayat_pop_master OWNER TO trenching_user;
ALTER TABLE master_data_extras OWNER TO trenching_user;
ALTER TABLE right_of_way_masters OWNER TO trenching_user;
ALTER TABLE users OWNER TO trenching_user;
ALTER TABLE roles OWNER TO trenching_user;
ALTER TABLE states OWNER TO trenching_user;
ALTER TABLE districts OWNER TO trenching_user;
ALTER TABLE audit_logs OWNER TO trenching_user;
ALTER TABLE IF EXISTS projects OWNER TO trenching_user;

-- Grant all privileges
GRANT ALL PRIVILEGES ON DATABASE trenching_master TO trenching_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO trenching_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO trenching_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO trenching_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO trenching_user;
```

## Option 2: Run the SQL file directly

```bash
psql -U postgres -d trenching_master -f apps/server/FIX_TABLE_OWNERSHIP.sql
```

## After running:

1. Restart your NestJS server
2. TypeORM should now be able to create/modify tables with `DB_SYNC=true`
3. The `projects` table will be created automatically

