import { IsArray, IsNumber, IsOptional, IsString, IsUUID, Length, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

export class MasterDataExtraDto {
  @IsString()
  @Length(1, 255)
  key!: string;

  @IsString()
  @Length(1, 255)
  value!: string;
}

export class CreatePanchayatPopMasterDto {
  @IsUUID()
  stateId!: string;

  @IsUUID()
  districtId!: string;

  @IsString()
  @Length(2, 120)
  block!: string;

  @IsString()
  @Length(2, 120)
  gramPanchayat!: string;

  @IsString()
  @Length(2, 120)
  popName!: string;

  @IsNumber()
  @IsOptional()
  latitude?: number;

  @IsNumber()
  @IsOptional()
  longitude?: number;

  @IsNumber()
  @IsOptional()
  endsAtLatitude?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MasterDataExtraDto)
  @IsOptional()
  extras?: MasterDataExtraDto[];
}

export class UpdatePanchayatPopMasterDto {
  @IsString()
  @Length(2, 120)
  @IsOptional()
  block?: string;

  @IsString()
  @Length(2, 120)
  @IsOptional()
  gramPanchayat?: string;

  @IsString()
  @Length(2, 120)
  @IsOptional()
  popName?: string;

  @IsNumber()
  @IsOptional()
  latitude?: number;

  @IsNumber()
  @IsOptional()
  longitude?: number;

  @IsNumber()
  @IsOptional()
  endsAtLatitude?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MasterDataExtraDto)
  @IsOptional()
  extras?: MasterDataExtraDto[];
}

