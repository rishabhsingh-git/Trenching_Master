import { Injectable, NotFoundException, ForbiddenException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { PanchayatPopSurvey } from "./panchayat-pop.entity";
import { CreatePanchayatPopSurveyDto, UpdatePanchayatPopSurveyDto } from "./panchayat-pop-survey.dto";
import { SurveyStatus } from "../common/enums/survey-status.enum";
import { RoleName } from "../common/enums/role.enum";
import { RequestUser } from "../common/types/request-user";

@Injectable()
export class PanchayatPopService {
  constructor(
    @InjectRepository(PanchayatPopSurvey)
    private readonly surveyRepository: Repository<PanchayatPopSurvey>
  ) {}

  async create(dto: CreatePanchayatPopSurveyDto, user: RequestUser): Promise<PanchayatPopSurvey> {
    // Convert Yes/No fields: NA or empty string = false, otherwise true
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
    // List of Yes/No fields that should be converted to boolean
    const yesNoFields = [
      'puccaBhawanAvailability', 'security', 'electricity', 'electricityEBAvailability',
      'lowVoltageDirectiveAvailable', 'batteryBankAvailable', 'upsAvailable',
      'sitePhotographsAttached', 'earthingAvailable', 'rackSpaceAvailable',
      'dieselGeneratorAvailable', 'smpsAvailable', 'piaSignOff', 'siaSignOff', 'tpaSignOff'
    ];

    yesNoFields.forEach(field => {
      if (field in processed) {
        const value = processed[field];
        // Convert: NA, empty string, null, undefined, "No" = false; otherwise true
        processed[field] = value === 'NA' || value === '' || value === null || 
                          value === undefined || value === 'No' || value === false 
                          ? false : true;
      }
    });

    return processed;
  }

  async findAll(stateId?: string, districtId?: string): Promise<PanchayatPopSurvey[]> {
    const where = {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    };
    return this.surveyRepository.find({
      where,
      relations: ["master"],
      order: { createdAt: "DESC" }
    });
  }

  async findOne(id: string): Promise<PanchayatPopSurvey> {
    const survey = await this.surveyRepository.findOne({
      where: { id },
      relations: ["master"]
    });
    if (!survey) {
      throw new NotFoundException("Survey not found");
    }
    return survey;
  }

  async update(id: string, dto: UpdatePanchayatPopSurveyDto, user: RequestUser): Promise<PanchayatPopSurvey> {
    const survey = await this.findOne(id);
    
    // Check permissions based on role
    this.checkUpdatePermissions(survey, user, dto);
    
    // Process survey data if provided
    if (dto.surveyData) {
      dto.surveyData = this.processSurveyData(dto.surveyData as Record<string, unknown>);
    }
    
    // Update fields
    if (dto.remarks !== undefined) survey.remarks = dto.remarks;
    if (dto.projectManagerComments !== undefined) survey.projectManagerComments = dto.projectManagerComments;
    if (dto.projectHeadComments !== undefined) survey.projectHeadComments = dto.projectHeadComments;
    if (dto.surveyData !== undefined) survey.surveyData = dto.surveyData as Record<string, unknown>;
    
    // Handle status changes
    if (dto.status === SurveyStatus.Submitted) {
      survey.submittedAt = new Date();
      survey.status = SurveyStatus.Submitted;
    } else if (dto.status === SurveyStatus.Verified) {
      // Set verification based on role
      if (user.role === RoleName.DistrictManager) {
        survey.districtManagerVerifiedById = user.id;
        survey.districtManagerVerifiedAt = new Date();
      } else if (user.role === RoleName.ProjectManager) {
        survey.projectManagerVerifiedById = user.id;
        survey.projectManagerVerifiedAt = new Date();
      } else if (user.role === RoleName.ProjectHead) {
        survey.projectHeadVerifiedById = user.id;
        survey.projectHeadVerifiedAt = new Date();
      }
      survey.verifiedAt = new Date();
      survey.status = SurveyStatus.Verified;
    } else if (dto.status) {
      survey.status = dto.status;
    }
    
    return this.surveyRepository.save(survey);
  }

  private checkUpdatePermissions(survey: PanchayatPopSurvey, user: RequestUser, dto: UpdatePanchayatPopSurveyDto): void {
    // Supervisor can only update their own surveys in Draft status
    if (user.role === RoleName.Supervisor) {
      if (survey.status !== SurveyStatus.Draft || survey.createdById !== user.id) {
        throw new ForbiddenException("Supervisor can only edit their own draft surveys");
      }
      // Supervisor cannot add manager/head comments
      if (dto.projectManagerComments || dto.projectHeadComments) {
        throw new ForbiddenException("Supervisor cannot add manager or head comments");
      }
    }
    
    // Project Manager and Project Head can edit any survey
    // They can also add comments
    if (user.role !== RoleName.ProjectManager && user.role !== RoleName.ProjectHead && user.role !== RoleName.SuperUser) {
      if (dto.projectManagerComments && user.role !== RoleName.ProjectManager) {
        throw new ForbiddenException("Only Project Manager can add project manager comments");
      }
      if (dto.projectHeadComments && user.role !== RoleName.ProjectHead) {
        throw new ForbiddenException("Only Project Head can add project head comments");
      }
    }
  }

  async remove(id: string, user: RequestUser): Promise<void> {
    const survey = await this.findOne(id);
    
    // Only Project Manager and Project Head can delete
    if (user.role !== RoleName.ProjectManager && user.role !== RoleName.ProjectHead && user.role !== RoleName.SuperUser) {
      throw new ForbiddenException("Only Project Manager and Project Head can delete surveys");
    }
    
    await this.surveyRepository.softRemove(survey);
  }
}

