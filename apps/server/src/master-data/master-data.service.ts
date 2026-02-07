import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { PanchayatPopMaster } from "./panchayat-pop-master.entity";
import { CreatePanchayatPopMasterDto, UpdatePanchayatPopMasterDto } from "./master-data.dto";
import { MasterDataExtra } from "./master-data-extra.entity";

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
    private readonly extraRepository: Repository<MasterDataExtra>
  ) {}

  async create(dto: CreatePanchayatPopMasterDto): Promise<PanchayatPopMaster> {
    const master = this.masterRepository.create({
      ...dto,
      extras: dto.extras?.map((extra) => this.extraRepository.create(extra)) ?? []
    });
    return this.masterRepository.save(master);
  }

  async findAll(stateId?: string, districtId?: string): Promise<PanchayatPopMaster[]> {
    const where = {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    };
    return this.masterRepository.find({
      where,
      relations: ["extras"],
      order: { createdAt: "DESC" }
    });
  }

  async findOne(id: string): Promise<PanchayatPopMaster> {
    const master = await this.masterRepository.findOne({
      where: { id },
      relations: ["extras"]
    });
    if (!master) {
      throw new NotFoundException("Master data not found");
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
}

