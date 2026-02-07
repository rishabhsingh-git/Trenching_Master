import { IsArray, IsNumber, IsOptional, IsString, IsUUID, Length, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

export class RightOfWayExtraDto {
  @IsString()
  @Length(1, 255)
  key!: string;

  @IsString()
  @Length(1, 255)
  value!: string;
}

export class CreateRightOfWayMasterDto {
  @IsUUID()
  stateId!: string;

  @IsUUID()
  @IsOptional()
  districtId?: string;

  @IsString()
  @IsOptional()
  @Length(1, 120)
  spanId?: string;

  @IsString()
  @IsOptional()
  @Length(1, 120)
  trenchId?: string;

  @IsString()
  @IsOptional()
  @Length(1, 120)
  fromGpName?: string;

  @IsString()
  @IsOptional()
  @Length(1, 120)
  toGpName?: string;

  @IsNumber()
  startLatitude!: number;

  @IsNumber()
  startLongitude!: number;

  @IsNumber()
  endLatitude!: number;

  @IsNumber()
  endLongitude!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RightOfWayExtraDto)
  @IsOptional()
  extras?: RightOfWayExtraDto[];
}

