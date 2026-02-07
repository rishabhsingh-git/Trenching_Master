import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { District } from "./district.entity";
import { CreateDistrictDto, UpdateDistrictDto } from "./districts.dto";
import { StatesService } from "../states/states.service";

@Injectable()
export class DistrictsService {
  constructor(
    @InjectRepository(District)
    private readonly districtRepository: Repository<District>,
    private readonly statesService: StatesService
  ) {}

  async create(dto: CreateDistrictDto): Promise<District> {
    await this.statesService.findOne(dto.stateId);
    const district = this.districtRepository.create(dto);
    return this.districtRepository.save(district);
  }

  async findAll(stateId?: string): Promise<District[]> {
    const where = stateId ? { stateId } : {};
    return this.districtRepository.find({ where, order: { name: "ASC" } });
  }

  async findOne(id: string): Promise<District> {
    const district = await this.districtRepository.findOne({ where: { id } });
    if (!district) {
      throw new NotFoundException("District not found");
    }
    return district;
  }

  async update(id: string, dto: UpdateDistrictDto): Promise<District> {
    const district = await this.findOne(id);
    Object.assign(district, dto);
    return this.districtRepository.save(district);
  }

  async remove(id: string): Promise<void> {
    const district = await this.findOne(id);
    await this.districtRepository.softRemove(district);
  }
}

