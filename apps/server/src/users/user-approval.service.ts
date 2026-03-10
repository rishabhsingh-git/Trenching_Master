import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { UserApproval, ApprovalStatus } from "./user-approval.entity";
import { User } from "./user.entity";
import { Role } from "../roles/role.entity";
import { RoleName } from "../common/enums/role.enum";
import { RequestUser } from "../common/types/request-user";

@Injectable()
export class UserApprovalService {
  constructor(
    @InjectRepository(UserApproval)
    private readonly approvalRepository: Repository<UserApproval>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>
  ) {
    // User repository is injected via TypeORM feature module
  }

  /**
   * Determine who should approve a user based on their role hierarchy order
   * Uses hierarchyOrder from Role entity (lower number = higher in hierarchy)
   */
  async getRequiredApproverRole(userRoleName: string, projectId?: string | null): Promise<Role | null> {
    // Get the user's role
    const userRole = await this.roleRepository.findOne({ where: { name: userRoleName } });
    if (!userRole) {
      return null;
    }

    // If hierarchyOrder is null, check if it's a top-level role
    if (userRole.hierarchyOrder === null) {
      const roleNameUpper = userRoleName.toUpperCase();
      // Project Head and SuperUser don't need approval
      if (roleNameUpper === "PROJECT_HEAD" || roleNameUpper === "PROJECTHEAD" || 
          roleNameUpper === "SUPER_USER" || roleNameUpper === "SUPERUSER") {
        return null;
      }
      // For other roles without hierarchyOrder, we can't determine approver
      // Return null - user will remain unapproved until manually approved
      return null;
    }

    // Find the next role in hierarchy (one level higher = lower hierarchyOrder number)
    // Example: Project Manager (order 2) needs approval from Project Head (order 1)
    // District Manager (order 3) needs approval from Project Manager (order 2)
    // Supervisor (order 4) needs approval from District Manager (order 3)
    const approverOrder = userRole.hierarchyOrder - 1;
    
    // If approverOrder is less than 1, no approval needed (top of hierarchy - Project Head)
    if (approverOrder < 1) {
      return null;
    }

    // Find the approver role with the exact hierarchyOrder
    const approverRole = await this.roleRepository.findOne({
      where: {
        hierarchyOrder: approverOrder
      }
    });

    if (approverRole) {
      console.log(`[UserApprovalService.getRequiredApproverRole] User role ${userRoleName} (order ${userRole.hierarchyOrder}) requires approval from ${approverRole.name} (order ${approverOrder})`);
    } else {
      console.warn(`[UserApprovalService.getRequiredApproverRole] No approver role found with hierarchyOrder ${approverOrder} for user role ${userRoleName} (order ${userRole.hierarchyOrder}). Hierarchy may not be configured correctly.`);
    }

    // If no approver role found, return null
    // This means the hierarchy is not properly configured
    // User will remain unapproved until manually approved or hierarchy is fixed
    return approverRole;
  }

  /**
   * Check if a user role requires approval based on hierarchy
   */
  async requiresApproval(userRoleName: string): Promise<boolean> {
    const userRole = await this.roleRepository.findOne({ where: { name: userRoleName } });
    if (!userRole) {
      return false;
    }

    // If hierarchyOrder is null, check role name
    if (userRole.hierarchyOrder === null) {
      const roleNameUpper = userRoleName.toUpperCase();
      // Project Head and SuperUser don't need approval
      if (roleNameUpper === "PROJECT_HEAD" || roleNameUpper === "PROJECTHEAD" || 
          roleNameUpper === "SUPER_USER" || roleNameUpper === "SUPERUSER") {
        return false;
      }
      // Other roles without hierarchyOrder should require approval (but approver may not be found)
      return true;
    }

    // If hierarchyOrder exists and is > 1, approval is required
    // Order 1 = Project Head (top, no approval needed)
    return userRole.hierarchyOrder > 1;
  }

  /**
   * Create an approval request for a newly created user
   */
  async createApprovalRequest(
    user: User,
    requestedBy: RequestUser,
    projectId?: string | null
  ): Promise<UserApproval | null> {
    const userRoleName = user.role.name;
    const userRole = await this.roleRepository.findOne({ where: { name: userRoleName } });
    
    console.log(`[UserApprovalService] Creating approval request for ${userRoleName}, hierarchyOrder: ${userRole?.hierarchyOrder ?? 'null'}`);
    
    // Check if approval is required based on hierarchy
    const needsApproval = await this.requiresApproval(userRoleName);
    console.log(`[UserApprovalService] ${userRoleName} requires approval: ${needsApproval}`);
    
    if (!needsApproval) {
      // No approval needed - activate user immediately (e.g., Project Head)
      // But still need to set approvedById - if created by Super Admin, they auto-approve
      console.log(`[UserApprovalService] ${userRoleName} does not require approval - auto-approving`);
      user.isApproved = true;
      user.isActive = true;
      user.approvedAt = new Date();
      // Set approvedById to the creator (they auto-approve roles that don't need approval)
      user.approvedById = requestedBy.id;
      await this.userRepository.save(user);
      return null;
    }

    // Find the approver role based on hierarchy order
    const approverRole = await this.getRequiredApproverRole(userRoleName, projectId);
    if (!approverRole) {
      // If no approver role found in hierarchy, user still needs approval
      // Don't auto-approve - user will remain unapproved until manually approved by Super Admin
      // or until hierarchy is properly configured
      console.warn(`[UserApprovalService] No approver role found for ${userRoleName} (hierarchyOrder: ${userRole?.hierarchyOrder ?? 'null'}). User will remain unapproved. Hierarchy may need to be configured.`);
      return null; // Return null - user stays unapproved, can be approved manually later
    }

    console.log(`[UserApprovalService] Found approver role: ${approverRole.name} (hierarchyOrder: ${approverRole.hierarchyOrder}) for ${userRoleName}`);

    // Find approver user - try to find specific approver first, then fallback to any approver with that role
    let approver = await this.findApprover(approverRole.name as RoleName, projectId, user.stateId, user.districtId);
    
    // If no specific approver found, find any approved user with the approver role as fallback
    if (!approver) {
      console.warn(`[UserApprovalService] No specific ${approverRole.name} found for project/state/district. Using fallback: any ${approverRole.name}.`);
      approver = await this.findApprover(approverRole.name as RoleName, null, null, null);
    }
    
    // If still no approver found, use Super Admin as ultimate fallback
    if (!approver) {
      console.warn(`[UserApprovalService] No ${approverRole.name} found. Using Super Admin as fallback approver.`);
      const superAdmin = await this.userRepository
        .createQueryBuilder("user")
        .leftJoinAndSelect("user.role", "role")
        .where("role.name = :roleName", { roleName: RoleName.SuperUser })
        .andWhere("user.isApproved = :isApproved", { isApproved: true })
        .andWhere("user.isActive = :isActive", { isActive: true })
        .getOne();
      if (superAdmin) {
        approver = superAdmin;
      } else {
        // If even Super Admin doesn't exist, can't create approval request
        console.error(`[UserApprovalService] No approver found and no Super Admin exists. User will remain unapproved.`);
        return null;
      }
    }

    // Create approval request
    console.log(`[UserApprovalService.createApprovalRequest] Creating approval request: User ${user.username} (${userRoleName}, order ${userRole.hierarchyOrder}) needs approval from ${approver.username} (${approverRole.name}, order ${approverRole.hierarchyOrder})`);
    
    const approval = this.approvalRepository.create({
      userId: user.id,
      requestedById: requestedBy.id,
      approverId: approver.id,
      status: ApprovalStatus.Pending
    });

    const savedApproval = await this.approvalRepository.save(approval);
    console.log(`[UserApprovalService.createApprovalRequest] Approval request created successfully: ${savedApproval.id}`);
    return savedApproval;
  }

  /**
   * Find the appropriate approver based on role, project, state, and district
   */
  private async findApprover(
    approverRole: RoleName,
    projectId?: string | null,
    stateId?: string | null,
    districtId?: string | null
  ): Promise<User | null> {
    const query = this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("role.name = :roleName", { roleName: approverRole })
      .andWhere("user.isActive = :isActive", { isActive: true })
      .andWhere("user.isApproved = :isApproved", { isApproved: true });

    // For Project Head - find by project if available, otherwise by state
    if (approverRole === RoleName.ProjectHead) {
      if (projectId) {
        query.andWhere("user.projectId = :projectId", { projectId });
      } else if (stateId) {
        // If no project, find Project Head by state
        query.andWhere("user.stateId = :stateId", { stateId });
      }
    }
    // For Project Manager - find by project if available, otherwise by state
    else if (approverRole === RoleName.ProjectManager) {
      if (projectId) {
        query.andWhere("user.projectId = :projectId", { projectId });
      } else if (stateId) {
        // If no project, find Project Manager by state
        query.andWhere("user.stateId = :stateId", { stateId });
      }
    }
    // For District Manager - find by state and district
    else if (approverRole === RoleName.DistrictManager) {
      if (stateId) {
        query.andWhere("user.stateId = :stateId", { stateId });
      }
      if (districtId) {
        query.andWhere("user.districtId = :districtId", { districtId });
      }
    }

    return query.getOne();
  }

  /**
   * Get pending approvals for an approver
   * Super Admin can see all pending approvals
   * Other users see approvals assigned to them OR approvals where they have the approver role
   */
  async getPendingApprovals(approverId: string, userRole?: string): Promise<UserApproval[]> {
    // Super Admin can see all pending approvals
    const isSuperAdmin = userRole?.toUpperCase() === RoleName.SuperUser.toUpperCase();
    
    if (isSuperAdmin) {
      // Super Admin sees all pending approvals
      return this.approvalRepository.find({
        where: {
          status: ApprovalStatus.Pending
        },
        relations: ["user", "user.role", "requestedBy", "user.project", "user.state", "user.district", "approver", "approver.role"],
        order: { createdAt: "DESC" }
      });
    }
    
    // For other users, get their role to find approvals they can approve
    const currentUser = await this.userRepository.findOne({
      where: { id: approverId },
      relations: ["role"]
    });
    
    if (!currentUser || !currentUser.role) {
      // If user not found or no role, only return approvals directly assigned to them
      return this.approvalRepository.find({
        where: {
          approverId,
          status: ApprovalStatus.Pending
        },
        relations: ["user", "user.role", "requestedBy", "user.project", "user.state", "user.district", "approver", "approver.role"],
        order: { createdAt: "DESC" }
      });
    }
    
    // Get approvals assigned to this user OR where the user being approved has a role
    // that this user can approve based on hierarchy
    // Example: Project Head (order 1) can approve Project Manager (order 2)
    const currentUserRoleOrder = currentUser.role.hierarchyOrder;
    
    if (currentUserRoleOrder === null) {
      // If current user has no hierarchy order, only return approvals directly assigned to them
      return this.approvalRepository.find({
        where: {
          approverId,
          status: ApprovalStatus.Pending
        },
        relations: ["user", "user.role", "requestedBy", "user.project", "user.state", "user.district", "approver", "approver.role"],
        order: { createdAt: "DESC" }
      });
    }
    
    // Find approvals where:
    // 1. Approval is assigned to this user, OR
    // 2. The user being approved has a role with hierarchyOrder = currentUserRoleOrder + 1
    //    (meaning they need approval from someone with currentUserRoleOrder)
    const requiredOrder = currentUserRoleOrder + 1;
    console.log(`[UserApprovalService.getPendingApprovals] Current user role: ${currentUser.role.name}, hierarchyOrder: ${currentUserRoleOrder}, looking for users with order: ${requiredOrder}`);
    
    const approvals = await this.approvalRepository
      .createQueryBuilder("approval")
      .leftJoinAndSelect("approval.user", "user")
      .leftJoinAndSelect("user.role", "userRole")
      .leftJoinAndSelect("approval.requestedBy", "requestedBy")
      .leftJoinAndSelect("user.project", "project")
      .leftJoinAndSelect("user.state", "state")
      .leftJoinAndSelect("user.district", "district")
      .leftJoinAndSelect("approval.approver", "approver")
      .leftJoinAndSelect("approver.role", "approverRole")
      .where("approval.status = :status", { status: ApprovalStatus.Pending })
      .andWhere(
        "(approval.approverId = :approverId OR (userRole.hierarchyOrder IS NOT NULL AND userRole.hierarchyOrder = :requiredOrder))",
        { approverId, requiredOrder }
      )
      .orderBy("approval.createdAt", "DESC")
      .getMany();
    
    console.log(`[UserApprovalService.getPendingApprovals] Found ${approvals.length} pending approvals for user ${approverId}`);
    return approvals;
  }

  /**
   * Approve a user
   */
  async approveUser(
    approvalId: string,
    approverId: string,
    comments?: string,
    isSuperAdmin?: boolean
  ): Promise<UserApproval> {
    const approval = await this.approvalRepository.findOne({
      where: { id: approvalId },
      relations: ["user", "approver", "user.role"]
    });

    if (!approval) {
      throw new NotFoundException("Approval request not found");
    }

    // Super Admin can approve any user, otherwise check if approver matches
    if (!isSuperAdmin && approval.approverId !== approverId) {
      throw new BadRequestException("You are not authorized to approve this request");
    }

    if (approval.status !== ApprovalStatus.Pending) {
      throw new BadRequestException(`This approval request is already ${approval.status}`);
    }

    // Update approval
    approval.status = ApprovalStatus.Approved;
    approval.comments = comments || null;
    approval.approvedAt = new Date();
    // If Super Admin approves, update the approverId
    if (isSuperAdmin) {
      approval.approverId = approverId;
    }

    // Update user - set approved and activate
    const user = approval.user;
    user.isApproved = true;
    user.isActive = true; // Activate user when approved
    user.approvedAt = new Date();
    user.approvedById = approverId; // Track who approved

    await this.approvalRepository.save(approval);
    await this.userRepository.save(user);

    return approval;
  }

  /**
   * Super Admin can approve any user directly (bypassing hierarchy)
   */
  async approveUserDirectly(
    userId: string,
    approverId: string,
    comments?: string
  ): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ["role"]
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (user.isApproved) {
      throw new BadRequestException("User is already approved");
    }

    // Approve and activate user
    user.isApproved = true;
    user.isActive = true;
    user.approvedAt = new Date();
    user.approvedById = approverId; // Track who approved

    // If there's a pending approval request, mark it as approved
    const pendingApproval = await this.approvalRepository.findOne({
      where: {
        userId: user.id,
        status: ApprovalStatus.Pending
      }
    });

    if (pendingApproval) {
      pendingApproval.status = ApprovalStatus.Approved;
      pendingApproval.comments = comments || null;
      pendingApproval.approvedAt = new Date();
      pendingApproval.approverId = approverId;
      await this.approvalRepository.save(pendingApproval);
    }

    await this.userRepository.save(user);

    return user;
  }

  /**
   * Reject a user
   */
  async rejectUser(
    approvalId: string,
    approverId: string,
    comments: string
  ): Promise<UserApproval> {
    const approval = await this.approvalRepository.findOne({
      where: { id: approvalId },
      relations: ["user", "approver"]
    });

    if (!approval) {
      throw new NotFoundException("Approval request not found");
    }

    if (approval.approverId !== approverId) {
      throw new BadRequestException("You are not authorized to reject this request");
    }

    if (approval.status !== ApprovalStatus.Pending) {
      throw new BadRequestException(`This approval request is already ${approval.status}`);
    }

    if (!comments || comments.trim().length === 0) {
      throw new BadRequestException("Comments are required when rejecting a user");
    }

    // Update approval
    approval.status = ApprovalStatus.Rejected;
    approval.comments = comments;
    approval.rejectedAt = new Date();

    // Deactivate user
    const user = approval.user;
    user.isActive = false;

    await this.approvalRepository.save(approval);
    await this.userRepository.save(user);

    return approval;
  }

  /**
   * Get approval history for a user
   */
  async getUserApprovalHistory(userId: string): Promise<UserApproval[]> {
    return this.approvalRepository.find({
      where: { userId },
      relations: ["approver", "requestedBy"],
      order: { createdAt: "DESC" }
    });
  }

  /**
   * Find users that need approval but don't have pending approval requests
   */
  async findUsersNeedingApprovalRequests(): Promise<User[]> {
    // Get all users that require approval
    const usersNeedingApproval = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.isApproved = :isApproved", { isApproved: false })
      .andWhere("user.isActive = :isActive", { isActive: true })
      .getMany();

    // Filter to only roles that require approval
    const filteredUsers: User[] = [];
    for (const user of usersNeedingApproval) {
      if (await this.requiresApproval(user.role.name)) {
        filteredUsers.push(user);
      }
    }

    // Get all pending approval requests
    const pendingApprovals = await this.approvalRepository.find({
      where: { status: ApprovalStatus.Pending },
      select: ["userId"]
    });

    const usersWithPendingApprovals = new Set(pendingApprovals.map(a => a.userId));

    // Return users that need approval but don't have pending requests
    return filteredUsers.filter(user => !usersWithPendingApprovals.has(user.id));
  }

  /**
   * Create approval request for an existing user (retroactive)
   */
  async createApprovalRequestForExistingUser(
    user: User,
    requestedBy: RequestUser
  ): Promise<UserApproval | null> {
    // Check if approval request already exists
    const existingApproval = await this.approvalRepository.findOne({
      where: {
        userId: user.id,
        status: ApprovalStatus.Pending
      }
    });

    if (existingApproval) {
      return existingApproval;
    }

    // Reload user with relations to ensure we have role, project, state, district
    const userWithRelations = await this.userRepository.findOne({
      where: { id: user.id },
      relations: ["role", "project", "state", "district"]
    });

    if (!userWithRelations) {
      throw new NotFoundException(`User ${user.id} not found`);
    }

    // Use the same logic as createApprovalRequest
    return this.createApprovalRequest(userWithRelations, requestedBy, userWithRelations.projectId);
  }

  /**
   * Sync approval requests for all users that need them
   */
  async syncMissingApprovalRequests(requestedBy: RequestUser): Promise<{ created: number; failed: number }> {
    const usersNeedingApproval = await this.findUsersNeedingApprovalRequests();
    let created = 0;
    let failed = 0;

    for (const user of usersNeedingApproval) {
      try {
        const approval = await this.createApprovalRequestForExistingUser(user, requestedBy);
        if (approval) {
          created++;
        }
      } catch (error: any) {
        console.error(`[UserApprovalService.syncMissingApprovalRequests] Failed to create approval for user ${user.id}: ${error.message}`);
        failed++;
      }
    }

    return { created, failed };
  }
}

