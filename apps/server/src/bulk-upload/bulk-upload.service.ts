import { BadRequestException, Injectable } from "@nestjs/common";
import { ValidationError, validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import * as XLSX from "xlsx";
import { CreatePanchayatPopMasterDto } from "../master-data/master-data.dto";
import { MasterDataService } from "../master-data/master-data.service";
import { DistrictsService } from "../districts/districts.service";
import { RightOfWayMasterService } from "../right-of-way/right-of-way-master.service";
import { CreateRightOfWayMasterDto } from "../right-of-way/right-of-way-master.dto";

type BulkPreviewResult<T> = {
  rows: T[];
  errors: Array<{ row: number; messages: string[] }>;
};

@Injectable()
export class BulkUploadService {
  constructor(
    private readonly masterDataService: MasterDataService,
    private readonly districtsService: DistrictsService,
    private readonly rightOfWayMasterService: RightOfWayMasterService
  ) {}

  parseFile(buffer: Buffer): Record<string, unknown>[] {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException("No sheet found in upload");
    }
    const sheet = workbook.Sheets[sheetName];
    return XLSX.utils.sheet_to_json(sheet, { defval: null });
  }

  parseFileAsRows(buffer: Buffer): unknown[][] {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BadRequestException("No sheet found in upload");
    }
    const sheet = workbook.Sheets[sheetName];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null }) as unknown[][];
  }

  async previewPanchayatPop(
    buffer: Buffer,
    stateId: string
  ): Promise<BulkPreviewResult<CreatePanchayatPopMasterDto>> {
    const rawRows = this.parseFileAsRows(buffer);
    const { headers, dataStartIndex } = this.extractHeaders(rawRows);
    const rows: CreatePanchayatPopMasterDto[] = [];
    const errors: Array<{ row: number; messages: string[] }> = [];
    const districtMap = await this.buildDistrictMap(stateId);

    for (let index = dataStartIndex; index < rawRows.length; index += 1) {
      const row = rawRows[index];
      const { dto, rowErrors } = this.mapRowToPanchayatPopRow(row, stateId, districtMap, headers);
      if (rowErrors.includes("Skipping header row")) {
        continue;
      }
      if (rowErrors.length > 0) {
        errors.push({ row: index + 1, messages: rowErrors });
        continue;
      }

      const validationErrors = await validate(dto);
      if (validationErrors.length > 0) {
        errors.push({
          row: index + 1,
          messages: validationErrors.flatMap((error: ValidationError) =>
            Object.values(error.constraints ?? {})
          )
        });
      } else {
        rows.push(dto);
      }
    }

    return { rows, errors };
  }

  async commitPanchayatPop(rows: CreatePanchayatPopMasterDto[]) {
    const saved: unknown[] = [];
    const errors: Array<{ row: number; message: string }> = [];
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      try {
        saved.push(await this.masterDataService.create(row));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to save row";
        errors.push({ row: index + 1, message });
      }
    }
    return { savedCount: saved.length, errors };
  }

  async previewRightOfWay(
    buffer: Buffer,
    stateId: string,
    districtId?: string | null
  ): Promise<BulkPreviewResult<CreateRightOfWayMasterDto>> {
    const rawRows = this.parseFileAsRows(buffer);
    const { headers, dataStartIndex } = this.extractHeaders(rawRows);
    const rows: CreateRightOfWayMasterDto[] = [];
    const errors: Array<{ row: number; messages: string[] }> = [];

    for (let index = dataStartIndex; index < rawRows.length; index += 1) {
      const row = rawRows[index];
      const { dto, rowErrors } = this.mapRowToRightOfWayRow(
        row,
        stateId,
        districtId ?? undefined,
        headers
      );
      if (rowErrors.includes("Skipping header row")) {
        continue;
      }
      if (rowErrors.length > 0) {
        errors.push({ row: index + 1, messages: rowErrors });
        continue;
      }

      const validationErrors = await validate(dto);
      if (validationErrors.length > 0) {
        errors.push({
          row: index + 1,
          messages: validationErrors.flatMap((error: ValidationError) =>
            Object.values(error.constraints ?? {})
          )
        });
      } else {
        rows.push(dto);
      }
    }

    return { rows, errors };
  }

  async commitRightOfWay(rows: CreateRightOfWayMasterDto[]) {
    const saved: unknown[] = [];
    for (const row of rows) {
      saved.push(await this.rightOfWayMasterService.create(row));
    }
    return { savedCount: saved.length };
  }

  private async buildDistrictMap(stateId: string) {
    const districts = await this.districtsService.findAll(stateId);
    const map = new Map<string, string>();
    districts.forEach((district) => {
      map.set(this.normalizeName(district.name), district.id);
    });
    return map;
  }

  private mapRowToPanchayatPop(
    row: Record<string, unknown>,
    stateId: string,
    districtMap: Map<string, string>
  ): { dto: CreatePanchayatPopMasterDto; rowErrors: string[] } {
    const normalized = this.normalizeRow(row);
    const rowErrors: string[] = [];

    const districtName = this.getString(normalized, ["districtname"]);
    const districtCode = this.getString(normalized, ["districtcode", "distcode"]);
    const block = this.getString(normalized, ["blockname", "block"]);
    const gramPanchayat = this.getString(normalized, ["panchayatname", "grampanchayat"]);
    const popName = this.getString(normalized, ["oltlocation", "popname", "panchayatname"]);
    const latitude = this.getNumber(normalized, ["latitude"]);
    const longitude = this.getNumber(normalized, ["longitude"]);

    let districtId: string | undefined;
    if (!districtName) {
      if (districtCode) {
        districtId = districtMap.get(this.normalizeName(districtCode));
      }
      if (!districtId) {
        rowErrors.push("District Name is required");
      }
    } else {
      districtId = districtMap.get(this.normalizeName(districtName));
      if (!districtId && districtCode) {
        districtId = districtMap.get(this.normalizeName(districtCode));
      }
      if (!districtId) {
        rowErrors.push(`District not found for state: ${districtName}`);
      }
    }
    const resolvedBlock = block ?? "NA";
    const resolvedGramPanchayat = gramPanchayat ?? "NA";
    const resolvedPopName = popName ?? "NA";

    const coords = this.getString(normalized, ["latitudelongitudeofthepanchayatpop"]);
    let resolvedLat = latitude;
    let resolvedLng = longitude;
    if ((!resolvedLat || !resolvedLng) && coords) {
      const parts = coords.split(/[, ]+/).filter(Boolean);
      if (parts.length >= 2) {
        resolvedLat = resolvedLat ?? this.toNumber(parts[0]);
        resolvedLng = resolvedLng ?? this.toNumber(parts[1]);
      }
    }

    if (resolvedLat == null || Number.isNaN(resolvedLat)) {
      rowErrors.push("Latitude is required");
    }
    if (resolvedLng == null || Number.isNaN(resolvedLng)) {
      rowErrors.push("Longitude is required");
    }

    const dto = plainToInstance(
      CreatePanchayatPopMasterDto,
      {
        stateId,
        districtId: districtId ?? "",
        block: resolvedBlock,
        gramPanchayat: resolvedGramPanchayat,
        popName: resolvedPopName,
        latitude: resolvedLat ?? 0,
        longitude: resolvedLng ?? 0
      },
      { enableImplicitConversion: true }
    );

    return { dto, rowErrors };
  }

  private mapRowToPanchayatPopRow(
    row: unknown[],
    stateId: string,
    districtMap: Map<string, string>,
    headers: string[]
  ): { dto: CreatePanchayatPopMasterDto; rowErrors: string[] } {
    const rowErrors: string[] = [];

    const districtName =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("district") && !header.includes("code")
      ) ?? this.getCellString(row, 5);
    const districtCode =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("district") && header.includes("code")
      ) ?? this.getCellString(row, 6);
    const block =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("block") && !header.includes("code")
      ) ?? this.getCellString(row, 7);
    const popName =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("olt") || header.includes("pop") || header.includes("location")
      ) ?? this.getCellString(row, 9);
    const gramPanchayat =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("panchayat") || header.includes("gp")
      ) ?? this.getCellString(row, 12);
    const latitude =
      this.getCellNumberByHeader(headers, row, (header) => header === "latitude") ??
      this.getCellNumber(row, 16);
    const longitude =
      this.getCellNumberByHeader(headers, row, (header) => header === "longitude") ??
      this.getCellNumber(row, 17);

    const extras = this.collectExtras(row, headers);

    const hasAnyValue =
      districtName ||
      districtCode ||
      block ||
      popName ||
      gramPanchayat ||
      latitude != null ||
      longitude != null;
    if (!hasAnyValue) {
      return { dto: this.emptyPanchayatPop(stateId), rowErrors: ["Skipping header row"] };
    }
    const headerKeys = new Set([
      "districtname",
      "district",
      "blockname",
      "block",
      "panchayatname",
      "grampanchayat",
      "oltlocation",
      "popname",
      "latitude",
      "longitude"
    ]);
    const hasHeaderLikeValue = [districtName, block, popName, gramPanchayat].some(
      (value) => value && headerKeys.has(this.normalizeKey(value))
    );
    if (hasHeaderLikeValue && latitude == null && longitude == null && !districtCode) {
      return { dto: this.emptyPanchayatPop(stateId), rowErrors: ["Skipping header row"] };
    }

    let districtId: string | undefined;
    if (!districtName) {
      if (districtCode) {
        districtId = districtMap.get(this.normalizeName(districtCode));
      }
      if (!districtId) {
        rowErrors.push("District Name is required");
      }
    } else {
      districtId = districtMap.get(this.normalizeName(districtName));
      if (!districtId && districtCode) {
        districtId = districtMap.get(this.normalizeName(districtCode));
      }
      if (!districtId) {
        rowErrors.push(`District not found for state: ${districtName}`);
      }
    }

    const resolvedBlock = block ?? "NA";
    const resolvedGramPanchayat = gramPanchayat ?? "NA";
    const resolvedPopName = popName ?? "NA";

    let resolvedLatitude = latitude;
    let resolvedLongitude = longitude;

    if (resolvedLatitude == null) {
      resolvedLatitude = this.getCellNumberByHeader(headers, row, (header) =>
        header.includes("latitudelongitudeofthepanchayatpoplatitude")
      );
    }
    if (resolvedLongitude == null) {
      resolvedLongitude = this.getCellNumberByHeader(headers, row, (header) =>
        header.includes("latitudelongitudeofthepanchayatpoplongitude")
      );
    }
    if (resolvedLatitude == null) {
      resolvedLatitude = this.getCellNumberByHeader(
        headers,
        row,
        (header) => header.includes("latitude") && !header.includes("longitude")
      );
    }
    if (resolvedLongitude == null) {
      resolvedLongitude = this.getCellNumberByHeader(
        headers,
        row,
        (header) => header.includes("longitude") && !header.includes("latitude")
      );
    }
    if (resolvedLatitude == null || resolvedLongitude == null) {
      const coordsValue = this.getCellStringByHeader(headers, row, (header) =>
        header.includes("latitudelongitudeofthepanchayatpop")
      );
      if (coordsValue) {
        const parts = coordsValue.split(/[, ]+/).filter(Boolean);
        if (parts.length >= 2) {
          resolvedLatitude = resolvedLatitude ?? this.toNumber(parts[0]);
          resolvedLongitude = resolvedLongitude ?? this.toNumber(parts[1]);
        }
      }
    }
    if (resolvedLatitude == null || resolvedLongitude == null) {
      const indices = this.getHeaderIndices(headers, (header) =>
        header.includes("latitudelongitudeofthepanchayatpop")
      );
      if (indices.length >= 2) {
        resolvedLatitude = resolvedLatitude ?? this.getCellNumber(row, indices[0]);
        resolvedLongitude = resolvedLongitude ?? this.getCellNumber(row, indices[1]);
      }
    }

    if (resolvedLatitude == null || Number.isNaN(resolvedLatitude)) {
      resolvedLatitude = 0;
    }
    if (resolvedLongitude == null || Number.isNaN(resolvedLongitude)) {
      resolvedLongitude = 0;
    }

    const dto = plainToInstance(
      CreatePanchayatPopMasterDto,
      {
        stateId,
        districtId: districtId ?? "",
        block: resolvedBlock,
        gramPanchayat: resolvedGramPanchayat,
        popName: resolvedPopName,
        latitude: resolvedLatitude,
        longitude: resolvedLongitude,
        extras
      },
      { enableImplicitConversion: true }
    );

    return { dto, rowErrors };
  }

  private mapRowToRightOfWay(
    row: Record<string, unknown>,
    stateId: string,
    districtId?: string
  ): { dto: CreateRightOfWayMasterDto; rowErrors: string[] } {
    const normalized = this.normalizeRow(row);
    const rowErrors: string[] = [];

    const spanId = this.getString(normalized, ["spanid"]);
    const trenchId = this.getString(normalized, ["trunchid", "trenchid"]);
    const fromGpName = this.getString(normalized, ["fromgpname"]);
    const toGpName = this.getString(normalized, ["togpname"]);
    const startLatitude = this.getNumber(normalized, ["startlatitude"]);
    const startLongitude = this.getNumber(normalized, ["startlongitude"]);
    const endLatitude = this.getNumber(normalized, ["endlatitude"]);
    const endLongitude = this.getNumber(normalized, ["endlongitude"]);
    const resolvedSpanId = spanId ?? "NA";
    const resolvedTrenchId = trenchId ?? "NA";
    const resolvedFromGpName = fromGpName ?? "NA";
    const resolvedToGpName = toGpName ?? "NA";
    const resolvedStartLatitude = startLatitude ?? 0;
    const resolvedStartLongitude = startLongitude ?? 0;
    const resolvedEndLatitude = endLatitude ?? 0;
    const resolvedEndLongitude = endLongitude ?? 0;

    const dto = plainToInstance(
      CreateRightOfWayMasterDto,
      {
        stateId,
        districtId,
        spanId: resolvedSpanId,
        trenchId: resolvedTrenchId,
        fromGpName: resolvedFromGpName,
        toGpName: resolvedToGpName,
        startLatitude: resolvedStartLatitude,
        startLongitude: resolvedStartLongitude,
        endLatitude: resolvedEndLatitude,
        endLongitude: resolvedEndLongitude
      },
      { enableImplicitConversion: true }
    );

    return { dto, rowErrors };
  }

  private mapRowToRightOfWayRow(
    row: unknown[],
    stateId: string,
    districtId: string | undefined,
    headers: string[]
  ): { dto: CreateRightOfWayMasterDto; rowErrors: string[] } {
    const rowErrors: string[] = [];
    const serialHeaderKeys = new Set(["srno", "sno", "serialno", "serialnumber"]);
    const hasSerialHeader = headers.some((header) => serialHeaderKeys.has(this.normalizeKey(header)));
    const firstCell = this.getCellString(row, 0);
    const secondCell = this.getCellString(row, 1);
    const firstLooksSerial =
      (firstCell != null && this.isNumericString(firstCell)) ||
      (firstCell == null && secondCell != null && !this.isNumericString(secondCell));
    const inferredSerialColumn = !hasSerialHeader && this.normalizeKey(headers[0] ?? "") === "column1" && firstLooksSerial;
    const baseIndex = hasSerialHeader || inferredSerialColumn ? 1 : 0;

    const spanId =
      this.getCellStringByHeader(headers, row, (header) => header.includes("spanid")) ??
      this.getCellString(row, baseIndex);
    const trenchId =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("trenchid") || header.includes("trunchid")
      ) ?? this.getCellString(row, baseIndex + 1);
    const fromGpName =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("fromgpname") || header.includes("fromgp")
      ) ?? this.getCellString(row, baseIndex + 2);
    const toGpName =
      this.getCellStringByHeader(headers, row, (header) =>
        header.includes("togpname") || header.includes("togp")
      ) ?? this.getCellString(row, baseIndex + 3);

    const startLatitude =
      this.getCellNumberByHeader(headers, row, (header) => header.includes("startlatitude")) ??
      this.getCellNumberByHeader(headers, row, (header) =>
        header.includes("startlat")
      ) ??
      this.getCellNumber(row, baseIndex + 4);
    const startLongitude =
      this.getCellNumberByHeader(headers, row, (header) => header.includes("startlongitude")) ??
      this.getCellNumberByHeader(headers, row, (header) =>
        header.includes("startlng") || header.includes("startlong")
      ) ??
      this.getCellNumber(row, baseIndex + 5);
    const endLatitude =
      this.getCellNumberByHeader(headers, row, (header) => header.includes("endlatitude")) ??
      this.getCellNumberByHeader(headers, row, (header) => header.includes("endlat")) ??
      this.getCellNumber(row, baseIndex + 6);
    const endLongitude =
      this.getCellNumberByHeader(headers, row, (header) => header.includes("endlongitude")) ??
      this.getCellNumberByHeader(headers, row, (header) =>
        header.includes("endlng") || header.includes("endlong")
      ) ??
      this.getCellNumber(row, baseIndex + 7);

    const hasAnyValue =
      spanId ||
      trenchId ||
      fromGpName ||
      toGpName ||
      startLatitude != null ||
      startLongitude != null ||
      endLatitude != null ||
      endLongitude != null;
    if (!hasAnyValue) {
      return { dto: plainToInstance(CreateRightOfWayMasterDto, { stateId }), rowErrors: ["Skipping header row"] };
    }

    const extras = this.collectRowExtras(row, headers);

    const resolvedSpanId = spanId ?? "NA";
    const resolvedTrenchId = trenchId ?? "NA";
    const resolvedFromGpName = fromGpName ?? "NA";
    const resolvedToGpName = toGpName ?? "NA";
    const resolvedStartLatitude = startLatitude ?? 0;
    const resolvedStartLongitude = startLongitude ?? 0;
    const resolvedEndLatitude = endLatitude ?? 0;
    const resolvedEndLongitude = endLongitude ?? 0;

    const dto = plainToInstance(
      CreateRightOfWayMasterDto,
      {
        stateId,
        districtId,
        spanId: resolvedSpanId,
        trenchId: resolvedTrenchId,
        fromGpName: resolvedFromGpName,
        toGpName: resolvedToGpName,
        startLatitude: resolvedStartLatitude,
        startLongitude: resolvedStartLongitude,
        endLatitude: resolvedEndLatitude,
        endLongitude: resolvedEndLongitude,
        extras
      },
      { enableImplicitConversion: true }
    );

    return { dto, rowErrors };
  }

  private normalizeRow(row: Record<string, unknown>) {
    const normalized: Record<string, unknown> = {};
    Object.entries(row).forEach(([key, value]) => {
      normalized[this.normalizeKey(key)] = value;
    });
    return normalized;
  }

  private normalizeKey(value: string) {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  private normalizeName(value: string) {
    return value.trim().toLowerCase().replace(/\s+/g, " ");
  }

  private extractHeaders(rows: unknown[][]) {
    let dataStartIndex = 0;
    for (let i = 0; i < rows.length; i += 1) {
      const cell = rows[i]?.[0];
      if (typeof cell === "number") {
        dataStartIndex = i;
        break;
      }
      if (typeof cell === "string") {
        const value = cell.trim();
        if (value && !Number.isNaN(Number(value))) {
          dataStartIndex = i;
          break;
        }
      }
    }
    const headerRows = rows.slice(0, dataStartIndex) as unknown[][];
    const maxColumns = rows.reduce((max, row) => Math.max(max, row.length), 0);
    const normalizedHeaderRows = headerRows.map((row) => {
      const filled: string[] = [];
      let lastValue = "";
      for (let col = 0; col < maxColumns; col += 1) {
        const cell = row[col];
        const text =
          typeof cell === "string" ? cell.replace(/\s+/g, " ").trim() : "";
        if (text) {
          lastValue = text;
          filled[col] = text;
        } else {
          filled[col] = lastValue;
        }
      }
      return filled;
    });

    const headers: string[] = [];
    for (let col = 0; col < maxColumns; col += 1) {
      const parts = normalizedHeaderRows
        .map((row) => row[col])
        .filter((value) => value.length > 0);
      const merged = Array.from(new Set(parts)).join(" ").replace(/\s+/g, " ").trim();
      headers.push(merged);
    }
    const uniqueHeaders = this.ensureUniqueHeaders(headers);
    return { headers: uniqueHeaders, dataStartIndex };
  }

  private ensureUniqueHeaders(headers: string[]) {
    const counts = new Map<string, number>();
    return headers.map((header, index) => {
      const base = header && header.trim().length > 0 ? header.trim() : `column_${index + 1}`;
      const count = counts.get(base) ?? 0;
      counts.set(base, count + 1);
      return count === 0 ? base : `${base}__${count + 1}`;
    });
  }

  private getCellString(row: unknown[], index: number) {
    const value = row[index];
    if (typeof value === "string" && value.trim().length > 0) {
      const trimmed = value.trim();
      if (/^(na|n\/a)$/i.test(trimmed)) {
        return undefined;
      }
      return trimmed;
    }
    if (typeof value === "number") {
      return String(value);
    }
    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    return undefined;
  }

  private getCellRawString(row: unknown[], index: number) {
    const value = row[index];
    if (typeof value === "string") {
      return value.trim();
    }
    if (typeof value === "number") {
      return String(value);
    }
    if (typeof value === "boolean") {
      return value ? "Yes" : "No";
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    return undefined;
  }

  private getCellNumber(row: unknown[], index: number) {
    const value = row[index];
    if (typeof value === "number") {
      return value;
    }
    if (typeof value === "string") {
      const parsed = this.toNumber(value);
      if (parsed != null) {
        return parsed;
      }
    }
    return undefined;
  }

  private getCellNumberByHeader(
    headers: string[],
    row: unknown[],
    matcher: (normalizedHeader: string) => boolean
  ) {
    for (let index = 0; index < headers.length; index += 1) {
      const header = headers[index];
      if (!header) {
        continue;
      }
      const normalized = this.normalizeKey(header);
      if (!matcher(normalized)) {
        continue;
      }
      const value = this.getCellNumber(row, index);
      if (value != null) {
        return value;
      }
    }
    return undefined;
  }

  private getCellStringByHeader(
    headers: string[],
    row: unknown[],
    matcher: (normalizedHeader: string) => boolean
  ) {
    const indices = this.getHeaderIndices(headers, matcher);
    for (const index of indices) {
      const value = this.getCellString(row, index);
      if (value) {
        return value;
      }
    }
    return undefined;
  }

  private getHeaderIndices(headers: string[], matcher: (normalizedHeader: string) => boolean) {
    const indices: number[] = [];
    for (let index = 0; index < headers.length; index += 1) {
      const header = headers[index];
      if (!header) {
        continue;
      }
      const normalized = this.normalizeKey(header);
      if (matcher(normalized)) {
        indices.push(index);
      }
    }
    return indices;
  }

  private emptyPanchayatPop(stateId: string): CreatePanchayatPopMasterDto {
    return plainToInstance(
      CreatePanchayatPopMasterDto,
      {
        stateId,
        districtId: "",
        block: "",
        gramPanchayat: "",
        popName: "",
        latitude: undefined,
        longitude: undefined
      },
      { enableImplicitConversion: true }
    );
  }

  private collectExtras(row: unknown[], headers: string[]) {
    const extras: Array<{ key: string; value: string }> = [];
    this.pushExtra(extras, "stateCode", this.getCellString(row, 2));
    this.pushExtra(extras, "ba", this.getCellString(row, 3));
    this.pushExtra(extras, "oa", this.getCellString(row, 4));
    this.pushExtra(extras, "districtCode", this.getCellString(row, 6));
    this.pushExtra(extras, "blockCode", this.getCellString(row, 8));
    this.pushExtra(extras, "lgdCode", this.getCellString(row, 10));
    this.pushExtra(extras, "popStatus", this.getCellString(row, 11));
    this.pushExtra(extras, "gramPanchayatId", this.getCellString(row, 13));
    this.pushExtra(extras, "siteAddress", this.getCellString(row, 14));
    this.pushExtra(extras, "ringName", this.getCellString(row, 15));
    headers.forEach((header, index) => {
      const value = this.getCellString(row, index);
      const resolvedHeader = header && header.trim().length > 0 ? header : `column_${index + 1}`;
      const resolvedValue = value ?? "NA";
      this.pushExtra(extras, this.formatHeaderKey(index, resolvedHeader), resolvedValue);
    });
    return extras.length > 0 ? extras : undefined;
  }

  private collectRowExtras(row: unknown[], headers: string[]) {
    const extras: Array<{ key: string; value: string }> = [];
    const serialHeaderKeys = new Set(["srno", "sno", "serialno", "serialnumber"]);
    headers.forEach((header, index) => {
      const value = this.getCellRawString(row, index);
      const resolvedHeader = header && header.trim().length > 0 ? header.trim().replace(/\s+/g, " ") : `column_${index + 1}`;
      const normalizedHeader = this.normalizeKey(resolvedHeader);
      const looksSerial =
        normalizedHeader === "column1" &&
        ((value != null && this.isNumericString(value)) || (value == null && index === 0));
      if (serialHeaderKeys.has(normalizedHeader) || looksSerial) {
        return;
      }
      const resolvedValue = value && value.trim().length > 0 ? value : "NA";
      extras.push({ key: resolvedHeader, value: resolvedValue });
    });
    return extras.length > 0 ? extras : undefined;
  }

  private isNumericString(value: string) {
    return /^-?\d+(\.\d+)?$/.test(value.trim());
  }

  private pushExtra(
    extras: Array<{ key: string; value: string }>,
    key: string,
    value?: string
  ) {
    if (value && value.trim().length > 0) {
      extras.push({ key, value });
    }
  }

  private formatHeaderKey(index: number, header: string) {
    const trimmed = header.trim().replace(/\s+/g, " ");
    const suffix = trimmed.length > 220 ? `${trimmed.slice(0, 220)}...` : trimmed;
    return `__col_${index + 1}__${suffix}`;
  }

  private getString(row: Record<string, unknown>, keys: string[]) {
    for (const key of keys) {
      const value = row[key];
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
      if (typeof value === "number") {
        return String(value);
      }
    }
    return undefined;
  }

  private getNumber(row: Record<string, unknown>, keys: string[]) {
    for (const key of keys) {
      const value = row[key];
      if (typeof value === "number") {
        return value;
      }
      if (typeof value === "string") {
        const parsed = this.toNumber(value);
        if (parsed != null) {
          return parsed;
        }
      }
    }
    return undefined;
  }

  private toNumber(value: string) {
    const cleaned = value.replace(/[^0-9.+-]/g, "");
    if (!cleaned) {
      return undefined;
    }
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
}

