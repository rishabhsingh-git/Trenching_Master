import { config } from "dotenv";
import { resolve } from "node:path";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IntegrationRegistry } from "./integrations/integration.registry";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { RolesModule } from "./roles/roles.module";
import { StatesModule } from "./states/states.module";
import { DistrictsModule } from "./districts/districts.module";
import { MasterDataModule } from "./master-data/master-data.module";
import { PanchayatPopModule } from "./panchayat-pop/panchayat-pop.module";
import { RightOfWayModule } from "./right-of-way/right-of-way.module";
import { BulkUploadModule } from "./bulk-upload/bulk-upload.module";
import { AuditLogModule } from "./audit-log/audit-log.module";
import { ProjectModule } from "./projects/project.module";

const envPaths = [
  resolve(process.cwd(), ".env.development"),
  resolve(process.cwd(), ".env"),
  resolve(process.cwd(), "..", "..", ".env.development"),
  resolve(process.cwd(), "..", "..", ".env")
];

for (const envPath of envPaths) {
  config({ path: envPath });
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: "postgres",
      host: process.env.DB_HOST ?? "localhost",
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
      username: process.env.DB_USER ?? process.env.DB_USERNAME ?? "postgres",
      password: process.env.DB_PASSWORD ?? "postgres",
      database: process.env.DB_NAME ?? "trenching_master",
      autoLoadEntities: true,
      synchronize: process.env.DB_SYNC === "true" // Set DB_SYNC=true temporarily to create tables, then set to false
    }),
    AuthModule,
    UsersModule,
    RolesModule,
    StatesModule,
    DistrictsModule,
    MasterDataModule,
    PanchayatPopModule,
    RightOfWayModule,
    BulkUploadModule,
    AuditLogModule,
    ProjectModule
  ],
  providers: [IntegrationRegistry]
})
export class AppModule {}

