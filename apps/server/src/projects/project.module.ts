import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Project } from "./project.entity";
import { User } from "../users/user.entity";
import { ProjectService } from "./project.service";
import { ProjectController } from "./project.controller";
import { AuditLogModule } from "../audit-log/audit-log.module";

@Module({
  imports: [TypeOrmModule.forFeature([Project, User]), AuditLogModule],
  providers: [ProjectService],
  controllers: [ProjectController],
  exports: [TypeOrmModule, ProjectService]
})
export class ProjectModule {}

