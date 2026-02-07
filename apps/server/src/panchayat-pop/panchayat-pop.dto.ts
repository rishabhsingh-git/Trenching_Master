import { IsEnum, IsOptional, IsString, IsUUID, Length } from "class-validator";
import { SurveyStatus } from "../common/enums/survey-status.enum";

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

  @IsEnum(SurveyStatus)
  @IsOptional()
  status?: SurveyStatus;
}

