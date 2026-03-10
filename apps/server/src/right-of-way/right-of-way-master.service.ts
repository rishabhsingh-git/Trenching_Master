import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { RightOfWayMaster } from "./right-of-way-master.entity";
import { CreateRightOfWayMasterDto } from "./right-of-way-master.dto";
import { RightOfWaySupervisorAssignment } from "./right-of-way-supervisor-assignment.entity";
import { User } from "../users/user.entity";
import { State } from "../states/state.entity";
import { RoleName } from "../common/enums/role.enum";

// Get the actual database column names from entity metadata
const getColumnName = (repository: Repository<RightOfWayMaster>, propertyName: string): string => {
  const metadata = repository.metadata;
  const column = metadata.findColumnWithPropertyName(propertyName);
  return column ? column.databaseName : propertyName;
};

@Injectable()
export class RightOfWayMasterService {
  constructor(
    @InjectRepository(RightOfWayMaster)
    private readonly masterRepository: Repository<RightOfWayMaster>,
    @InjectRepository(RightOfWaySupervisorAssignment)
    private readonly assignmentRepository: Repository<RightOfWaySupervisorAssignment>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(State)
    private readonly stateRepository: Repository<State>
  ) {}

  async findAll(stateId?: string, districtId?: string): Promise<RightOfWayMaster[]> {
    const where: Record<string, unknown> = {};
    if (stateId) {
      where.stateId = stateId;
    }
    if (districtId) {
      where.districtId = districtId;
    }
    const rows = await this.masterRepository.find({
      where: Object.keys(where).length > 0 ? where : undefined,
      relations: ["supervisorAssignments", "supervisorAssignments.supervisor"],
      order: { createdAt: "DESC" }
    });
    console.log("ROW master query", { stateId, districtId, count: rows.length });
    
    // Manually populate supervisors if they're null (might be soft-deleted)
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      if (row.supervisorAssignments && row.supervisorAssignments.length > 0) {
        for (let assignIndex = 0; assignIndex < row.supervisorAssignments.length; assignIndex++) {
          const assignment = row.supervisorAssignments[assignIndex];
          if (!assignment.supervisor) {
            const supervisor = await this.userRepository
              .createQueryBuilder("user")
              .withDeleted()
              .where("user.id = :supervisorId", { supervisorId: assignment.supervisorId })
              .getOne();
            if (supervisor) {
              assignment.supervisor = supervisor;
            }
          }
        }
      }
    }
    
    return rows;
  }

  private async generateSpanId(stateId: string, fromGpName?: string | null, toGpName?: string | null): Promise<string> {
    // Get state code
    const state = await this.stateRepository.findOne({ where: { id: stateId } });
    const stateCode = state?.code ? state.code.replace(/\D/g, "").slice(0, 2).padStart(2, "0") : "00";
    
    // Use fromGpName or toGpName (prefer fromGpName)
    const gpName = (fromGpName || toGpName || "").replace(/\s+/g, "").toUpperCase().slice(0, 3).padEnd(3, "X");
    
    // Generate unique spanId - keep trying until we get a unique one
    let attempts = 0;
    const maxAttempts = 100;
    while (attempts < maxAttempts) {
      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const candidateSpanId = `${stateCode}${gpName}${randomNum}`;
      
      // Check if this spanId already exists
      const existing = await this.masterRepository.findOne({
        where: { spanId: candidateSpanId }
      });
      
      if (!existing) {
        return candidateSpanId;
      }
      
      attempts++;
    }
    
    // Fallback: use timestamp if we can't find a unique random number
    const timestamp = Date.now().toString().slice(-4);
    return `${stateCode}${gpName}${timestamp}`;
  }

  private async generateTrenchId(): Promise<string> {
    // Generate unique trenchId - keep trying until we get a unique one
    let attempts = 0;
    const maxAttempts = 100;
    while (attempts < maxAttempts) {
      const randomNum = Math.floor(100000 + Math.random() * 900000);
      const candidateTrenchId = `=TH${randomNum}`;
      
      // Check if this trenchId already exists
      const existing = await this.masterRepository.findOne({
        where: { trenchId: candidateTrenchId }
      });
      
      if (!existing) {
        return candidateTrenchId;
      }
      
      attempts++;
    }
    
    // Fallback: use timestamp if we can't find a unique random number
    const timestamp = Date.now().toString().slice(-6);
    return `=TH${timestamp}`;
  }

  async create(dto: CreateRightOfWayMasterDto): Promise<RightOfWayMaster> {
    // Auto-generate spanId if not provided
    if (!dto.spanId) {
      dto.spanId = await this.generateSpanId(dto.stateId, dto.fromGpName, dto.toGpName);
    }
    
    // Auto-generate trenchId if not provided
    if (!dto.trenchId) {
      dto.trenchId = await this.generateTrenchId();
    }
    
    const master = this.masterRepository.create(dto);
    const saved = await this.masterRepository.save(master);
    return this.findOne(saved.id);
  }

  async findOne(id: string): Promise<RightOfWayMaster> {
    const master = await this.masterRepository.findOne({
      where: { id },
      relations: ["supervisorAssignments", "supervisorAssignments.supervisor"]
    });
    
    if (!master) {
      throw new NotFoundException("Right of Way master data not found");
    }
    
    // Manually populate supervisors if they're null
    if (master.supervisorAssignments && master.supervisorAssignments.length > 0) {
      for (let index = 0; index < master.supervisorAssignments.length; index++) {
        const assignment = master.supervisorAssignments[index];
        if (!assignment.supervisor) {
          const supervisor = await this.userRepository
            .createQueryBuilder("user")
            .withDeleted()
            .where("user.id = :supervisorId", { supervisorId: assignment.supervisorId })
            .getOne();
          if (supervisor) {
            assignment.supervisor = supervisor;
          }
        }
      }
    }
    
    return master;
  }

  async getSupervisorsByState(stateId: string): Promise<Array<{ id: string; firstName: string; lastName: string; username: string; stateId: string }>> {
    const supervisors = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.stateId = :stateId", { stateId })
      .andWhere("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .andWhere("user.isActive = :isActive", { isActive: true })
      .andWhere("user.isApproved = :isApproved", { isApproved: true })
      .getMany();
    
    return supervisors.map(s => ({
      id: s.id,
      firstName: s.firstName,
      lastName: s.lastName,
      username: s.username,
      stateId: s.stateId || stateId
    }));
  }

  async assignToSupervisor(masterId: string, supervisorId: string): Promise<RightOfWayMaster> {
    const master = await this.findOne(masterId);
    const supervisor = await this.userRepository
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.id = :supervisorId", { supervisorId })
      .andWhere("LOWER(role.name) = LOWER(:roleName)", { roleName: RoleName.Supervisor })
      .getOne();
    if (!supervisor) {
      throw new NotFoundException("Supervisor not found");
    }
    if (supervisor.stateId !== master.stateId) {
      throw new NotFoundException("Supervisor must be from the same state as the record");
    }
    
    const existingAssignment = await this.assignmentRepository.findOne({
      where: { masterId, supervisorId }
    });
    
    if (!existingAssignment) {
      const assignment = this.assignmentRepository.create({
        masterId,
        supervisorId
      });
      await this.assignmentRepository.save(assignment);
    }
    
    return this.findOne(masterId);
  }

  async removeSupervisorAssignment(masterId: string, supervisorId: string): Promise<RightOfWayMaster> {
    await this.assignmentRepository.delete({ masterId, supervisorId });
    return this.findOne(masterId);
  }

  async findAssignedToSupervisor(supervisorId: string): Promise<RightOfWayMaster[]> {
    console.log(`[RightOfWayMasterService] ========== findAssignedToSupervisor START ==========`);
    console.log(`[RightOfWayMasterService] supervisorId: ${supervisorId}`);
    
    // Find all master records assigned to this supervisor
    const assignments = await this.assignmentRepository.find({
      where: { supervisorId },
      relations: ["master", "master.supervisorAssignments"]
    });

    console.log(`[RightOfWayMasterService] Found ${assignments.length} assignments for supervisor ${supervisorId}`);
    
    // Extract unique master records
    const masterIds = new Set(assignments.map(a => a.masterId));
    console.log(`[RightOfWayMasterService] Unique master IDs (${masterIds.size}): ${Array.from(masterIds).join(', ')}`);
    
    const masters = await this.masterRepository.find({
      where: Array.from(masterIds).map(id => ({ id })),
      relations: ["supervisorAssignments", "supervisorAssignments.supervisor"],
      order: { createdAt: "DESC" }
    });

    console.log(`[RightOfWayMasterService] Returning ${masters.length} master records`);
    
    // Manually populate supervisors if they're null
    for (const master of masters) {
      if (master.supervisorAssignments && master.supervisorAssignments.length > 0) {
        for (const assignment of master.supervisorAssignments) {
          if (!assignment.supervisor) {
            const supervisor = await this.userRepository
              .createQueryBuilder("user")
              .withDeleted()
              .where("user.id = :supervisorId", { supervisorId: assignment.supervisorId })
              .getOne();
            if (supervisor) {
              assignment.supervisor = supervisor;
            }
          }
        }
      }
    }

    console.log(`[RightOfWayMasterService] ========== findAssignedToSupervisor END ==========`);
    return masters;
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
}

