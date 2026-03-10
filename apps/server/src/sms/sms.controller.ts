import { Controller, Post, Body, Get, Param, Query } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { RoleName } from "../common/enums/role.enum";
import { SmsService } from "./sms.service";
import { SingleSmsDto, BulkSmsDto, SendSmsResponseDto } from "./sms.dto";

@Controller("sms")
export class SmsController {
  constructor(private readonly smsService: SmsService) {}

  @Post("send")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async sendSingleSms(@Body() dto: SingleSmsDto): Promise<SendSmsResponseDto> {
    return this.smsService.sendSingleSms(dto);
  }

  @Post("send-bulk")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async sendBulkSms(@Body() dto: BulkSmsDto): Promise<SendSmsResponseDto> {
    return this.smsService.sendBulkSms(dto);
  }

  @Get("logs")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async getSmsLogs(
    @Query("limit") limit?: string,
    @Query("offset") offset?: string
  ) {
    return this.smsService.getSmsLogs(
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0
    );
  }

  @Get("logs/:id")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async getSmsLogById(@Param("id") id: string) {
    return this.smsService.getSmsLogById(id);
  }

  @Get("queue/stats")
  @Roles(RoleName.SuperUser, RoleName.ProjectHead)
  async getQueueStats() {
    return this.smsService.getQueueStats();
  }
}







