import { get, post, patch, remove } from "@/services/api";

export type SurveyStatus = "DRAFT" | "SUBMITTED" | "VERIFIED" | "REJECTED";

export type PanchayatPopSurveyData = {
  stateId?: string;
  districtId?: string;
  stateName?: string;
  districtName?: string;
  blockName?: string;
  oltLocation?: string;
  panchayatName?: string;
  districtCode?: string;
  blockCode?: string;
  lgdCode?: string;
  puccaBhawanAvailability?: boolean;
  security?: boolean;
  electricity?: boolean;
  electricityEBAvailability?: boolean;
  lowVoltageDirectiveAvailable?: boolean;
  batteryBankAvailable?: boolean;
  upsAvailable?: boolean;
  sitePhotographsAttached?: boolean;
  earthingAvailable?: boolean;
  rackSpaceAvailable?: boolean;
  dieselGeneratorAvailable?: boolean;
  smpsAvailable?: boolean;
  switchBoardType?: boolean | string; // Can be boolean (frontend) or string (backend)
  powerSockets?: boolean | string; // Can be boolean (frontend) or string (backend)
  powerInterruptionFrequency?: boolean | string; // Can be boolean (frontend) or string (backend)
  phase?: "Single" | "Three" | string;
  electricityHours?: string;
  earthingAccessoriesRequirement?: boolean | string; // Can be boolean (frontend) or string (backend)
  rackSpaceDetails?: string;
  dgNameAndModel?: string;
  dgCapacityInKVA?: string;
  dgRuntimeInHours?: string;
  dgConsumptionPerHour?: string;
  dgAutomaticOrManualStart?: boolean | string; // Can be boolean (frontend) or string (backend)
  dgDetails?: string;
  smpsNameAndModel?: string;
  smpsPowerCapacityInWatts?: string;
  totalNoOfRectifiers?: string;
  smpsDetails?: string;
  batteryNameAndModel?: string;
  batteryCapacityInAH?: string;
  noOfBatteries?: string;
  dimensionOfBattery?: string;
  batteryDetails?: string;
  upsNameAndModel?: string;
  upsCapacityInAH?: string;
  backupInHours?: string;
  upsDetails?: string;
  surveyEngineerName?: string;
  signature?: string;
  surveyDate?: string;
  surveyForwardDateForTPAAndSIAAssessment?: string;
  siaName?: string;
  siaSignature?: string;
  siaDate?: string;
  siaRemarks?: string;
  tpaName?: string;
  tpaSignature?: string;
  tpaDate?: string;
  tpaRemarks?: string;
  serviceProviderCable?: string;
  sewage?: string;
  roadExpansion?: string;
  waterPipeLaying?: string;
  drainage?: string;
  other?: string;
  piaSignOff?: boolean;
  siaSignOff?: boolean;
  tpaSignOff?: boolean;
};

export type PanchayatPopSurvey = {
  id: string;
  masterId: string;
  stateId: string;
  districtId: string;
  status: SurveyStatus;
  contactName?: string | null;
  contactPhone?: string | null;
  remarks?: string | null;
  districtManagerComments?: string | null;
  projectManagerComments?: string | null;
  projectHeadComments?: string | null;
  surveyData?: PanchayatPopSurveyData | null;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string | null;
  createdById?: string | null;
  districtManagerVerifiedById?: string | null;
  districtManagerVerifiedAt?: string | null;
  districtManagerApproved?: boolean;
  projectManagerVerifiedById?: string | null;
  projectManagerVerifiedAt?: string | null;
  projectManagerApproved?: boolean;
  projectHeadVerifiedById?: string | null;
  projectHeadVerifiedAt?: string | null;
  projectHeadApproved?: boolean;
  rejectedById?: string | null;
  rejectedAt?: string | null;
  rejectedBy?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    role?: {
      name: string;
    };
  } | null;
  master?: {
    id: string;
    uniqueId?: string | null;
    stateId: string;
    districtId: string;
    block: string;
    gramPanchayat: string;
    popName: string;
    state?: { id: string; name: string };
    district?: { id: string; name: string };
  };
};

export type CreatePanchayatPopSurveyDto = {
  masterId: string;
  stateId: string;
  districtId: string;
  contactName?: string;
  contactPhone?: string;
  remarks?: string;
  surveyData?: PanchayatPopSurveyData;
};

export type UpdatePanchayatPopSurveyDto = {
  contactName?: string;
  contactPhone?: string;
  remarks?: string;
  districtManagerComments?: string;
  projectManagerComments?: string;
  projectHeadComments?: string;
  status?: SurveyStatus;
  surveyData?: PanchayatPopSurveyData;
  // Approval fields - sent by frontend, but backend validates and sets based on authenticated user's role
  districtManagerApproved?: boolean;
  districtManagerVerifiedById?: string;
  projectManagerApproved?: boolean;
  projectManagerVerifiedById?: string;
  projectHeadApproved?: boolean;
  projectHeadVerifiedById?: string;
};

export type RightOfWaySurveyData = {
  stateId?: string;
  districtId?: string;
  spanId?: string;
  trenchId?: string;
  fromGpName?: string;
  toGpName?: string;
  hillyArea?: string;
  ghatArea?: string;
  forestArea?: string;
  plainArea?: string;
  riverCrossing?: string;
  culvert?: string;
  levelCrossing?: string;
  roadCross?: string;
  builtUpArea?: string;
  serviceProviderCable?: string;
  sewage?: string;
  roadExpansion?: string;
  waterPipeLaying?: string;
  drainage?: string;
  other?: string;
  piaSignOff?: boolean;
  siaSignOff?: boolean;
  tpaSignOff?: boolean;
};

export type RightOfWaySurvey = {
  id: string;
  masterId: string;
  stateId: string;
  districtId: string;
  status: SurveyStatus;
  contactName?: string | null;
  contactPhone?: string | null;
  remarks?: string | null;
  districtManagerComments?: string | null;
  projectManagerComments?: string | null;
  projectHeadComments?: string | null;
  createdById?: string | null;
  submittedAt?: string | null;
  districtManagerVerifiedById?: string | null;
  districtManagerVerifiedAt?: string | null;
  districtManagerApproved?: boolean;
  projectManagerVerifiedById?: string | null;
  projectManagerVerifiedAt?: string | null;
  projectManagerApproved?: boolean;
  projectHeadVerifiedById?: string | null;
  projectHeadVerifiedAt?: string | null;
  projectHeadApproved?: boolean;
  rejectedById?: string | null;
  rejectedAt?: string | null;
  rejectedBy?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    role?: {
      name: string;
    };
  } | null;
  surveyData?: RightOfWaySurveyData | null;
  createdAt: string;
  updatedAt: string;
  master?: {
    id: string;
    uniqueId?: string | null;
    stateId: string;
    districtId: string;
    spanId?: string | null;
    trenchId?: string | null;
    fromGpName?: string | null;
    toGpName?: string | null;
    state?: { id: string; name: string };
    district?: { id: string; name: string };
  };
};

export type CreateRightOfWaySurveyDto = {
  masterId: string;
  stateId: string;
  districtId: string;
  contactName?: string;
  contactPhone?: string;
  remarks?: string;
  surveyData?: RightOfWaySurveyData;
};

export type UpdateRightOfWaySurveyDto = {
  contactName?: string;
  contactPhone?: string;
  remarks?: string;
  districtManagerComments?: string;
  projectManagerComments?: string;
  projectHeadComments?: string;
  status?: SurveyStatus;
  surveyData?: RightOfWaySurveyData;
  // Approval fields - sent by frontend, but backend validates and sets based on authenticated user's role
  districtManagerApproved?: boolean;
  districtManagerVerifiedById?: string;
  projectManagerApproved?: boolean;
  projectManagerVerifiedById?: string;
  projectHeadApproved?: boolean;
  projectHeadVerifiedById?: string;
  rejectedById?: string;
  rejectedAt?: Date;
};

// Panchayat POP Survey APIs
export async function listPanchayatPopSurveys(stateId?: string, districtId?: string, createdById?: string) {
  const params: Record<string, string> = {};
  if (stateId) params.stateId = stateId;
  if (districtId) params.districtId = districtId;
  if (createdById) params.createdById = createdById;
  
  try {
    const result = await get<PanchayatPopSurvey[]>("/surveys/panchayat-pop", { params });
    return result;
  } catch (error) {
    console.error("[API] listPanchayatPopSurveys error:", error);
    throw error;
  }
}

export async function getPanchayatPopSurvey(id: string) {
  return get<PanchayatPopSurvey>(`/surveys/panchayat-pop/${id}`);
}

export async function createPanchayatPopSurvey(dto: CreatePanchayatPopSurveyDto) {
  try {
    const result = await post<PanchayatPopSurvey, CreatePanchayatPopSurveyDto>("/surveys/panchayat-pop", dto);
    return result;
  } catch (error) {
    console.error("[API] Error creating survey:", error);
    throw error;
  }
}

export async function updatePanchayatPopSurvey(id: string, dto: UpdatePanchayatPopSurveyDto) {
  console.log("[Surveys API] ========== updatePanchayatPopSurvey CALLED ==========");
  console.log("[Surveys API] Survey ID:", id);
  console.log("[Surveys API] Original DTO:", JSON.stringify(dto, null, 2));
  
  // Strip out any fields that shouldn't be in the update DTO (safety check)
  const { stateId, districtId, masterId, id: _id, createdAt, updatedAt, ...cleanDto } = dto as any;
  
  console.log("[Surveys API] Cleaned DTO (after removing disallowed fields):", JSON.stringify(cleanDto, null, 2));
  console.log("[Surveys API] About to call patch API...");
  
  try {
    const result = await patch<PanchayatPopSurvey, UpdatePanchayatPopSurveyDto>(`/surveys/panchayat-pop/${id}`, cleanDto);
    console.log("[Surveys API] ✅ API call successful, result:", result);
    return result;
  } catch (error) {
    console.error("[Surveys API] ❌ API call failed:", error);
    console.error("[API] FAILURE: Survey update failed", error);
    throw error;
  }
}

export async function verifyPanchayatPopSurvey(id: string) {
  return patch<PanchayatPopSurvey>(`/surveys/panchayat-pop/${id}/verify`);
}

export async function rejectPanchayatPopSurvey(id: string) {
  return patch<PanchayatPopSurvey>(`/surveys/panchayat-pop/${id}/reject`);
}

export async function deletePanchayatPopSurvey(id: string) {
  return remove<{ id: string }>(`/surveys/panchayat-pop/${id}`);
}

// Right of Way Survey APIs
export async function listRightOfWaySurveys(stateId?: string, districtId?: string, createdById?: string) {
  const params: Record<string, string> = {};
  if (stateId) params.stateId = stateId;
  if (districtId) params.districtId = districtId;
  if (createdById) params.createdById = createdById;
  
  try {
    const result = await get<RightOfWaySurvey[]>("/surveys/right-of-way", { params });
    return result;
  } catch (error) {
    console.error("[API] listRightOfWaySurveys error:", error);
    throw error;
  }
}

export async function getRightOfWaySurvey(id: string) {
  return get<RightOfWaySurvey>(`/surveys/right-of-way/${id}`);
}

export async function createRightOfWaySurvey(dto: CreateRightOfWaySurveyDto) {
  return post<RightOfWaySurvey, CreateRightOfWaySurveyDto>("/surveys/right-of-way", dto);
}

export async function updateRightOfWaySurvey(id: string, dto: UpdateRightOfWaySurveyDto) {
  console.log("[Surveys API] ========== updateRightOfWaySurvey CALLED ==========");
  console.log("[Surveys API] Survey ID:", id);
  console.log("[Surveys API] Original DTO:", JSON.stringify(dto, null, 2));
  
  // Strip out any fields that shouldn't be in the update DTO (safety check)
  const { stateId, districtId, masterId, id: _id, createdAt, updatedAt, ...cleanDto } = dto as any;
  
  console.log("[Surveys API] Cleaned DTO (after removing disallowed fields):", JSON.stringify(cleanDto, null, 2));
  console.log("[Surveys API] About to call patch API...");
  
  try {
    const result = await patch<RightOfWaySurvey, UpdateRightOfWaySurveyDto>(`/surveys/right-of-way/${id}`, cleanDto);
    console.log("[Surveys API] ✅ API call successful, result:", result);
    return result;
  } catch (error) {
    console.error("[Surveys API] ❌ API call failed:", error);
    console.error("[API] FAILURE: Survey update failed", error);
    throw error;
  }
}

export async function verifyRightOfWaySurvey(id: string) {
  return patch<RightOfWaySurvey>(`/surveys/right-of-way/${id}/verify`);
}

export async function rejectRightOfWaySurvey(id: string) {
  return patch<RightOfWaySurvey>(`/surveys/right-of-way/${id}/reject`);
}

export async function deleteRightOfWaySurvey(id: string) {
  return remove<{ id: string }>(`/surveys/right-of-way/${id}`);
}

