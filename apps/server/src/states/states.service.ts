import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { State } from "./state.entity";
import { CreateStateDto, UpdateStateDto } from "./states.dto";

@Injectable()
export class StatesService {
  constructor(
    @InjectRepository(State)
    private readonly stateRepository: Repository<State>
  ) {}

  async create(dto: CreateStateDto): Promise<State> {
    const state = this.stateRepository.create(dto);
    return this.stateRepository.save(state);
  }

  async findAll(): Promise<State[]> {
    return this.stateRepository.find({ order: { name: "ASC" } });
  }

  async findOne(id: string): Promise<State> {
    const state = await this.stateRepository.findOne({ where: { id } });
    if (!state) {
      throw new NotFoundException("State not found");
    }
    return state;
  }

  async update(id: string, dto: UpdateStateDto): Promise<State> {
    const state = await this.findOne(id);
    Object.assign(state, dto);
    return this.stateRepository.save(state);
  }

  async remove(id: string): Promise<void> {
    const state = await this.findOne(id);
    await this.stateRepository.softRemove(state);
  }
}

