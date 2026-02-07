import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { StateGuard } from "../common/guards/state.guard";
import { DistrictGuard } from "../common/guards/district.guard";
import { AuditAction } from "../common/enums/audit-action.enum";
import { AuditLogService } from "../audit-log/audit-log.service";
import { RequestUser } from "../common/types/request-user";
import { ProjectService } from "./project.service";
import { CreateProjectDto, UpdateProjectDto } from "./project.dto";

@Controller("projects")
@UseGuards(StateGuard, DistrictGuard)
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,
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
  async list() {
    return this.projectService.findAll();
  }

  @Post()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async create(@Req() req: { user: RequestUser }, @Body() dto: CreateProjectDto) {
    const created = await this.projectService.create(dto, req.user);
    await this.auditLogService.log({
      entityName: "Project",
      entityId: created.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: created as unknown as Record<string, unknown>
    });
    return created;
  }

  @Get(":id")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async getOne(@Param("id") id: string) {
    return this.projectService.findOne(id);
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async update(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdateProjectDto
  ) {
    const before = await this.projectService.findOne(id);
    const updated = await this.projectService.update(id, dto, req.user);
    await this.auditLogService.log({
      entityName: "Project",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async remove(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const before = await this.projectService.findOne(id);
    await this.projectService.remove(id);
    await this.auditLogService.log({
      entityName: "Project",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>
    });
    return { id };
  }
}

