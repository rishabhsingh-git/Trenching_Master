import { Controller, Delete, Get, Query, UseGuards } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { DistrictGuard } from "../common/guards/district.guard";
import { StateGuard } from "../common/guards/state.guard";
import { RightOfWayMasterService } from "./right-of-way-master.service";

@Controller("master-data/right-of-way")
@UseGuards(StateGuard, DistrictGuard)
export class RightOfWayMasterController {
  constructor(private readonly masterService: RightOfWayMasterService) {}

  @Get()
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async list(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterService.findAll(stateId, districtId);
  }

  @Delete("reset")
  @Roles(
    RoleName.SuperUser,
    RoleName.ProjectHead,
    RoleName.ProjectManager,
    RoleName.DistrictManager,
    RoleName.Supervisor
  )
  async reset(@Query("stateId") stateId?: string, @Query("districtId") districtId?: string) {
    return this.masterService.removeAll(stateId, districtId);
  }
}


