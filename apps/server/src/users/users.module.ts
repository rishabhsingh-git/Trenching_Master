import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "./user.entity";
import { UsersService } from "./users.service";
import { UsersController } from "./users.controller";
import { RolesModule } from "../roles/roles.module";
import { DistrictsModule } from "../districts/districts.module";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([User]), RolesModule, DistrictsModule, AuditLogModule],
  providers: [UsersService],
  controllers: [UsersController],
  exports: [UsersService, TypeOrmModule]
})
export class UsersModule {}

