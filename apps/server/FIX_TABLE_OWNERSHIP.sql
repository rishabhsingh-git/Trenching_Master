-- Fix table ownership for trenching_user
-- Run this as a superuser (postgres) in your database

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

-- If projects table exists, change its ownership too
ALTER TABLE IF EXISTS projects OWNER TO trenching_user;

-- Grant all privileges on the database to trenching_user
GRANT ALL PRIVILEGES ON DATABASE trenching_master TO trenching_user;

-- Grant all privileges on all tables in the public schema
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO trenching_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO trenching_user;

-- Set default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO trenching_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO trenching_user;

