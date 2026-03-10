import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { StateGuard } from "../common/guards/state.guard";
import { DistrictsService } from "./districts.service";
import { CreateDistrictDto, UpdateDistrictDto } from "./districts.dto";
import { RequestUser } from "../common/types/request-user";

@Controller("districts")
@UseGuards(StateGuard)
export class DistrictsController {
  constructor(private readonly districtsService: DistrictsService) {}

  @Get()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager, RoleName.Supervisor)
  async listDistricts(@Req() req: { user: RequestUser }, @Query("stateId") stateId?: string) {
    const actor = req.user;
    const scopedStateId =
      actor.role === RoleName.SuperUser ? stateId ?? null : stateId ?? actor.stateId ?? null;
    if (!scopedStateId) {
      return [];
    }
    return this.districtsService.findAll(scopedStateId);
  }

  @Post()
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async createDistrict(@Body() dto: CreateDistrictDto) {
    return this.districtsService.create(dto);
  }

  @Patch(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async updateDistrict(@Param("id") id: string, @Body() dto: UpdateDistrictDto) {
    return this.districtsService.update(id, dto);
  }

  @Delete(":id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager)
  async removeDistrict(@Param("id") id: string) {
    await this.districtsService.remove(id);
    return { id };
  }
}

