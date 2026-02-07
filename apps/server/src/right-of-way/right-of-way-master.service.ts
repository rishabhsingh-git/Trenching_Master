import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { RightOfWayMaster } from "./right-of-way-master.entity";
import { CreateRightOfWayMasterDto } from "./right-of-way-master.dto";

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
    private readonly masterRepository: Repository<RightOfWayMaster>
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
      order: { createdAt: "DESC" }
    });
    console.log("ROW master query", { stateId, districtId, count: rows.length });
    return rows;
  }

  async create(dto: CreateRightOfWayMasterDto): Promise<RightOfWayMaster> {
    const master = this.masterRepository.create(dto);
    return this.masterRepository.save(master);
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

