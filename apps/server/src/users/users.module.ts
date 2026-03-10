import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "./user.entity";
import { UserApproval } from "./user-approval.entity";
import { DistrictManagerAssignment } from "./district-manager-assignment.entity";
import { Role } from "../roles/role.entity";
import { UsersService } from "./users.service";
import { UserApprovalService } from "./user-approval.service";
import { UsersController } from "./users.controller";
import { RolesModule } from "../roles/roles.module";
import { DistrictsModule } from "../districts/districts.module";
import { AuditLogModule } from "../audit-log/audit-log.module";
import { OtpModule } from "../otp/otp.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserApproval, DistrictManagerAssignment, Role]),
    RolesModule,
    DistrictsModule,
    AuditLogModule,
    OtpModule
  ],
  providers: [UsersService, UserApprovalService],
  controllers: [UsersController],
  exports: [UsersService, UserApprovalService, TypeOrmModule]
})
export class UsersModule {}

