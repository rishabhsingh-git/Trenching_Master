import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { RolesService } from "./roles.service";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { CreateRoleDto, UpdateRoleDto } from "./roles.dto";
import { RequestUser } from "../common/types/request-user";
import { AuditLogService } from "../audit-log/audit-log.service";
import { AuditAction } from "../common/enums/audit-action.enum";

@Controller("roles")
export class RolesController {
  constructor(
    private readonly rolesService: RolesService,
    private readonly auditLogService: AuditLogService
  ) {}

  @Get()
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async listRoles() {
    return this.rolesService.findAll();
  }

  @Get(":id")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager
  )
  async getRole(@Param("id") id: string) {
    return this.rolesService.findOne(id);
  }

  @Post()
  @Roles(RoleName.SuperUser)
  async createRole(
    @Req() req: { user: RequestUser },
    @Body() dto: CreateRoleDto
  ) {
    const created = await this.rolesService.create(dto);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: created.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: created as unknown as Record<string, unknown>
    });
    return created;
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser)
  async updateRole(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdateRoleDto
  ) {
    const before = await this.rolesService.findOne(id);
    const updated = await this.rolesService.update(id, dto);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser)
  async deleteRole(
    @Req() req: { user: RequestUser },
    @Param("id") id: string
  ) {
    const before = await this.rolesService.findOne(id);
    await this.rolesService.remove(id);
    await this.auditLogService.log({
      entityName: "Role",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>
    });
    return { id };
  }
}

