import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Role } from "./role.entity";
import { RolesController } from "./roles.controller";
import { RolesService } from "./roles.service";
// RolesSeeder disabled - roles should be created manually by SuperAdmin
// import { RolesSeeder } from "./roles.seed";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([Role]), AuditLogModule],
  controllers: [RolesController],
  providers: [RolesService], // RolesSeeder removed - no automatic role creation
  exports: [RolesService, TypeOrmModule]
})
export class RolesModule {}

