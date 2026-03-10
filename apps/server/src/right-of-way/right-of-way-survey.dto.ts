import { IsEnum, IsOptional, IsString, IsUUID, Length, IsBoolean, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { SurveyStatus } from "../common/enums/survey-status.enum";

export class RightOfWaySurveyDataDto {
  // Dropdown fields - mapped from master data
  @IsUUID()
  @IsOptional()
  stateId?: string;

  @IsUUID()
  @IsOptional()
  districtId?: string;

  // ROW specific fields
  @IsString()
  @IsOptional()
  spanId?: string;

  @IsString()
  @IsOptional()
  trenchId?: string;

  @IsString()
  @IsOptional()
  fromGpName?: string;

  @IsString()
  @IsOptional()
  toGpName?: string;

  // Area fields (in Metre)
  @IsString()
  @IsOptional()
  hillyArea?: string;

  @IsString()
  @IsOptional()
  ghatArea?: string;

  @IsString()
  @IsOptional()
  forestArea?: string;

  @IsString()
  @IsOptional()
  plainArea?: string;

  @IsString()
  @IsOptional()
  riverCrossing?: string;

  @IsString()
  @IsOptional()
  culvert?: string;

  @IsString()
  @IsOptional()
  levelCrossing?: string;

  @IsString()
  @IsOptional()
  roadCross?: string;

  @IsString()
  @IsOptional()
  builtUpArea?: string;

  // Other fields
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

  // Sign off fields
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

export class CreateRightOfWaySurveyDto {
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
  @Type(() => RightOfWaySurveyDataDto)
  @IsOptional()
  surveyData?: RightOfWaySurveyDataDto;
}

export class UpdateRightOfWaySurveyDto {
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
  districtManagerComments?: string;

  @IsString()
  @IsOptional()
  projectManagerComments?: string;

  @IsString()
  @IsOptional()
  projectHeadComments?: string;

  @IsEnum(SurveyStatus)
  @IsOptional()
  status?: SurveyStatus;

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

  @ValidateNested()
  @Type(() => RightOfWaySurveyDataDto)
  @IsOptional()
  surveyData?: RightOfWaySurveyDataDto;
}

