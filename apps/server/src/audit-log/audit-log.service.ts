import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuditLog } from "./audit-log.entity";
import { AuditAction } from "../common/enums/audit-action.enum";

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>
  ) {}

  async log(params: {
    entityName: string;
    entityId: string;
    action: AuditAction;
    actorId?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<AuditLog> {
    const entry = this.auditRepository.create(params);
    return this.auditRepository.save(entry);
  }

  async findAll(): Promise<AuditLog[]> {
    return this.auditRepository.find({ order: { createdAt: "DESC" } });
  }
}

