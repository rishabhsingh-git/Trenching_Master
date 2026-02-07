import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { DistrictGuard } from "../common/guards/district.guard";
import { StateGuard } from "../common/guards/state.guard";
import { SurveyStatus } from "../common/enums/survey-status.enum";
import { AuditAction } from "../common/enums/audit-action.enum";
import { AuditLogService } from "../audit-log/audit-log.service";
import { RequestUser } from "../common/types/request-user";
import { PanchayatPopService } from "./panchayat-pop.service";
import { CreatePanchayatPopSurveyDto, UpdatePanchayatPopSurveyDto } from "./panchayat-pop-survey.dto";

@Controller("surveys/panchayat-pop")
@UseGuards(StateGuard, DistrictGuard)
export class PanchayatPopController {
  constructor(
    private readonly surveyService: PanchayatPopService,
    private readonly auditLogService: AuditLogService
  ) {}

  @Get()
  @Roles(
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async list(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.surveyService.findAll(stateId, districtId);
  }

  @Post()
  @Roles(RoleName.Supervisor, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
  async create(@Req() req: { user: RequestUser }, @Body() dto: CreatePanchayatPopSurveyDto) {
    const created = await this.surveyService.create(dto, req.user);
    await this.auditLogService.log({
      entityName: "PanchayatPopSurvey",
      entityId: created.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: created as unknown as Record<string, unknown>
    });
    return created;
  }

  @Patch(":id")
  @Roles(RoleName.Supervisor, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
  async update(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdatePanchayatPopSurveyDto
  ) {
    const before = await this.surveyService.findOne(id);
    const updated = await this.surveyService.update(id, dto, req.user);
    await this.auditLogService.log({
      entityName: "PanchayatPopSurvey",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Patch(":id/verify")
  @Roles(RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
  async verify(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const updated = await this.surveyService.update(id, { status: SurveyStatus.Verified }, req.user);
    await this.auditLogService.log({
      entityName: "PanchayatPopSurvey",
      entityId: id,
      action: AuditAction.Verify,
      actorId: req.user.id,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Patch(":id/reject")
  @Roles(RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
  async reject(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const updated = await this.surveyService.update(id, { status: SurveyStatus.Rejected }, req.user);
    await this.auditLogService.log({
      entityName: "PanchayatPopSurvey",
      entityId: id,
      action: AuditAction.Reject,
      actorId: req.user.id,
      after: updated as unknown as Record<string, unknown>
    });
    return updated;
  }

  @Delete(":id")
  @Roles(RoleName.ProjectManager, RoleName.ProjectHead)
  async remove(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const before = await this.surveyService.findOne(id);
    await this.surveyService.remove(id, req.user);
    await this.auditLogService.log({
      entityName: "PanchayatPopSurvey",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: before as unknown as Record<string, unknown>
    });
    return { id };
  }
}

