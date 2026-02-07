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
import { RolesService } from "../roles/roles.service";
import { CreateUserDto, UpdateUserDto } from "./users.dto";
import { RequestUser } from "../common/types/request-user";
import { User } from "./user.entity";

@Controller("users")
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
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
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager)
  async createUser(@Req() req: { user: RequestUser }, @Body() dto: CreateUserDto) {
    const actor = req.user;
    
    // Get the role being assigned
    const assignedRole = await this.rolesService.findOne(dto.roleId);
    if (!assignedRole) {
      throw new BadRequestException("Role not found");
    }
    
    // Check permissions based on role names
    if (actor.role !== RoleName.SuperUser && assignedRole.name === RoleName.SuperUser) {
      throw new BadRequestException("Super user can only be seeded via script");
    }
    if (actor.role === RoleName.ProjectHead && assignedRole.name === RoleName.ProjectHead) {
      throw new BadRequestException("Project Head can only be seeded via script");
    }
    if (actor.role === RoleName.ProjectManager) {
      if (![RoleName.DistrictManager, RoleName.Supervisor].includes(assignedRole.name as RoleName)) {
        throw new ForbiddenException("Project Manager can create District Managers or Supervisors only");
      }
    }
    if (actor.role === RoleName.DistrictManager && assignedRole.name !== RoleName.Supervisor) {
      throw new ForbiddenException("District Manager can create Supervisors only");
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
    const user = await this.usersService.create(dto);
    await this.auditLogService.log({
      entityName: "User",
      entityId: user.id,
      action: AuditAction.Create,
      actorId: req.user.id,
      after: this.sanitize(user) as unknown as Record<string, unknown>
    });
    return this.sanitize(user);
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
    await this.usersService.remove(id);
    await this.auditLogService.log({
      entityName: "User",
      entityId: id,
      action: AuditAction.Delete,
      actorId: req.user.id,
      before: this.sanitize(before) as unknown as Record<string, unknown>
    });
    return { id };
  }
}

