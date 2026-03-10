import { IsEnum, IsOptional, IsString, IsUUID, Length, IsBoolean, IsObject, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { SurveyStatus } from "../common/enums/survey-status.enum";

export class PanchayatPopSurveyDataDto {
  // Location fields - only allowed on create, not on update
  // These are set at creation time and should not be changed
  // Note: For updates, these fields should be filtered out on the frontend
  @IsUUID()
  @IsOptional()
  stateId?: string;

  @IsUUID()
  @IsOptional()
  districtId?: string;

  @IsString()
  @IsOptional()
  blockName?: string;

  @IsString()
  @IsOptional()
  oltLocation?: string;

  @IsString()
  @IsOptional()
  panchayatName?: string;

  // Auto-populated fields - only allowed on create
  @IsString()
  @IsOptional()
  districtCode?: string;

  @IsString()
  @IsOptional()
  blockCode?: string;

  @IsString()
  @IsOptional()
  lgdCode?: string;

  // Yes/No fields - stored as boolean (NA = false)
  @IsBoolean()
  @IsOptional()
  puccaBhawanAvailability?: boolean;

  @IsBoolean()
  @IsOptional()
  security?: boolean;

  @IsBoolean()
  @IsOptional()
  electricity?: boolean;

  @IsBoolean()
  @IsOptional()
  electricityEBAvailability?: boolean;

  @IsBoolean()
  @IsOptional()
  lowVoltageDirectiveAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  batteryBankAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  upsAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  sitePhotographsAttached?: boolean;

  @IsBoolean()
  @IsOptional()
  earthingAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  rackSpaceAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  dieselGeneratorAvailable?: boolean;

  @IsBoolean()
  @IsOptional()
  smpsAvailable?: boolean;

  // Other fields
  @IsString()
  @IsOptional()
  switchBoardType?: string;

  @IsString()
  @IsOptional()
  powerSockets?: string;

  @IsString()
  @IsOptional()
  powerInterruptionFrequency?: string;

  @IsString()
  @IsOptional()
  phase?: string; // Single or Three phase

  @IsString()
  @IsOptional()
  electricityHours?: string; // In Hours

  @IsString()
  @IsOptional()
  earthingAccessoriesRequirement?: string;

  @IsString()
  @IsOptional()
  rackSpaceDetails?: string;

  @IsString()
  @IsOptional()
  dgNameAndModel?: string;

  @IsString()
  @IsOptional()
  dgCapacityInKVA?: string;

  @IsString()
  @IsOptional()
  dgRuntimeInHours?: string;

  @IsString()
  @IsOptional()
  dgConsumptionPerHour?: string;

  @IsString()
  @IsOptional()
  dgAutomaticOrManualStart?: string;

  @IsString()
  @IsOptional()
  smpsNameAndModel?: string;

  @IsString()
  @IsOptional()
  smpsPowerCapacityInWatts?: string;

  @IsString()
  @IsOptional()
  totalNoOfRectifiers?: string;

  @IsString()
  @IsOptional()
  batteryNameAndModel?: string;

  @IsString()
  @IsOptional()
  batteryCapacityInAH?: string;

  @IsString()
  @IsOptional()
  noOfBatteries?: string;

  @IsString()
  @IsOptional()
  dimensionOfBattery?: string;

  @IsString()
  @IsOptional()
  upsNameAndModel?: string;

  @IsString()
  @IsOptional()
  upsCapacityInAH?: string;

  @IsString()
  @IsOptional()
  backupInHours?: string;

  @IsString()
  @IsOptional()
  surveyEngineerName?: string;

  @IsString()
  @IsOptional()
  signature?: string;

  @IsString()
  @IsOptional()
  surveyDate?: string;

  @IsString()
  @IsOptional()
  surveyForwardDateForTPAAndSIAAssessment?: string;

  @IsString()
  @IsOptional()
  siaName?: string;

  @IsString()
  @IsOptional()
  siaSignature?: string;

  @IsString()
  @IsOptional()
  siaDate?: string;

  @IsString()
  @IsOptional()
  siaRemarks?: string;

  @IsString()
  @IsOptional()
  tpaName?: string;

  @IsString()
  @IsOptional()
  tpaSignature?: string;

  @IsString()
  @IsOptional()
  tpaDate?: string;

  @IsString()
  @IsOptional()
  tpaRemarks?: string;

  // Additional fields
  @IsString()
  @IsOptional()
  serviceProviderCable?: string;

  @IsString()
  @IsOptional()
  sewage?: string;

  @IsString()
  @IsOptional()
  roadExpansion?: string;

  @IsString()
  @IsOptional()
  waterPipeLaying?: string;

  @IsString()
  @IsOptional()
  drainage?: string;

  @IsString()
  @IsOptional()
  other?: string;

  @IsBoolean()
  @IsOptional()
  piaSignOff?: boolean;

  @IsBoolean()
  @IsOptional()
  siaSignOff?: boolean;

  @IsBoolean()
  @IsOptional()
  tpaSignOff?: boolean;
}

export class CreatePanchayatPopSurveyDto {
  @IsUUID()
  masterId!: string;

  @IsUUID()
  stateId!: string;

  @IsUUID()
  districtId!: string;

  @IsString()
  @Length(2, 120)
  @IsOptional()
  contactName?: string;

  @IsString()
  @Length(8, 20)
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  remarks?: string;

  @ValidateNested()
  @Type(() => PanchayatPopSurveyDataDto)
  @IsOptional()
  surveyData?: PanchayatPopSurveyDataDto;
}

export class UpdatePanchayatPopSurveyDto {
  @IsString()
  @Length(2, 120)
  @IsOptional()
  contactName?: string;

  @IsString()
  @Length(8, 20)
  @IsOptional()
  contactPhone?: string;

  @IsString()
  @IsOptional()
  remarks?: string;

  @IsString()
  @IsOptional()
  projectManagerComments?: string;

  @IsString()
  @IsOptional()
  projectHeadComments?: string;

  @IsString()
  @IsOptional()
  districtManagerComments?: string;

  @IsEnum(SurveyStatus)
  @IsOptional()
  status?: SurveyStatus;

  @ValidateNested()
  @Type(() => PanchayatPopSurveyDataDto)
  @IsOptional()
  surveyData?: PanchayatPopSurveyDataDto;

  // Approval fields - these are sent by frontend for logging/debugging
  // but backend will set them based on authenticated user's role (security)
  @IsBoolean()
  @IsOptional()
  districtManagerApproved?: boolean;

  @IsUUID()
  @IsOptional()
  districtManagerVerifiedById?: string;

  @IsBoolean()
  @IsOptional()
  projectManagerApproved?: boolean;

  @IsUUID()
  @IsOptional()
  projectManagerVerifiedById?: string;

  @IsBoolean()
  @IsOptional()
  projectHeadApproved?: boolean;

  @IsUUID()
  @IsOptional()
  projectHeadVerifiedById?: string;
}

