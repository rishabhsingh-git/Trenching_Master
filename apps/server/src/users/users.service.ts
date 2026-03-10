import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { ILike, Repository } from "typeorm";
import * as bcrypt from "bcryptjs";
import { User } from "./user.entity";
import { DistrictManagerAssignment } from "./district-manager-assignment.entity";
import { CreateUserDto, UpdateUserDto } from "./users.dto";
import { RolesService } from "../roles/roles.service";
import { RoleName } from "../common/enums/role.enum";
import { RequestUser } from "../common/types/request-user";
import { DistrictsService } from "../districts/districts.service";
import { OtpService } from "../otp/otp.service";
import { UserApprovalService } from "./user-approval.service";

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(DistrictManagerAssignment)
    private readonly assignmentRepository: Repository<DistrictManagerAssignment>,
    private readonly rolesService: RolesService,
    private readonly districtsService: DistrictsService,
    private readonly otpService: OtpService,
    private readonly userApprovalService: UserApprovalService
  ) {}

  async create(dto: CreateUserDto, createdById?: string): Promise<User> {
    console.log(`[UsersService.create] Starting user creation - Username: ${dto.username}, Phone: ${dto.phone}`);
    // Normalize phone number early
    const normalizedPhone = dto.phone.replace(/\D/g, "");
    console.log(`[UsersService.create] Normalized phone: ${normalizedPhone}`);
    if (normalizedPhone.length !== 10) {
      console.error(`[UsersService.create] Invalid phone length: ${normalizedPhone.length}`);
      throw new BadRequestException("Phone number must be exactly 10 digits");
    }

    // Phone number is mandatory, so always verify OTP
    if (!dto.phoneVerificationToken) {
      console.error(`[UsersService.create] Missing phone verification token`);
      throw new BadRequestException("Phone verification token is required");
    }
    console.log(`[UsersService.create] Verification token provided: ${dto.phoneVerificationToken.substring(0, 8)}...`);

    console.log(`[UsersService.create] Checking phone verification`);
    const isVerified = await this.otpService.isPhoneVerified(normalizedPhone, dto.phoneVerificationToken);
    console.log(`[UsersService.create] Phone verification result: ${isVerified}`);
    if (!isVerified) {
      console.error(`[UsersService.create] Phone not verified`);
      throw new BadRequestException("Phone number is not verified. Please verify your phone number before creating the user.");
    }
    console.log(`[UsersService.create] Phone verified, proceeding with user creation`);

    // Check for existing user by username (case-insensitive) including soft-deleted users
    const existing = await this.usersRepository
      .createQueryBuilder("user")
      .withDeleted()
      .where("LOWER(user.username) = LOWER(:username)", { username: dto.username })
      .getOne();
    
    if (existing) {
      if (existing.deletedAt) {
        throw new BadRequestException(`Username "${dto.username}" already exists but was deleted. Please restore the existing user or use a different username.`);
      }
      throw new BadRequestException("Username already exists");
    }
    
    // Check for existing user by email (case-insensitive) including soft-deleted users (only if email is provided)
    if (dto.email) {
      const existingEmail = await this.usersRepository
        .createQueryBuilder("user")
        .withDeleted()
        .where("LOWER(user.email) = LOWER(:email)", { email: dto.email })
        .getOne();
      
      if (existingEmail) {
        if (existingEmail.deletedAt) {
          throw new BadRequestException(`Email "${dto.email}" already exists but was deleted. Please restore the existing user or use a different email.`);
        }
        throw new BadRequestException("Email already exists");
      }
    }

    // Check for existing user by phone number (including soft-deleted users)
    // Use PostgreSQL regexp_replace to normalize phone numbers in the query
    // This removes all non-digit characters and compares
    const existingPhoneUser = await this.usersRepository
      .createQueryBuilder("user")
      .withDeleted()
      .where("user.phone IS NOT NULL")
      .andWhere("REGEXP_REPLACE(user.phone, '[^0-9]', '', 'g') = :normalizedPhone", { normalizedPhone })
      .getOne();
    
    if (existingPhoneUser) {
      if (existingPhoneUser.deletedAt) {
        throw new BadRequestException(`Phone number "${dto.phone}" already exists but was deleted. Please restore the existing user or use a different phone number.`);
      }
      throw new BadRequestException("Phone number already exists");
    }
    
    // Verify role exists
    const role = await this.rolesService.findOne(dto.roleId);
    if (!role) {
      throw new BadRequestException("Role not found");
    }
    
    if (dto.districtId) {
      const district = await this.districtsService.findOne(dto.districtId);
      if (dto.stateId && dto.stateId !== district.stateId) {
        throw new BadRequestException("District does not belong to selected state");
      }
      dto.stateId = dto.stateId ?? district.stateId;
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    
    try {
      const user = this.usersRepository.create({
        username: dto.username.trim(),
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        email: dto.email?.trim().toLowerCase() || null,
        phone: normalizedPhone,
        passwordHash,
        roleId: dto.roleId,
        projectId: dto.projectId ?? null,
        stateId: dto.stateId ?? null,
        districtId: dto.districtId ?? null,
        createdById: createdById ?? null,
        isActive: false, // Users are inactive by default until approved
        isApproved: false // Users are not approved by default
      });
      const savedUser = await this.usersRepository.save(user);
      
      // Create District Manager assignments if this is a District Manager
      const role = await this.rolesService.findOne(dto.roleId);
      if (role?.name === RoleName.DistrictManager && dto.districtAssignments && dto.districtAssignments.length > 0) {
        const assignments: DistrictManagerAssignment[] = [];
        
        for (const districtId of dto.districtAssignments) {
          // If blockAssignments and panchayatAssignments are provided, create specific assignments
          if (dto.blockAssignments && dto.blockAssignments.length > 0) {
            for (const blockName of dto.blockAssignments) {
              if (dto.panchayatAssignments && dto.panchayatAssignments.length > 0) {
                // Create assignment for each panchayat
                for (const panchayatName of dto.panchayatAssignments) {
                  assignments.push(
                    this.assignmentRepository.create({
                      districtManagerId: savedUser.id,
                      districtId,
                      blockName,
                      panchayatName
                    })
                  );
                }
              } else {
                // Create assignment for block only (all panchayats in block)
                assignments.push(
                  this.assignmentRepository.create({
                    districtManagerId: savedUser.id,
                    districtId,
                    blockName,
                    panchayatName: null
                  })
                );
              }
            }
          } else {
            // Create assignment for district only (all blocks and panchayats in district)
            assignments.push(
              this.assignmentRepository.create({
                districtManagerId: savedUser.id,
                districtId,
                blockName: null,
                panchayatName: null
              })
            );
          }
        }
        
        if (assignments.length > 0) {
          await this.assignmentRepository.save(assignments);
        }
      }
      
      // Reload with relations to include project, state, district, role
      const userWithRelations = await this.usersRepository.findOne({
        where: { id: savedUser.id },
        relations: ["role", "state", "district", "project"]
      }) || savedUser;
      
      // Create approval request if needed (will be handled by controller with actor info)
      // Approval is mandatory for all users created under a project, regardless of creator
      
      return userWithRelations;
    } catch (error: any) {
      // Handle duplicate key errors gracefully
      if (error?.code === "23505" || error?.message?.includes("duplicate key")) {
        if (error?.message?.includes("username") || error?.constraint?.includes("username")) {
          throw new BadRequestException("Username already exists");
        }
        if (error?.message?.includes("email") || error?.constraint?.includes("email")) {
          throw new BadRequestException("Email already exists");
        }
        throw new BadRequestException("A user with this information already exists");
      }
      throw error;
    }
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find({ order: { createdAt: "DESC" } });
  }

  async findAllForActor(actor: RequestUser): Promise<User[]> {
    const query = this.usersRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .leftJoinAndSelect("user.state", "state")
      .leftJoinAndSelect("user.district", "district")
      .leftJoinAndSelect("user.project", "project")
      .leftJoinAndSelect("user.createdBy", "createdBy")
      .where("user.id != :actorId", { actorId: actor.id })
      .orderBy("user.createdAt", "DESC");

    // SuperUser can see all users (except themselves, already filtered above)
    // Other roles can only see users they created
    if (actor.role !== RoleName.SuperUser) {
      // Show users created by the current user (primary filter)
      query.andWhere("user.createdById = :createdById", { createdById: actor.id });
      query.andWhere("role.name != :superRole", { superRole: RoleName.SuperUser });
      // Additional scoping based on state/district (still applies to created users)
      if (actor.stateId) {
        query.andWhere("user.stateId = :stateId", { stateId: actor.stateId });
      }
      if (actor.role === RoleName.DistrictManager || actor.role === RoleName.Supervisor) {
        if (actor.districtId) {
          query.andWhere("user.districtId = :districtId", { districtId: actor.districtId });
        }
      }
    }

    return query.getMany();
  }

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  async findByUsername(username: string): Promise<User | null> {
    const normalized = username.trim();
    return this.usersRepository.findOne({
      where: { username: ILike(normalized) }
    });
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    Object.assign(user, dto);
    const savedUser = await this.usersRepository.save(user);
    // Reload with relations to include project, state, district, role
    return this.usersRepository.findOne({
      where: { id: savedUser.id },
      relations: ["role", "state", "district", "project"]
    }) || savedUser;
  }

  async remove(id: string, actorRole?: string): Promise<void> {
    const user = await this.findById(id);
    
    // Only SuperAdmin can delete Project Head users
    const userRoleUpper = user.role.name.toUpperCase();
    const isProjectHead = userRoleUpper === RoleName.ProjectHead.toUpperCase();
    const isSuperUser = userRoleUpper === RoleName.SuperUser.toUpperCase();
    
    // Prevent deletion of SuperUser role
    if (isSuperUser) {
      throw new BadRequestException("Super User cannot be deleted");
    }
    
    // Only SuperAdmin can delete Project Head
    if (isProjectHead) {
      const actorRoleUpper = actorRole?.toUpperCase();
      if (actorRoleUpper !== RoleName.SuperUser.toUpperCase()) {
        throw new BadRequestException("Project Head can only be deleted by SuperAdmin");
      }
    }
    
    // Hard delete - permanently remove from database
    await this.usersRepository.remove(user);
  }

  async restore(id: string): Promise<User> {
    // Find user including soft-deleted ones
    const user = await this.usersRepository.findOne({
      where: { id },
      withDeleted: true,
      relations: ["role", "state", "district", "project"]
    });
    
    if (!user) {
      throw new NotFoundException("User not found");
    }
    
    if (!user.deletedAt) {
      throw new BadRequestException("User is not deleted");
    }
    
    // Restore the user
    await this.usersRepository.restore(id);
    
    // Reload with relations
    return this.usersRepository.findOne({
      where: { id },
      relations: ["role", "state", "district", "project"]
    }) || user;
  }
}

