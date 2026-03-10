import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { StatesService } from "./states.service";
import { CreateStateDto, UpdateStateDto } from "./states.dto";
import { RequestUser } from "../common/types/request-user";

@Controller("states")
export class StatesController {
  constructor(private readonly statesService: StatesService) {}

  @Get()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager, RoleName.Supervisor)
  async listStates(@Req() req: { user: RequestUser }) {
    const actor = req.user;
    if (actor.role !== RoleName.SuperUser && actor.stateId) {
      return [await this.statesService.findOne(actor.stateId)];
    }
    return this.statesService.findAll();
  }

  @Post()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async createState(@Body() dto: CreateStateDto) {
    return this.statesService.create(dto);
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async updateState(@Param("id") id: string, @Body() dto: UpdateStateDto) {
    return this.statesService.update(id, dto);
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async removeState(@Param("id") id: string) {
    await this.statesService.remove(id);
    return { id };
  }
}

