import "reflect-metadata";
import { config } from "dotenv";
import { resolve } from "node:path";
import { DataSource } from "typeorm";
import { Role } from "./roles/role.entity";
import { User } from "./users/user.entity";
import { State } from "./states/state.entity";
import { District } from "./districts/district.entity";
import { PanchayatPopMaster } from "./master-data/panchayat-pop-master.entity";
import { MasterDataExtra } from "./master-data/master-data-extra.entity";
import { PanchayatPopSurvey } from "./panchayat-pop/panchayat-pop.entity";
import { RightOfWaySurvey } from "./right-of-way/right-of-way.entity";
import { RightOfWayMaster } from "./right-of-way/right-of-way-master.entity";
import { AuditLog } from "./audit-log/audit-log.entity";
import { Project } from "./projects/project.entity";

const envPaths = [
  resolve(process.cwd(), ".env.development"),
  resolve(process.cwd(), ".env"),
  resolve(process.cwd(), "..", "..", ".env.development"),
  resolve(process.cwd(), "..", "..", ".env")
];

for (const envPath of envPaths) {
  config({ path: envPath });
}

const seedOverrides = {
  host: process.env.SEED_DB_HOST,
  port: process.env.SEED_DB_PORT ? Number(process.env.SEED_DB_PORT) : undefined,
  username: process.env.SEED_DB_USER ?? process.env.SEED_DB_USERNAME,
  password: process.env.SEED_DB_PASSWORD,
  database: process.env.SEED_DB_NAME
};

export const AppDataSource = new DataSource({
  type: "postgres",
  host: seedOverrides.host ?? process.env.DB_HOST ?? "localhost",
  port: seedOverrides.port ?? (process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432),
  username: seedOverrides.username ?? process.env.DB_USER ?? process.env.DB_USERNAME ?? "postgres",
  password: seedOverrides.password ?? process.env.DB_PASSWORD ?? "postgres",
  database: seedOverrides.database ?? process.env.DB_NAME ?? "trenching_master",
  entities: [
    Role,
    User,
    State,
    District,
    PanchayatPopMaster,
    MasterDataExtra,
    PanchayatPopSurvey,
    RightOfWaySurvey,
    RightOfWayMaster,
    AuditLog,
    Project
  ],
  synchronize: process.env.DB_SYNC === "true" // Set DB_SYNC=true temporarily to create tables, then set to false
});

