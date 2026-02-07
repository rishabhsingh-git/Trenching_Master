import { Controller, Get } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { AuditLogService } from "./audit-log.service";

@Controller("audit-logs")
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @Roles(RoleName.ProjectHead, RoleName.ProjectManager)
  async list() {
    return this.auditLogService.findAll();
  }
}

