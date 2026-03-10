import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req
} from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { AuditAction } from "../common/enums/audit-action.enum";
import { AuditLogService } from "../audit-log/audit-log.service";
import { UsersService } from "./users.service";
import { UserApprovalService } from "./user-approval.service";
import { RolesService } from "../roles/roles.service";
import { CreateUserDto, UpdateUserDto } from "./users.dto";
import { RequestUser } from "../common/types/request-user";
import { User } from "./user.entity";

@Controller("users")
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly userApprovalService: UserApprovalService,
    private readonly rolesService: RolesService,
    private readonly auditLogService: AuditLogService
  ) {}

  private sanitize(user: User) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...rest } = user;
    return rest;
  }

  @Get()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async listUsers(@Req() req: { user: RequestUser }) {
    const users = await this.usersService.findAllForActor(req.user);
    return users.map((user) => this.sanitize(user));
  }

  @Post()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager, RoleName.Supervisor)
  async createUser(@Req() req: { user: RequestUser }, @Body() dto: CreateUserDto) {
    const actor = req.user;
    
    // Get the role being assigned
    const assignedRole = await this.rolesService.findOne(dto.roleId);
    if (!assignedRole) {
      throw new BadRequestException("Role not found");
    }
    
    // Check permissions based on role names and hierarchy
    if (actor.role !== RoleName.SuperUser && assignedRole.name === RoleName.SuperUser) {
      throw new BadRequestException("Super user can only be seeded via script");
    }
    if (actor.role === RoleName.ProjectHead && assignedRole.name === RoleName.ProjectHead) {
      throw new BadRequestException("Project Head can only be seeded via script");
    }
    // Project Head can create Project Manager, District Manager, and Supervisor
    if (actor.role === RoleName.ProjectHead) {
      if (![RoleName.ProjectManager, RoleName.DistrictManager, RoleName.Supervisor].includes(assignedRole.name as RoleName)) {
        throw new ForbiddenException("Project Head can create Project Managers, District Managers, or Supervisors only");
      }
    }
    if (actor.role === RoleName.ProjectManager) {
      if (![RoleName.DistrictManager, RoleName.Supervisor].includes(assignedRole.name as RoleName)) {
        throw new ForbiddenException("Project Manager can create District Managers or Supervisors only");
      }
    }
    if (actor.role === RoleName.DistrictManager && assignedRole.name !== RoleName.Supervisor) {
      throw new ForbiddenException("District Manager can create Supervisors only");
    }
    if (actor.role === RoleName.Supervisor) {
      throw new ForbiddenException("Supervisor cannot create users. Supervisors are at the bottom of the hierarchy.");
    }
    
    if (actor.role !== RoleName.SuperUser) {
      if (actor.stateId) {
        if (dto.stateId && dto.stateId !== actor.stateId) {
          throw new ForbiddenException("State mismatch");
        }
        dto.stateId = actor.stateId;
      }
      if (actor.districtId) {
        if (dto.districtId && dto.districtId !== actor.districtId) {
          throw new ForbiddenException("District mismatch");
        }
        dto.districtId = actor.districtId;
      }
    }
    
    // OTP verification is mandatory for all users (already checked in service)
    const user = await this.usersService.create(dto, actor.id);
    
    // Create approval request for all users based on hierarchy
    // Approval is mandatory for: Supervisor (by District Manager), District Manager (by Project Manager), Project Manager (by Project Head)
    // Even if created by Super User, approval is still required based on role hierarchy
    try {
      await this.userApprovalService.createApprovalRequest(user, actor, dto.projectId);
    } catch (error: any) {
      // If approval creation fails, log but don't fail user creation
      // User will be created but not approved
      console.error(`[UsersController.createUser] Failed to create approval request: ${error.message}`);
    }
    
    await this.auditLogService.log({
      entityName: "User",
      entityId: user.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: this.sanitize(user) as unknown as Record<string, unknown>
    });
    return this.sanitize(user);
  }

  @Get("approvals/pending")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async getPendingApprovals(@Req() req: { user: RequestUser }) {
    const approvals = await this.userApprovalService.getPendingApprovals(req.user.id, req.user.role);
    return approvals;
  }

  @Post("approvals/:id/approve")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async approveUser(
    @Param("id") approvalId: string,
    @Req() req: { user: RequestUser },
    @Body() body: { comments?: string }
  ) {
    const isSuperAdmin = req.user.role === RoleName.SuperUser;
    const approval = await this.userApprovalService.approveUser(
      approvalId,
      req.user.id,
      body.comments,
      isSuperAdmin
    );
    return approval;
  }

  @Post(":id/approve")
  @Roles(RoleName.SuperUser)
  async approveUserDirectly(
    @Param("id") userId: string,
    @Req() req: { user: RequestUser },
    @Body() body: { comments?: string }
  ) {
    const user = await this.userApprovalService.approveUserDirectly(
      userId,
      req.user.id,
      body.comments
    );
    await this.auditLogService.log({
      entityName: "User",
      entityId: userId,
      action: AuditAction.Update,
      actorId: req.user.id,
      after: this.sanitize(user) as unknown as Record<string, unknown>
    });
    return this.sanitize(user);
  }

  @Post("approvals/:id/reject")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async rejectUser(
    @Param("id") approvalId: string,
    @Req() req: { user: RequestUser },
    @Body() body: { comments: string }
  ) {
    if (!body.comments || body.comments.trim().length === 0) {
      throw new BadRequestException("Comments are required when rejecting a user");
    }
    const approval = await this.userApprovalService.rejectUser(
      approvalId,
      req.user.id,
      body.comments
    );
    return approval;
  }

  @Get(":id/approvals")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async getUserApprovalHistory(@Param("id") userId: string) {
    const history = await this.userApprovalService.getUserApprovalHistory(userId);
    return history;
  }

  @Post("approvals/sync")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async syncMissingApprovalRequests(@Req() req: { user: RequestUser }) {
    const result = await this.userApprovalService.syncMissingApprovalRequests(req.user);
    return result;
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser)
  async updateUser(@Req() req: { user: RequestUser }, @Param("id") id: string, @Body() dto: UpdateUserDto) {
    const before = await this.usersService.findById(id);
    const user = await this.usersService.update(id, dto);
    await this.auditLogService.log({
      entityName: "User",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      before: this.sanitize(before) as unknown as Record<string, unknown>,
      after: this.sanitize(user) as unknown as Record<string, unknown>
    });
    return this.sanitize(user);
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser)
  async removeUser(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const before = await this.usersService.findById(id);
    await this.usersService.remove(id, req.user.role);
    await this.auditLogService.log({
      entityName: "User",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: this.sanitize(before) as unknown as Record<string, unknown>
    });
    return { id };
  }

  @Patch(":id/restore")
  @Roles(RoleName.SuperUser)
  async restoreUser(@Req() req: { user: RequestUser }, @Param("id") id: string) {
    const user = await this.usersService.restore(id);
    await this.auditLogService.log({
      entityName: "User",
      entityId: id,
      action: AuditAction.Update,
      actorId: req.user.id,
      after: this.sanitize(user) as unknown as Record<string, unknown>
    });
    return this.sanitize(user);
  }
}

