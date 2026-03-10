import { Injectable, NotFoundException, ForbiddenException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, In } from "typeorm";
import { RightOfWaySurvey } from "./right-of-way.entity";
import { CreateRightOfWaySurveyDto, UpdateRightOfWaySurveyDto } from "./right-of-way-survey.dto";
import { SurveyStatus } from "../common/enums/survey-status.enum";
import { RoleName } from "../common/enums/role.enum";
import { RequestUser } from "../common/types/request-user";
import { RightOfWayMaster } from "./right-of-way-master.entity";
import { RightOfWaySupervisorAssignment } from "./right-of-way-supervisor-assignment.entity";
import { DistrictManagerAssignment } from "../users/district-manager-assignment.entity";

@Injectable()
export class RightOfWayService {
  constructor(
    @InjectRepository(RightOfWaySurvey)
    private readonly surveyRepository: Repository<RightOfWaySurvey>,
    @InjectRepository(RightOfWayMaster)
    private readonly masterRepository: Repository<RightOfWayMaster>,
    @InjectRepository(RightOfWaySupervisorAssignment)
    private readonly assignmentRepository: Repository<RightOfWaySupervisorAssignment>,
    @InjectRepository(DistrictManagerAssignment)
    private readonly districtManagerAssignmentRepository: Repository<DistrictManagerAssignment>
  ) {}

  async create(dto: CreateRightOfWaySurveyDto, user: RequestUser): Promise<RightOfWaySurvey> {
    // For Supervisors, verify they are assigned to the master record
    if (user.role === RoleName.Supervisor) {
      const assignment = await this.assignmentRepository.findOne({
        where: {
          masterId: dto.masterId,
          supervisorId: user.id
        }
      });
      if (!assignment) {
        throw new ForbiddenException("Supervisor is not assigned to this master record");
      }
    }
    
    const processedSurveyData = this.processSurveyData(dto.surveyData);
    
    const survey = this.surveyRepository.create({
      ...dto,
      surveyData: processedSurveyData,
      status: SurveyStatus.Draft,
      createdById: user.id
    });
    return this.surveyRepository.save(survey);
  }

  private processSurveyData(surveyData?: Record<string, unknown>): Record<string, unknown> | null {
    if (!surveyData) return null;
    
    const processed = { ...surveyData };
    const yesNoFields = ['piaSignOff', 'siaSignOff', 'tpaSignOff'];

    yesNoFields.forEach(field => {
      if (field in processed) {
        const value = processed[field];
        processed[field] = value === 'NA' || value === '' || value === null || 
                          value === undefined || value === 'No' || value === false 
                          ? false : true;
      }
    });

    return processed;
  }

  async findAll(stateId?: string, districtId?: string, createdById?: string, user?: RequestUser): Promise<RightOfWaySurvey[]> {
    // For District Managers, get all assigned districts from DistrictManagerAssignment
    let districtIds: string[] | undefined = undefined;
    let hasDistrictAssignments = false;
    if (user?.role === RoleName.DistrictManager && user?.id) {
      const assignments = await this.districtManagerAssignmentRepository.find({
        where: { districtManagerId: user.id },
        select: ["districtId"]
      });
      districtIds = assignments.map(a => a.districtId);
      hasDistrictAssignments = districtIds.length > 0;
      if (user.districtId && !districtIds.includes(user.districtId)) {
        districtIds.push(user.districtId);
      }
    }
    
    const where: any = {
      ...(createdById ? { createdById } : {})
    };
    
    if (user?.role === RoleName.DistrictManager) {
      if (hasDistrictAssignments && districtIds && districtIds.length > 0) {
        where.districtId = In(districtIds);
      }
      if (stateId) {
        where.stateId = stateId;
      }
    } else {
      if (stateId) {
        where.stateId = stateId;
      }
      if (districtId) {
        where.districtId = districtId;
      }
    }
    
    let surveys: RightOfWaySurvey[] = [];
    try {
      surveys = await this.surveyRepository.find({
        where,
        relations: ["master", "master.state", "master.district", "rejectedBy", "rejectedBy.role"],
        order: { createdAt: "DESC" }
      });
    } catch (error) {
      console.error("[RightOfWayService] Error loading surveys with relations:", error);
      try {
        surveys = await this.surveyRepository.find({
          where,
          order: { createdAt: "DESC" }
        });
      } catch (fallbackError) {
        console.error("[RightOfWayService] Error loading surveys without relations:", fallbackError);
        throw fallbackError;
      }
    }
    
    return surveys;
  }

  async findOne(id: string): Promise<RightOfWaySurvey> {
    const survey = await this.surveyRepository.findOne({
      where: { id },
      relations: ["master", "master.state", "master.district", "rejectedBy", "rejectedBy.role"]
    });
    if (!survey) {
      throw new NotFoundException("Survey not found");
    }
    return survey;
  }

  async update(id: string, dto: UpdateRightOfWaySurveyDto, user: RequestUser): Promise<RightOfWaySurvey> {
    console.log("\n");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("🔵 [STEP 1] UPDATE METHOD CALLED (Right of Way)");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("📋 Update params:", {
      id,
      userRole: user.role,
      userId: user.id,
      dtoStatus: dto.status,
      dtoDistrictManagerApproved: dto.districtManagerApproved,
      dtoDistrictManagerVerifiedById: dto.districtManagerVerifiedById,
      dtoProjectManagerApproved: dto.projectManagerApproved,
      dtoProjectHeadApproved: dto.projectHeadApproved
    });
    console.log("📦 Full DTO:", JSON.stringify(dto, null, 2));
    
    console.log("\n🔵 [STEP 2] Fetching current survey from database...");
    const survey = await this.findOne(id);
    console.log("📊 Current survey state BEFORE update:", {
      id: survey.id,
      status: survey.status,
      districtManagerApproved: survey.districtManagerApproved,
      districtManagerVerifiedById: survey.districtManagerVerifiedById,
      projectManagerApproved: survey.projectManagerApproved,
      projectHeadApproved: survey.projectHeadApproved
    });
    
    this.checkUpdatePermissions(survey, user, dto);
    
    if (dto.surveyData) {
      const locationFields = ['stateId', 'districtId', 'spanId', 'trenchId', 'fromGpName', 'toGpName'];
      locationFields.forEach(field => {
        delete (dto.surveyData as any)[field];
      });
      dto.surveyData = this.processSurveyData(dto.surveyData as Record<string, unknown>);
    }
    
    if (dto.remarks !== undefined) survey.remarks = dto.remarks;
    if (dto.districtManagerComments !== undefined) survey.districtManagerComments = dto.districtManagerComments;
    if (dto.projectManagerComments !== undefined) survey.projectManagerComments = dto.projectManagerComments;
    if (dto.projectHeadComments !== undefined) survey.projectHeadComments = dto.projectHeadComments;
    if (dto.surveyData !== undefined) survey.surveyData = dto.surveyData as Record<string, unknown>;
    
    if (dto.status === SurveyStatus.Submitted) {
      survey.submittedAt = new Date();
      survey.status = SurveyStatus.Submitted;
    } else if (dto.status === SurveyStatus.Verified) {
      console.log("[RightOfWayService] Approval request received:", {
        userRole: user.role,
        userId: user.id,
        dtoDistrictManagerApproved: dto.districtManagerApproved,
        dtoDistrictManagerVerifiedById: dto.districtManagerVerifiedById,
        dtoProjectManagerApproved: dto.projectManagerApproved,
        dtoProjectManagerVerifiedById: dto.projectManagerVerifiedById,
        dtoProjectHeadApproved: dto.projectHeadApproved,
        dtoProjectHeadVerifiedById: dto.projectHeadVerifiedById
      });
      
      const userRoleUpper = String(user.role || "").toUpperCase();
      const isDistrictManager = userRoleUpper === RoleName.DistrictManager.toUpperCase();
      const isProjectManager = userRoleUpper === RoleName.ProjectManager.toUpperCase();
      const isProjectHead = userRoleUpper === RoleName.ProjectHead.toUpperCase();
      
      console.log("🔍 Role comparison:", {
        userRole: user.role,
        userRoleUpper,
        RoleNameDistrictManager: RoleName.DistrictManager,
        isDistrictManager,
        isProjectManager,
        isProjectHead
      });
      
      if (isDistrictManager) {
        console.log("\n🔵 [STEP 3] DISTRICT MANAGER APPROVAL PROCESS");
        console.log("───────────────────────────────────────────────────────────");
        
        survey.districtManagerVerifiedById = user.id;
        survey.districtManagerVerifiedAt = new Date();
        survey.districtManagerApproved = true;
        if (survey.status === SurveyStatus.Draft) {
          survey.submittedAt = new Date();
        }
        survey.status = SurveyStatus.Submitted;
        
        console.log("✅ [STEP 3.1] Set entity fields in memory:", {
          surveyId: survey.id,
          districtManagerApproved: survey.districtManagerApproved,
          districtManagerVerifiedById: survey.districtManagerVerifiedById,
          districtManagerVerifiedAt: survey.districtManagerVerifiedAt,
          status: survey.status
        });
        
        console.log("\n🔵 [STEP 3.2] Checking database schema...");
        try {
          const columnCheck = await this.surveyRepository.manager.query(
            `SELECT column_name, data_type 
             FROM information_schema.columns 
             WHERE table_name = 'right_of_way_surveys' 
             AND column_name IN ('districtManagerApproved', 'projectManagerApproved', 'projectHeadApproved')`
          );
          console.log("📋 Found columns:", columnCheck.map((c: any) => c.column_name).join(", "));
          if (columnCheck.length === 0) {
            console.error("❌ ERROR: Approval columns do not exist! Run migration: apps/server/add-right-of-way-approval-booleans-migration.sql");
          }
        } catch (error) {
          console.error("❌ Error checking columns:", error);
        }
        
        console.log("\n🔵 [STEP 3.3] Executing RAW SQL UPDATE (direct database write)...");
        try {
          const rawUpdateResult = await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "districtManagerApproved" = $1, 
                 "districtManagerVerifiedById" = $2, 
                 "districtManagerVerifiedAt" = NOW(),
                 status = $3,
                 "updatedAt" = NOW()
             WHERE id = $4`,
            [true, user.id, SurveyStatus.Submitted, survey.id]
          );
          console.log("✅ Raw SQL executed. Rows affected:", rawUpdateResult);
        } catch (error: any) {
          console.error("❌ Raw SQL update FAILED:", error.message);
          throw error;
        }
        
        console.log("\n🔵 [STEP 3.4] Verifying raw SQL update...");
        const verifyResult = await this.surveyRepository.manager.query(
          `SELECT "districtManagerApproved", "districtManagerVerifiedById", "districtManagerVerifiedAt", status 
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        console.log("📊 Database state after raw SQL:", {
          districtManagerApproved: verifyResult[0]?.districtManagerApproved,
          districtManagerVerifiedById: verifyResult[0]?.districtManagerVerifiedById,
          status: verifyResult[0]?.status
        });
        
        if (!verifyResult[0]?.districtManagerApproved) {
          console.error("❌ CRITICAL: Raw SQL update did NOT persist!");
        } else {
          console.log("✅ Raw SQL update SUCCESSFUL!");
        }
        
        console.log("\n🔵 [STEP 3.5] Executing Query Builder UPDATE (backup method)...");
        const updateResult = await this.surveyRepository
          .createQueryBuilder()
          .update(RightOfWaySurvey)
          .set({
            districtManagerApproved: true,
            districtManagerVerifiedById: user.id,
            districtManagerVerifiedAt: new Date(),
            status: SurveyStatus.Submitted,
            updatedAt: new Date()
          })
          .where("id = :id", { id: survey.id })
          .execute();
        console.log("✅ Query builder executed. Rows affected:", updateResult.affected);
        
        console.log("\n🔵 [STEP 3.6] Saving entity object (TypeORM save)...");
        const saved = await this.surveyRepository.save(survey);
        console.log("✅ Entity saved. State:", {
          districtManagerApproved: saved.districtManagerApproved,
          districtManagerVerifiedById: saved.districtManagerVerifiedById,
          status: saved.status
        });
        
        console.log("\n🔵 [STEP 3.7] Waiting for database commit (100ms)...");
        await new Promise(resolve => setTimeout(resolve, 100));
        
        console.log("\n🔵 [STEP 3.8] Reloading survey from database (bypass cache)...");
        const reloaded = await this.surveyRepository
          .createQueryBuilder("survey")
          .leftJoinAndSelect("survey.master", "master")
          .leftJoinAndSelect("master.state", "state")
          .leftJoinAndSelect("master.district", "district")
          .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
          .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
          .where("survey.id = :id", { id: survey.id })
          .getOne();
        
        if (!reloaded) {
          throw new NotFoundException("Survey not found after update");
        }
        
        console.log("📊 Reloaded survey state:", {
          districtManagerApproved: reloaded.districtManagerApproved,
          districtManagerVerifiedById: reloaded.districtManagerVerifiedById,
          status: reloaded.status
        });
        
        if (!reloaded.districtManagerApproved) {
          console.error("❌ ERROR: districtManagerApproved is still false after all updates!");
          console.log("\n🔵 [STEP 3.9] Emergency fallback - raw SQL retry...");
          await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "districtManagerApproved" = true, 
                 "districtManagerVerifiedById" = $1, 
                 "districtManagerVerifiedAt" = NOW()
             WHERE id = $2`,
            [user.id, survey.id]
          );
          
          const finalReload = await this.surveyRepository
            .createQueryBuilder("survey")
            .leftJoinAndSelect("survey.master", "master")
            .leftJoinAndSelect("master.state", "state")
            .leftJoinAndSelect("master.district", "district")
            .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
            .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
            .where("survey.id = :id", { id: survey.id })
            .getOne();
          
          if (finalReload && finalReload.districtManagerApproved) {
            console.log("✅ Emergency fix SUCCESSFUL!");
            return finalReload;
          }
        }
        
        console.log("\n🔵 [STEP 3.10] FINAL DATABASE VERIFICATION");
        const finalDbCheck = await this.surveyRepository.manager.query(
          `SELECT "districtManagerApproved", "districtManagerVerifiedById", "districtManagerVerifiedAt", status, "updatedAt"
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        
        console.log("📊 Final database state:", {
          districtManagerApproved: finalDbCheck[0]?.districtManagerApproved,
          districtManagerVerifiedById: finalDbCheck[0]?.districtManagerVerifiedById,
          status: finalDbCheck[0]?.status
        });
        
        if (finalDbCheck[0]?.districtManagerApproved === true) {
          console.log("✅✅✅ APPROVAL SUCCESSFULLY SAVED TO DATABASE ✅✅✅");
        } else {
          console.error("❌❌❌ CRITICAL: Approval NOT saved! Value:", finalDbCheck[0]?.districtManagerApproved);
        }
        
        console.log("═══════════════════════════════════════════════════════════════\n");
        return reloaded;
      } else if (isProjectManager) {
        console.log("\n🔵 [STEP 3] PROJECT MANAGER APPROVAL PROCESS");
        console.log("───────────────────────────────────────────────────────────");
        
        survey.projectManagerVerifiedById = user.id;
        survey.projectManagerVerifiedAt = new Date();
        survey.projectManagerApproved = true;
        survey.verifiedAt = new Date();
        survey.status = SurveyStatus.Verified;
        
        console.log("✅ [STEP 3.1] Set entity fields in memory:", {
          surveyId: survey.id,
          projectManagerApproved: survey.projectManagerApproved,
          projectManagerVerifiedById: survey.projectManagerVerifiedById,
          projectManagerVerifiedAt: survey.projectManagerVerifiedAt,
          status: survey.status
        });
        
        console.log("\n🔵 [STEP 3.2] Executing RAW SQL UPDATE (direct database write)...");
        try {
          const rawUpdateResult = await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "projectManagerApproved" = $1, 
                 "projectManagerVerifiedById" = $2, 
                 "projectManagerVerifiedAt" = NOW(),
                 "verifiedAt" = NOW(),
                 status = $3,
                 "updatedAt" = NOW()
             WHERE id = $4`,
            [true, user.id, SurveyStatus.Verified, survey.id]
          );
          console.log("✅ Raw SQL executed. Rows affected:", rawUpdateResult);
        } catch (error: any) {
          console.error("❌ Raw SQL update FAILED:", error.message);
          throw error;
        }
        
        console.log("\n🔵 [STEP 3.3] Verifying raw SQL update...");
        const verifyResult = await this.surveyRepository.manager.query(
          `SELECT "projectManagerApproved", "projectManagerVerifiedById", "projectManagerVerifiedAt", status 
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        console.log("📊 Database state after raw SQL:", {
          projectManagerApproved: verifyResult[0]?.projectManagerApproved,
          projectManagerVerifiedById: verifyResult[0]?.projectManagerVerifiedById,
          status: verifyResult[0]?.status
        });
        
        if (!verifyResult[0]?.projectManagerApproved) {
          console.error("❌ CRITICAL: Raw SQL update did NOT persist!");
        } else {
          console.log("✅ Raw SQL update SUCCESSFUL!");
        }
        
        console.log("\n🔵 [STEP 3.4] Executing Query Builder UPDATE (backup method)...");
        const updateResult = await this.surveyRepository
          .createQueryBuilder()
          .update(RightOfWaySurvey)
          .set({
            projectManagerApproved: true,
            projectManagerVerifiedById: user.id,
            projectManagerVerifiedAt: new Date(),
            verifiedAt: new Date(),
            status: SurveyStatus.Verified,
            updatedAt: new Date()
          })
          .where("id = :id", { id: survey.id })
          .execute();
        console.log("✅ Query builder executed. Rows affected:", updateResult.affected);
        
        console.log("\n🔵 [STEP 3.5] Saving entity object (TypeORM save)...");
        const saved = await this.surveyRepository.save(survey);
        console.log("✅ Entity saved. State:", {
          projectManagerApproved: saved.projectManagerApproved,
          projectManagerVerifiedById: saved.projectManagerVerifiedById,
          status: saved.status
        });
        
        console.log("\n🔵 [STEP 3.6] Waiting for database commit (100ms)...");
        await new Promise(resolve => setTimeout(resolve, 100));
        
        console.log("\n🔵 [STEP 3.7] Reloading survey from database (bypass cache)...");
        const reloaded = await this.surveyRepository
          .createQueryBuilder("survey")
          .leftJoinAndSelect("survey.master", "master")
          .leftJoinAndSelect("master.state", "state")
          .leftJoinAndSelect("master.district", "district")
          .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
          .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
          .where("survey.id = :id", { id: survey.id })
          .getOne();
        
        if (!reloaded) {
          throw new NotFoundException("Survey not found after update");
        }
        
        console.log("📊 Reloaded survey state:", {
          projectManagerApproved: reloaded.projectManagerApproved,
          projectManagerVerifiedById: reloaded.projectManagerVerifiedById,
          status: reloaded.status
        });
        
        if (!reloaded.projectManagerApproved) {
          console.error("❌ ERROR: projectManagerApproved is still false after all updates!");
          console.log("\n🔵 [STEP 3.8] Emergency fallback - raw SQL retry...");
          await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "projectManagerApproved" = true, 
                 "projectManagerVerifiedById" = $1, 
                 "projectManagerVerifiedAt" = NOW()
             WHERE id = $2`,
            [user.id, survey.id]
          );
          
          const finalReload = await this.surveyRepository
            .createQueryBuilder("survey")
            .leftJoinAndSelect("survey.master", "master")
            .leftJoinAndSelect("master.state", "state")
            .leftJoinAndSelect("master.district", "district")
            .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
            .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
            .where("survey.id = :id", { id: survey.id })
            .getOne();
          
          if (finalReload && finalReload.projectManagerApproved) {
            console.log("✅ Emergency fix SUCCESSFUL!");
            return finalReload;
          }
        }
        
        console.log("\n🔵 [STEP 3.9] FINAL DATABASE VERIFICATION");
        const finalDbCheck = await this.surveyRepository.manager.query(
          `SELECT "projectManagerApproved", "projectManagerVerifiedById", "projectManagerVerifiedAt", status, "updatedAt"
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        
        console.log("📊 Final database state:", {
          projectManagerApproved: finalDbCheck[0]?.projectManagerApproved,
          projectManagerVerifiedById: finalDbCheck[0]?.projectManagerVerifiedById,
          status: finalDbCheck[0]?.status
        });
        
        if (finalDbCheck[0]?.projectManagerApproved === true) {
          console.log("✅✅✅ APPROVAL SUCCESSFULLY SAVED TO DATABASE ✅✅✅");
        } else {
          console.error("❌❌❌ CRITICAL: Approval NOT saved! Value:", finalDbCheck[0]?.projectManagerApproved);
        }
        
        console.log("═══════════════════════════════════════════════════════════════\n");
        return reloaded;
      } else if (isProjectHead) {
        console.log("\n🔵 [STEP 3] PROJECT HEAD APPROVAL PROCESS");
        console.log("───────────────────────────────────────────────────────────");
        
        survey.projectHeadVerifiedById = user.id;
        survey.projectHeadVerifiedAt = new Date();
        survey.projectHeadApproved = true;
        survey.verifiedAt = new Date();
        survey.status = SurveyStatus.Verified;
        
        console.log("✅ [STEP 3.1] Set entity fields in memory:", {
          surveyId: survey.id,
          projectHeadApproved: survey.projectHeadApproved,
          projectHeadVerifiedById: survey.projectHeadVerifiedById,
          projectHeadVerifiedAt: survey.projectHeadVerifiedAt,
          status: survey.status
        });
        
        console.log("\n🔵 [STEP 3.2] Executing RAW SQL UPDATE (direct database write)...");
        try {
          const rawUpdateResult = await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "projectHeadApproved" = $1, 
                 "projectHeadVerifiedById" = $2, 
                 "projectHeadVerifiedAt" = NOW(),
                 "verifiedAt" = NOW(),
                 status = $3,
                 "updatedAt" = NOW()
             WHERE id = $4`,
            [true, user.id, SurveyStatus.Verified, survey.id]
          );
          console.log("✅ Raw SQL executed. Rows affected:", rawUpdateResult);
        } catch (error: any) {
          console.error("❌ Raw SQL update FAILED:", error.message);
          throw error;
        }
        
        console.log("\n🔵 [STEP 3.3] Verifying raw SQL update...");
        const verifyResult = await this.surveyRepository.manager.query(
          `SELECT "projectHeadApproved", "projectHeadVerifiedById", "projectHeadVerifiedAt", status 
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        console.log("📊 Database state after raw SQL:", {
          projectHeadApproved: verifyResult[0]?.projectHeadApproved,
          projectHeadVerifiedById: verifyResult[0]?.projectHeadVerifiedById,
          status: verifyResult[0]?.status
        });
        
        if (!verifyResult[0]?.projectHeadApproved) {
          console.error("❌ CRITICAL: Raw SQL update did NOT persist!");
        } else {
          console.log("✅ Raw SQL update SUCCESSFUL!");
        }
        
        console.log("\n🔵 [STEP 3.4] Executing Query Builder UPDATE (backup method)...");
        const updateResult = await this.surveyRepository
          .createQueryBuilder()
          .update(RightOfWaySurvey)
          .set({
            projectHeadApproved: true,
            projectHeadVerifiedById: user.id,
            projectHeadVerifiedAt: new Date(),
            verifiedAt: new Date(),
            status: SurveyStatus.Verified,
            updatedAt: new Date()
          })
          .where("id = :id", { id: survey.id })
          .execute();
        console.log("✅ Query builder executed. Rows affected:", updateResult.affected);
        
        console.log("\n🔵 [STEP 3.5] Saving entity object (TypeORM save)...");
        const saved = await this.surveyRepository.save(survey);
        console.log("✅ Entity saved. State:", {
          projectHeadApproved: saved.projectHeadApproved,
          projectHeadVerifiedById: saved.projectHeadVerifiedById,
          status: saved.status
        });
        
        console.log("\n🔵 [STEP 3.6] Waiting for database commit (100ms)...");
        await new Promise(resolve => setTimeout(resolve, 100));
        
        console.log("\n🔵 [STEP 3.7] Reloading survey from database (bypass cache)...");
        const surveyWithRelations = await this.surveyRepository
          .createQueryBuilder("survey")
          .leftJoinAndSelect("survey.master", "master")
          .leftJoinAndSelect("master.state", "state")
          .leftJoinAndSelect("master.district", "district")
          .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
          .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
          .where("survey.id = :id", { id: survey.id })
          .getOne();
        
        if (!surveyWithRelations) {
          throw new NotFoundException("Survey not found after update");
        }
        
        console.log("📊 Reloaded survey state:", {
          projectHeadApproved: surveyWithRelations.projectHeadApproved,
          projectHeadVerifiedById: surveyWithRelations.projectHeadVerifiedById,
          status: surveyWithRelations.status
        });
        
        if (!surveyWithRelations.projectHeadApproved) {
          console.error("❌ ERROR: projectHeadApproved is still false after all updates!");
          console.log("\n🔵 [STEP 3.8] Emergency fallback - raw SQL retry...");
          await this.surveyRepository.manager.query(
            `UPDATE right_of_way_surveys 
             SET "projectHeadApproved" = true, 
                 "projectHeadVerifiedById" = $1, 
                 "projectHeadVerifiedAt" = NOW()
             WHERE id = $2`,
            [user.id, survey.id]
          );
          
          const finalReload = await this.surveyRepository
            .createQueryBuilder("survey")
            .leftJoinAndSelect("survey.master", "master")
            .leftJoinAndSelect("master.state", "state")
            .leftJoinAndSelect("master.district", "district")
            .leftJoinAndSelect("survey.rejectedBy", "rejectedBy")
            .leftJoinAndSelect("rejectedBy.role", "rejectedByRole")
            .where("survey.id = :id", { id: survey.id })
            .getOne();
          
          if (finalReload && finalReload.projectHeadApproved) {
            console.log("✅ Emergency fix SUCCESSFUL!");
            console.log("\n🔵 [STEP 3.9] Updating master data from approved survey...");
            await this.updateMasterDataFromSurvey(finalReload);
            console.log("✅ Master data updated successfully");
            return finalReload;
          }
        }
        
        console.log("\n🔵 [STEP 3.9] FINAL DATABASE VERIFICATION");
        const finalDbCheck = await this.surveyRepository.manager.query(
          `SELECT "projectHeadApproved", "projectHeadVerifiedById", "projectHeadVerifiedAt", status, "updatedAt"
           FROM right_of_way_surveys 
           WHERE id = $1`,
          [survey.id]
        );
        
        console.log("📊 Final database state:", {
          projectHeadApproved: finalDbCheck[0]?.projectHeadApproved,
          projectHeadVerifiedById: finalDbCheck[0]?.projectHeadVerifiedById,
          status: finalDbCheck[0]?.status
        });
        
        if (finalDbCheck[0]?.projectHeadApproved === true) {
          console.log("✅✅✅ APPROVAL SUCCESSFULLY SAVED TO DATABASE ✅✅✅");
        } else {
          console.error("❌❌❌ CRITICAL: Approval NOT saved! Value:", finalDbCheck[0]?.projectHeadApproved);
        }
        
        console.log("\n🔵 [STEP 3.10] Updating master data from approved survey...");
        await this.updateMasterDataFromSurvey(surveyWithRelations);
        console.log("✅ Master data updated successfully");
        
        console.log("═══════════════════════════════════════════════════════════════\n");
        return surveyWithRelations;
      }
    } else if (dto.status === SurveyStatus.Rejected) {
      // Clear all approval fields on rejection
      survey.districtManagerVerifiedById = null;
      survey.districtManagerVerifiedAt = null;
      survey.districtManagerApproved = false;
      survey.projectManagerVerifiedById = null;
      survey.projectManagerVerifiedAt = null;
      survey.projectManagerApproved = false;
      survey.projectHeadVerifiedById = null;
      survey.projectHeadVerifiedAt = null;
      survey.projectHeadApproved = false;
      survey.verifiedAt = null;
      survey.verifiedById = null;
      
      survey.rejectedById = user.id;
      survey.rejectedAt = new Date();
      survey.status = SurveyStatus.Rejected;
    } else if (dto.status) {
      survey.status = dto.status;
    }
    
    return this.surveyRepository.save(survey);
  }

  private checkUpdatePermissions(survey: RightOfWaySurvey, user: RequestUser, dto: UpdateRightOfWaySurveyDto): void {
    const userRoleUpper = String(user.role || "").toUpperCase();
    const isSupervisor = userRoleUpper === RoleName.Supervisor.toUpperCase();
    const isDistrictManager = userRoleUpper === RoleName.DistrictManager.toUpperCase();
    const isProjectManager = userRoleUpper === RoleName.ProjectManager.toUpperCase();
    
    if (isSupervisor) {
      if (survey.createdById !== user.id) {
        throw new ForbiddenException("Supervisor can only edit their own surveys");
      }
      if (survey.status !== SurveyStatus.Draft && survey.status !== SurveyStatus.Rejected) {
        throw new ForbiddenException("Supervisor can only edit draft or rejected surveys");
      }
      if (dto.projectManagerComments || dto.projectHeadComments) {
        throw new ForbiddenException("Supervisor cannot add manager or head comments");
      }
    }
    
    if (isDistrictManager) {
      if (survey.status !== SurveyStatus.Submitted && survey.status !== SurveyStatus.Draft && survey.status !== SurveyStatus.Rejected) {
        throw new ForbiddenException("District Manager can only edit submitted, draft, or rejected surveys");
      }
    }
    
    if (isProjectManager) {
      if (survey.status !== SurveyStatus.Submitted && survey.status !== SurveyStatus.Verified && survey.status !== SurveyStatus.Draft) {
        throw new ForbiddenException("Project Manager can only edit submitted, verified, or draft surveys");
      }
    }
    
    if (dto.projectManagerComments && !isProjectManager && userRoleUpper !== RoleName.ProjectHead.toUpperCase() && userRoleUpper !== RoleName.SuperUser.toUpperCase()) {
      throw new ForbiddenException("Only Project Manager can add project manager comments");
    }
    if (dto.projectHeadComments && userRoleUpper !== RoleName.ProjectHead.toUpperCase() && userRoleUpper !== RoleName.SuperUser.toUpperCase()) {
      throw new ForbiddenException("Only Project Head can add project head comments");
    }
  }

  async remove(id: string, user: RequestUser): Promise<void> {
    const survey = await this.findOne(id);
    
    const userRoleUpper = String(user.role || "").toUpperCase();
    if (userRoleUpper !== RoleName.ProjectManager.toUpperCase() && userRoleUpper !== RoleName.ProjectHead.toUpperCase() && userRoleUpper !== RoleName.SuperUser.toUpperCase()) {
      throw new ForbiddenException("Only Project Manager and Project Head can delete surveys");
    }
    
    await this.surveyRepository.softRemove(survey);
  }

  private async updateMasterDataFromSurvey(survey: RightOfWaySurvey): Promise<void> {
    console.log("[RightOfWayService] ========== UPDATE MASTER DATA FROM SURVEY ==========");
    console.log("[RightOfWayService] Survey ID:", survey.id);
    console.log("[RightOfWayService] Master ID:", survey.masterId);
    
    if (!survey.masterId) {
      console.log("[RightOfWayService] No masterId found, skipping update");
      return;
    }

    const master = await this.masterRepository.findOne({
      where: { id: survey.masterId }
    });

    if (!master) {
      console.log("[RightOfWayService] Master record not found, skipping update");
      return;
    }

    console.log("[RightOfWayService] Master record found:", master.id);

    if (survey.surveyData) {
      const surveyData = survey.surveyData as Record<string, unknown>;
      console.log("[RightOfWayService] Survey data fields:", Object.keys(surveyData));
      
      const updatedExtras: Array<{ key: string; value: string }> = master.extras || [];
      
      Object.entries(surveyData).forEach(([key, value]) => {
        if (key === "stateId" || key === "districtId" || key === "spanId" || 
            key === "trenchId" || key === "fromGpName" || key === "toGpName") {
          return;
        }
        
        let stringValue: string;
        if (typeof value === "boolean") {
          stringValue = value ? "Yes" : "No";
        } else if (value === null || value === undefined) {
          return;
        } else {
          stringValue = String(value).trim();
          if (stringValue === "") {
            return;
          }
        }
        
        const existingIndex = updatedExtras.findIndex(e => e.key === key);
        if (existingIndex >= 0) {
          updatedExtras[existingIndex].value = stringValue;
          console.log("[RightOfWayService] Updating existing extra:", key, "=", stringValue);
        } else {
          updatedExtras.push({ key, value: stringValue });
          console.log("[RightOfWayService] Creating new extra:", key, "=", stringValue);
        }
      });

      if (updatedExtras.length > 0) {
        master.extras = updatedExtras;
        await this.masterRepository.save(master);
        console.log("[RightOfWayService] Master data extras saved successfully");
      } else {
        console.log("[RightOfWayService] No extras to save");
      }
    } else {
      console.log("[RightOfWayService] No survey data to update");
    }
    
    console.log("[RightOfWayService] ========== END UPDATE MASTER DATA ==========");
  }
}
