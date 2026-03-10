import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";
import { CreatePanchayatPopMasterDto, UpdatePanchayatPopMasterDto } from "./master-data.dto";
import { MasterDataExtra } from "./master-data-extra.entity";
import { PanchayatPopSupervisorAssignment } from "./panchayat-pop-supervisor-assignment.entity";
import { State } from "../states/state.entity";
import { District } from "../districts/district.entity";
import { User } from "../users/user.entity";
import { RoleName } from "../common/enums/role.enum";

// Get the actual database column names from entity metadata
const getColumnName = (repository: Repository<PanchayatPopMaster>, propertyName: string): string => {
  const metadata = repository.metadata;
  const column = metadata.findColumnWithPropertyName(propertyName);
  return column ? column.databaseName : propertyName;
};

@Injectable()
export class MasterDataService {
  constructor(
    @InjectRepository(PanchayatPopMaster)
    private readonly masterRepository: Repository<PanchayatPopMaster>,
    @InjectRepository(MasterDataExtra)
    private readonly extraRepository: Repository<MasterDataExtra>,
    @InjectRepository(PanchayatPopSupervisorAssignment)
    private readonly assignmentRepository: Repository<PanchayatPopSupervisorAssignment>,
    @InjectRepository(State)
    private readonly stateRepository: Repository<State>,
    @InjectRepository(District)
    private readonly districtRepository: Repository<District>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>
  ) {}

  async create(dto: CreatePanchayatPopMasterDto): Promise<PanchayatPopMaster> {
    // Generate unique ID: 2 digit state + 2 digit district + 2 digit panchayat + unique number
    const uniqueId = await this.generateUniqueId(dto);
    
    const master = this.masterRepository.create({
      ...dto,
      uniqueId,
      extras: dto.extras?.map((extra) => this.extraRepository.create(extra)) ?? []
    });
    return this.masterRepository.save(master);
  }

  private async generateUniqueId(dto: CreatePanchayatPopMasterDto): Promise<string> {
    // Get state code (2 digits) - COMPULSORY
    const state = await this.stateRepository.findOne({ where: { id: dto.stateId } });
    if (!state?.code) {
      throw new Error("State code is required for unique ID generation");
    }
    const stateCode = this.padToTwoDigits(state.code);

    // Get district code (2 digits) - COMPULSORY - try from extras first, then from district entity
    let districtCode = "";
    const districtCodeExtra = dto.extras?.find(extra => extra.key === "districtCode")?.value;
    if (districtCodeExtra) {
      districtCode = this.padToTwoDigits(districtCodeExtra);
    } else {
      const district = await this.districtRepository.findOne({ where: { id: dto.districtId } });
      if (district?.code) {
        districtCode = this.padToTwoDigits(district.code);
      }
    }
    
    if (!districtCode) {
      throw new Error("District code is required for unique ID generation");
    }

    // Get panchayat code (2 digits) - COMPULSORY - use sequential number based on existing unique panchayats in same state+district
    const existingPanchayats = await this.masterRepository
      .createQueryBuilder("master")
      .select("DISTINCT master.gramPanchayat", "gramPanchayat")
      .where("master.stateId = :stateId", { stateId: dto.stateId })
      .andWhere("master.districtId = :districtId", { districtId: dto.districtId })
      .getRawMany();
    
    const uniquePanchayats = existingPanchayats.map(p => p.gramPanchayat).filter(Boolean);
    const panchayatIndex = uniquePanchayats.indexOf(dto.gramPanchayat);
    const panchayatCode = panchayatIndex >= 0 
      ? this.padToTwoDigits(String(panchayatIndex + 1))
      : this.padToTwoDigits(String(uniquePanchayats.length + 1));

    // Get unique sequential number for this specific state+district+panchayat combination
    const existingRecords = await this.masterRepository.count({
      where: {
        stateId: dto.stateId,
        districtId: dto.districtId,
        gramPanchayat: dto.gramPanchayat
      }
    });
    const uniqueNumber = this.padToTwoDigits(String(existingRecords + 1));

    return `${stateCode}${districtCode}${panchayatCode}${uniqueNumber}`;
  }

  private padToTwoDigits(value: string): string {
    // Extract numeric part and pad to 2 digits
    const numeric = value.replace(/\D/g, "");
    if (!numeric) return "00";
    const num = parseInt(numeric, 10);
    if (isNaN(num)) return "00";
    return String(num).padStart(2, "0").slice(-2);
  }

  async findAll(stateId?: string, districtId?: string): Promise<PanchayatPopMaster[]> {
    console.log(`[MasterDataService.findAll] Fetching records with filters:`, { stateId, districtId });
    
    // Use query builder to explicitly load supervisors even if soft-deleted
    const queryBuilder = this.masterRepository
      .createQueryBuilder("master")
      .leftJoinAndSelect("master.extras", "extras")
      .leftJoinAndSelect("master.supervisorAssignments", "assignments")
      .leftJoinAndSelect("assignments.supervisor", "supervisor")
      .orderBy("master.createdAt", "DESC");
    
    if (stateId) {
      queryBuilder.where("master.stateId = :stateId", { stateId });
    }
    if (districtId) {
      if (stateId) {
        queryBuilder.andWhere("master.districtId = :districtId", { districtId });
      } else {
        queryBuilder.where("master.districtId = :districtId", { districtId });
      }
    }
    
    const records = await queryBuilder.getMany();
    
    console.log(`[MasterDataService.findAll] Found ${records.length} records`);
    
    // Manually populate supervisors if they're null (might be soft-deleted)
    // TypeORM doesn't load soft-deleted entities in relations by default
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      if (record.supervisorAssignments && record.supervisorAssignments.length > 0) {
        console.log(`[MasterDataService.findAll] Record ${index} (ID: ${record.id}) has ${record.supervisorAssignments.length} assignments`);
        
        for (let assignIndex = 0; assignIndex < record.supervisorAssignments.length; assignIndex++) {
          const assignment = record.supervisorAssignments[assignIndex];
          
          // If supervisor is null, try to load it manually (including soft-deleted)
          if (!assignment.supervisor) {
            console.log(`[MasterDataService.findAll] Assignment ${assignIndex} has null supervisor, attempting to load manually...`);
            const supervisor = await this.userRepository
              .createQueryBuilder("user")
              .withDeleted()
              .where("user.id = :supervisorId", { supervisorId: assignment.supervisorId })
              .getOne();
            
            if (supervisor) {
              console.log(`[MasterDataService.findAll] Successfully loaded supervisor ${supervisor.id} (soft-deleted: ${!!(supervisor as any).deletedAt})`);
              // Manually assign the supervisor to the assignment
              assignment.supervisor = supervisor;
            } else {
              console.warn(`[MasterDataService.findAll] Supervisor ${assignment.supervisorId} not found in database!`);
            }
          }
          
          // Log assignment details
          console.log(`  Assignment ${assignIndex}:`, {
            masterId: assignment.masterId,
            supervisorId: assignment.supervisorId,
            supervisor: assignment.supervisor ? {
              id: assignment.supervisor.id,
              firstName: assignment.supervisor.firstName,
              lastName: assignment.supervisor.lastName,
              username: assignment.supervisor.username,
              stateId: assignment.supervisor.stateId,
              isSoftDeleted: !!(assignment.supervisor as any).deletedAt
            } : null,
            supervisorIsNull: assignment.supervisor === null,
            supervisorIsUndefined: assignment.supervisor === undefined
          });
        }
      } else {
        console.log(`[MasterDataService.findAll] Record ${index} (ID: ${record.id}) has no supervisor assignments`);
      }
    }
    
    return records;
  }

  async findOne(id: string): Promise<PanchayatPopMaster> {
    console.log(`[MasterDataService.findOne] Fetching record with ID: ${id}`);
    
    // Use query builder to explicitly load supervisors even if soft-deleted
    const master = await this.masterRepository
      .createQueryBuilder("master")
      .leftJoinAndSelect("master.extras", "extras")
      .leftJoinAndSelect("master.supervisorAssignments", "assignments")
      .leftJoinAndSelect("assignments.supervisor", "supervisor")
      .where("master.id = :id", { id })
      .getOne();
    
    if (!master) {
      console.log(`[MasterDataService.findOne] Record not found for ID: ${id}`);
      throw new NotFoundException("Master data not found");
    }
    
    console.log(`[MasterDataService.findOne] Found record with ${master.supervisorAssignments?.length || 0} assignments`);
    if (master.supervisorAssignments && master.supervisorAssignments.length > 0) {
      for (let index = 0; index < master.supervisorAssignments.length; index++) {
        const assignment = master.supervisorAssignments[index];
        
        // If supervisor is null, try to load it manually (including soft-deleted)
        if (!assignment.supervisor) {
          console.log(`[MasterDataService.findOne] Assignment ${index} has null supervisor, attempting to load manually...`);
          const supervisor = await this.userRepository
            .createQueryBuilder("user")
            .withDeleted()
            .where("user.id = :supervisorId", { supervisorId: assignment.supervisorId })
            .getOne();
          
          if (supervisor) {
            console.log(`[MasterDataService.findOne] Successfully loaded supervisor ${supervisor.id} (soft-deleted: ${!!(supervisor as any).deletedAt})`);
            // Manually assign the supervisor to the assignment
            assignment.supervisor = supervisor;
          } else {
            console.warn(`[MasterDataService.findOne] Supervisor ${assignment.supervisorId} not found in database!`);
          }
        }
        
        // Log assignment details
        console.log(`  Assignment ${index}:`, {
          masterId: assignment.masterId,
          supervisorId: assignment.supervisorId,
          supervisor: assignment.supervisor ? {
            id: assignment.supervisor.id,
            firstName: assignment.supervisor.firstName,
            lastName: assignment.supervisor.lastName,
            username: assignment.supervisor.username,
            isSoftDeleted: !!(assignment.supervisor as any).deletedAt
          } : null,
          supervisorIsNull: assignment.supervisor === null,
          supervisorIsUndefined: assignment.supervisor === undefined
        });
      }
    }
    
    return master;
  }

  async update(id: string, dto: UpdatePanchayatPopMasterDto): Promise<PanchayatPopMaster> {
    const master = await this.findOne(id);
    Object.assign(master, dto);
    if (dto.extras) {
      master.extras = dto.extras.map((extra) => this.extraRepository.create(extra));
    }
    return this.masterRepository.save(master);
  }

  async remove(id: string): Promise<void> {
    const master = await this.findOne(id);
    await this.masterRepository.softRemove(master);
  }

  async removeAll(stateId?: string, districtId?: string): Promise<{ deleted: number }> {
    const queryBuilder = this.masterRepository.createQueryBuilder().delete();
    const stateColumn = getColumnName(this.masterRepository, "stateId");
    const districtColumn = getColumnName(this.masterRepository, "districtId");
    
    if (stateId) {
      queryBuilder.where(`${stateColumn} = :stateId`, { stateId });
    }
    if (districtId) {
      if (stateId) {
        queryBuilder.andWhere(`${districtColumn} = :districtId`, { districtId });
      } else {
        queryBuilder.where(`${districtColumn} = :districtId`, { districtId });
      }
    }
    
    const result = await queryBuilder.execute();
    return { deleted: result.affected ?? 0 };
  }

  async getBlocks(stateId?: string, districtId?: string): Promise<string[]> {
    const where = {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    };
    const rows = await this.masterRepository.find({
      where,
      select: ["block"]
    });
    const blocks = new Set(rows.map(row => row.block).filter(Boolean));
    return Array.from(blocks).sort();
  }

  async getOltLocations(stateId?: string, districtId?: string): Promise<string[]> {
    const where = {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    };
    const rows = await this.masterRepository.find({
      where,
      select: ["popName"]
    });
    const locations = new Set(rows.map(row => row.popName).filter(Boolean));
    return Array.from(locations).sort();
  }

  async getPanchayatNames(stateId?: string, districtId?: string, block?: string): Promise<string[]> {
    const where: Record<string, unknown> = {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {}),
      ...(block ? { block } : {})
    };
    const rows = await this.masterRepository.find({
      where,
      select: ["gramPanchayat"]
    });
    const panchayats = new Set(rows.map(row => row.gramPanchayat).filter(Boolean));
    return Array.from(panchayats).sort();
  }

  async getDistrictCode(stateId: string, districtId: string): Promise<string | null> {
    const row = await this.masterRepository.findOne({
      where: { stateId, districtId },
      relations: ["extras"]
    });
    if (!row) return null;
    const districtCode = row.extras?.find(extra => extra.key === "districtCode");
    return districtCode?.value || null;
  }

  async getBlockCode(stateId: string, districtId: string, block: string): Promise<string | null> {
    const row = await this.masterRepository.findOne({
      where: { stateId, districtId, block },
      relations: ["extras"]
    });
    if (!row) return null;
    const blockCode = row.extras?.find(extra => extra.key === "blockCode");
    return blockCode?.value || null;
  }

  async getLgdCode(stateId: string, districtId: string, block: string, panchayatName: string): Promise<string | null> {
    const row = await this.masterRepository.findOne({
      where: { stateId, districtId, block, gramPanchayat: panchayatName },
      relations: ["extras"]
    });
    if (!row) return null;
    const lgdCode = row.extras?.find(extra => extra.key === "lgdCode");
    return lgdCode?.value || null;
  }

  async getSupervisorsByState(stateId: string): Promise<Array<{ id: string; firstName: string; lastName: string; username: string; stateId: string }>> {
    console.log(`[getSupervisorsByState] Fetching supervisors for stateId: ${stateId}`);
    console.log(`[getSupervisorsByState] RoleName.Supervisor value: "${RoleName.Supervisor}"`);
    console.log(`[getSupervisorsByState] Using case-insensitive comparison for role name`);
    
    // First, check if user "TonyS" exists (for debugging)
    const tonyUser = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("LOWER(user.username) = LOWER(:username)", { username: "TonyS" })
      .getOne();
    
    if (tonyUser) {
      console.log(`[getSupervisorsByState] Found user TonyS:`, {
        id: tonyUser.id,
        username: tonyUser.username,
        firstName: tonyUser.firstName,
        lastName: tonyUser.lastName,
        stateId: tonyUser.stateId,
        isActive: tonyUser.isActive,
        isApproved: tonyUser.isApproved,
        roleId: tonyUser.roleId,
        roleName: tonyUser.role?.name,
        roleNameMatches: tonyUser.role?.name?.toLowerCase() === RoleName.Supervisor.toLowerCase(),
        stateIdMatches: tonyUser.stateId === stateId
      });
    } else {
      console.log(`[getSupervisorsByState] User TonyS not found`);
    }
    
    // Check all users with Supervisor role (without filters) - use case-insensitive comparison
    const allSupervisorsNoFilter = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .getMany();
    
    console.log(`[getSupervisorsByState] All users with Supervisor role (no filters): ${allSupervisorsNoFilter.length}`);
    allSupervisorsNoFilter.forEach((s, idx) => {
      console.log(`  Supervisor ${idx}:`, {
        id: s.id,
        username: s.username,
        name: `${s.firstName} ${s.lastName}`,
        stateId: s.stateId,
        isActive: s.isActive,
        isApproved: s.isApproved,
        roleName: s.role?.name
      });
    });
    
    // First, let's check if there are any supervisors at all with this role (active and approved) - use case-insensitive comparison
    const allSupervisorsCheck = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .andWhere("user.isActive = :isActive", { isActive: true })
      .andWhere("user.isApproved = :isApproved", { isApproved: true })
      .getMany();
    
    console.log(`[getSupervisorsByState] Total active/approved supervisors: ${allSupervisorsCheck.length}`);
    console.log(`[getSupervisorsByState] Supervisors with stateIds:`, allSupervisorsCheck.map(s => ({
      id: s.id,
      name: `${s.firstName} ${s.lastName}`,
      username: s.username,
      stateId: s.stateId,
      roleName: s.role?.name
    })));
    
    // Check users with matching stateId (without role filter)
    const usersWithStateId = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.stateId = :stateId", { stateId })
      .getMany();
    
    console.log(`[getSupervisorsByState] All users with stateId ${stateId}: ${usersWithStateId.length}`);
    usersWithStateId.forEach((u, idx) => {
      console.log(`  User ${idx}:`, {
        id: u.id,
        username: u.username,
        name: `${u.firstName} ${u.lastName}`,
        roleName: u.role?.name,
        isActive: u.isActive,
        isApproved: u.isApproved,
        isSupervisor: u.role?.name?.toLowerCase() === RoleName.Supervisor.toLowerCase()
      });
    });
    
    // Now get supervisors for the specific state - use case-insensitive comparison
    const supervisors = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.stateId = :stateId", { stateId })
      .andWhere("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .andWhere("user.isActive = :isActive", { isActive: true })
      .andWhere("user.isApproved = :isApproved", { isApproved: true })
      .getMany();
    
    console.log(`[getSupervisorsByState] Found ${supervisors.length} supervisors for state ${stateId}:`, supervisors.map(s => ({
      id: s.id,
      name: `${s.firstName} ${s.lastName}`,
      username: s.username,
      stateId: s.stateId,
      roleName: s.role?.name,
      isActive: s.isActive,
      isApproved: s.isApproved
    })));
    
    // Map to ensure stateId is included
    const result = supervisors.map(s => ({
      id: s.id,
      firstName: s.firstName,
      lastName: s.lastName,
      username: s.username,
      stateId: s.stateId || stateId // Ensure stateId is always present
    }));
    
    console.log(`[getSupervisorsByState] Returning ${result.length} supervisors with stateId`);
    return result;
  }

  async assignToSupervisor(masterId: string, supervisorId: string): Promise<PanchayatPopMaster> {
    const master = await this.findOne(masterId);
    // Use case-insensitive comparison for role name
    const supervisor = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.id = :supervisorId", { supervisorId })
      .andWhere("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .getOne();
    if (!supervisor) {
      throw new NotFoundException("Supervisor not found");
    }
    // Verify supervisor is from the same state as the record
    if (supervisor.stateId !== master.stateId) {
      throw new NotFoundException("Supervisor must be from the same state as the record");
    }
    
    // Check if assignment already exists
    const existingAssignment = await this.assignmentRepository.findOne({
      where: { masterId, supervisorId }
    });
    
    if (!existingAssignment) {
      // Create new assignment
      const assignment = this.assignmentRepository.create({
        masterId,
        supervisorId
      });
      await this.assignmentRepository.save(assignment);
    }
    
    return this.findOne(masterId);
  }

  async removeSupervisorAssignment(masterId: string, supervisorId: string): Promise<PanchayatPopMaster> {
    await this.assignmentRepository.delete({ masterId, supervisorId });
    return this.findOne(masterId);
  }

  async findAssignedToSupervisor(supervisorId: string): Promise<PanchayatPopMaster[]> {
    console.log(`[MasterDataService] ========== findAssignedToSupervisor START ==========`);
    console.log(`[MasterDataService] supervisorId: ${supervisorId}`);
    
    // Find all master records assigned to this supervisor
    const assignments = await this.assignmentRepository.find({
      where: { supervisorId },
      relations: ["master", "master.extras", "master.supervisorAssignments"]
    });

    console.log(`[MasterDataService] Found ${assignments.length} assignments for supervisor ${supervisorId}`);
    
    // Check for specific unique ID 00642201
    const targetUniqueId = "00642201";
    let foundTarget = false;
    
    assignments.forEach((assignment, index) => {
      const uniqueId = assignment.master?.uniqueId || 'N/A';
      const isTarget = uniqueId === targetUniqueId;
      if (isTarget) {
        foundTarget = true;
        console.log(`[MasterDataService] ✓✓✓ FOUND TARGET UNIQUE ID ${targetUniqueId} in Assignment ${index + 1} ✓✓✓`);
      }
      console.log(`[MasterDataService] Assignment ${index + 1}: masterId=${assignment.masterId}, uniqueId=${uniqueId}${isTarget ? ' <--- TARGET' : ''}`);
    });

    if (!foundTarget && assignments.length > 0) {
      console.log(`[MasterDataService] ⚠️ WARNING: Target unique ID ${targetUniqueId} NOT FOUND in assignments`);
    }

    // Extract unique master records
    const masterIds = new Set(assignments.map(a => a.masterId));
    console.log(`[MasterDataService] Unique master IDs (${masterIds.size}): ${Array.from(masterIds).join(', ')}`);
    
    const masters = await this.masterRepository.find({
      where: Array.from(masterIds).map(id => ({ id })),
      relations: ["extras", "supervisorAssignments", "supervisorAssignments.supervisor"],
      order: { createdAt: "DESC" }
    });

    console.log(`[MasterDataService] Returning ${masters.length} master records`);
    
    // Check if target unique ID is in the returned masters
    const targetMaster = masters.find(m => m.uniqueId === targetUniqueId);
    if (targetMaster) {
      console.log(`[MasterDataService] ✓✓✓ TARGET UNIQUE ID ${targetUniqueId} FOUND in returned masters ✓✓✓`);
      console.log(`[MasterDataService] Target master details:`, {
        id: targetMaster.id,
        uniqueId: targetMaster.uniqueId,
        stateId: targetMaster.stateId,
        districtId: targetMaster.districtId,
        block: targetMaster.block,
        panchayat: targetMaster.gramPanchayat,
        popName: targetMaster.popName,
        extrasCount: targetMaster.extras?.length || 0
      });
    } else {
      console.log(`[MasterDataService] ⚠️ WARNING: Target unique ID ${targetUniqueId} NOT FOUND in returned masters`);
      console.log(`[MasterDataService] Available unique IDs: ${masters.map(m => m.uniqueId).join(', ')}`);
    }
    
    masters.forEach((master, index) => {
      const isTarget = master.uniqueId === targetUniqueId;
      console.log(`[MasterDataService] Master ${index + 1}: id=${master.id}, uniqueId=${master.uniqueId}${isTarget ? ' <--- TARGET' : ''}, stateId=${master.stateId}, districtId=${master.districtId}, block=${master.block}, panchayat=${master.gramPanchayat}`);
    });

    console.log(`[MasterDataService] ========== findAssignedToSupervisor END ==========`);
    return masters;
  }
}

