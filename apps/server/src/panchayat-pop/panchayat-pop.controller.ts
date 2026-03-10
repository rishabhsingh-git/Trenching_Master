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
  ) {
    console.log("[PanchayatPopController] Controller initialized");
  }

  @Get()
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async list(
    @Query("stateId") stateId?: string, 
    @Query("districtId") districtId?: string,
    @Query("createdById") createdById?: string,
    @Req() req?: { user: RequestUser }
  ) {
    // For supervisors, if createdById is not provided, use their own ID
    if (req?.user?.role === RoleName.Supervisor && !createdById) {
      createdById = req.user.id;
    }
    
    const surveys = await this.surveyService.findAll(stateId, districtId, createdById, req.user);
    // Removed verbose GET logs - only log on errors
    return surveys;
  }

  @Post()
  @Roles(RoleName.SuperUser, RoleName.Supervisor, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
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
  @Roles(RoleName.SuperUser, RoleName.Supervisor, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
  async update(
    @Req() req: { user: RequestUser },
    @Param("id") id: string,
    @Body() dto: UpdatePanchayatPopSurveyDto
  ) {
    console.log("[PanchayatPopController] ========== ⚡⚡⚡ PATCH REQUEST RECEIVED ⚡⚡⚡ ==========");
    console.log("[PanchayatPopController] ⚡ UPDATE METHOD EXECUTING - THIS LOG SHOULD APPEAR ⚡");
    console.log("[PanchayatPopController] Request details:", {
      id,
      userRole: req.user?.role,
      userId: req.user?.id,
      dtoStatus: dto?.status,
      dtoDistrictManagerApproved: (dto as any)?.districtManagerApproved,
      dtoDistrictManagerVerifiedById: (dto as any)?.districtManagerVerifiedById,
      fullDto: JSON.stringify(dto, null, 2)
    });
    
    // Remove any fields that shouldn't be in the update DTO (safety check)
    const { stateId, districtId, masterId, ...cleanDto } = dto as any;
    
    console.log("🔵 [CONTROLLER] Fetching survey before update...");
    const before = await this.surveyService.findOne(id);
    console.log("📊 Survey state BEFORE update:", {
      id: before.id,
      status: before.status,
      districtManagerApproved: before.districtManagerApproved,
      districtManagerVerifiedById: before.districtManagerVerifiedById
    });
    
    console.log("🔵 [CONTROLLER] Calling service.update()...");
    const updated = await this.surveyService.update(id, cleanDto as UpdatePanchayatPopSurveyDto, req.user);
    console.log("✅ [CONTROLLER] Service.update() completed");
    
    console.log("📊 Survey state AFTER update (from service):", {
      id: updated.id,
      status: updated.status,
      districtManagerApproved: updated.districtManagerApproved,
      districtManagerVerifiedById: updated.districtManagerVerifiedById,
      districtManagerVerifiedAt: updated.districtManagerVerifiedAt
    });
    
    
    console.log("\n🔵 [CONTROLLER] Final database verification...");
    try {
      const finalDbCheck = await this.surveyService['surveyRepository'].manager.query(
        `SELECT "districtManagerApproved", "districtManagerVerifiedById", "districtManagerVerifiedAt", status 
         FROM panchayat_pop_surveys 
         WHERE id = $1`,
        [id]
      );
      console.log("📊 FINAL DATABASE STATE (from controller):", {
        districtManagerApproved: finalDbCheck[0]?.districtManagerApproved,
        districtManagerVerifiedById: finalDbCheck[0]?.districtManagerVerifiedById,
        districtManagerVerifiedAt: finalDbCheck[0]?.districtManagerVerifiedAt,
        status: finalDbCheck[0]?.status
      });
      
      if (finalDbCheck[0]?.districtManagerApproved === true) {
        console.log("✅✅✅ SUCCESS: Approval saved to database! ✅✅✅");
      } else {
        console.error("❌❌❌ FAILURE: Approval NOT saved! Value:", finalDbCheck[0]?.districtManagerApproved);
      }
      console.log("═══════════════════════════════════════════════════════════════\n");
    } catch (error) {
      console.error("❌ Error in final database check:", error);
    }
    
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
  @Roles(RoleName.SuperUser, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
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
  @Roles(RoleName.SuperUser, RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead)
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
  @Roles(RoleName.SuperUser, RoleName.ProjectManager, RoleName.ProjectHead)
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

