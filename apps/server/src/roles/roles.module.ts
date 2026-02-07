import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Role } from "./role.entity";
import { RolesController } from "./roles.controller";
import { RolesService } from "./roles.service";
import { RolesSeeder } from "./roles.seed";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([Role]), AuditLogModule],
  controllers: [RolesController],
  providers: [RolesService, RolesSeeder],
  exports: [RolesService, TypeOrmModule]
})
export class RolesModule {}

