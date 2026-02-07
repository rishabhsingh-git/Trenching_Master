import { get, post, patch, remove } from "@/services/api";

export type SurveyStatus = "DRAFT" | "SUBMITTED" | "VERIFIED" | "REJECTED";

export type PanchayatPopSurveyData = {
  stateId?: string;
  districtId?: string;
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
  switchBoardType?: string;
  powerSockets?: string;
  powerInterruptionFrequency?: string;
  phase?: string;
  earthingAccessoriesRequirement?: string;
  rackSpaceDetails?: string;
  dgNameAndModel?: string;
  dgCapacityInKVA?: string;
  dgRuntimeInHours?: string;
  dgConsumptionPerHour?: string;
  dgAutomaticOrManualStart?: string;
  smpsNameAndModel?: string;
  smpsPowerCapacityInWatts?: string;
  totalNoOfRectifiers?: string;
  batteryNameAndModel?: string;
  batteryCapacityInAH?: string;
  noOfBatteries?: string;
  dimensionOfBattery?: string;
  upsNameAndModel?: string;
  upsCapacityInAH?: string;
  backupInHours?: string;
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
  projectManagerComments?: string | null;
  projectHeadComments?: string | null;
  surveyData?: PanchayatPopSurveyData | null;
  createdAt: string;
  updatedAt: string;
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
  projectManagerComments?: string;
  projectHeadComments?: string;
  status?: SurveyStatus;
  surveyData?: PanchayatPopSurveyData;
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
  projectManagerComments?: string | null;
  projectHeadComments?: string | null;
  surveyData?: RightOfWaySurveyData | null;
  createdAt: string;
  updatedAt: string;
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
  projectManagerComments?: string;
  projectHeadComments?: string;
  status?: SurveyStatus;
  surveyData?: RightOfWaySurveyData;
};

// Panchayat POP Survey APIs
export async function listPanchayatPopSurveys(stateId?: string, districtId?: string) {
  return get<PanchayatPopSurvey[]>("/surveys/panchayat-pop", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function getPanchayatPopSurvey(id: string) {
  return get<PanchayatPopSurvey>(`/surveys/panchayat-pop/${id}`);
}

export async function createPanchayatPopSurvey(dto: CreatePanchayatPopSurveyDto) {
  return post<PanchayatPopSurvey, CreatePanchayatPopSurveyDto>("/surveys/panchayat-pop", dto);
}

export async function updatePanchayatPopSurvey(id: string, dto: UpdatePanchayatPopSurveyDto) {
  return patch<PanchayatPopSurvey, UpdatePanchayatPopSurveyDto>(`/surveys/panchayat-pop/${id}`, dto);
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
export async function listRightOfWaySurveys(stateId?: string, districtId?: string) {
  return get<RightOfWaySurvey[]>("/surveys/right-of-way", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function getRightOfWaySurvey(id: string) {
  return get<RightOfWaySurvey>(`/surveys/right-of-way/${id}`);
}

export async function createRightOfWaySurvey(dto: CreateRightOfWaySurveyDto) {
  return post<RightOfWaySurvey, CreateRightOfWaySurveyDto>("/surveys/right-of-way", dto);
}

export async function updateRightOfWaySurvey(id: string, dto: UpdateRightOfWaySurveyDto) {
  return patch<RightOfWaySurvey, UpdateRightOfWaySurveyDto>(`/surveys/right-of-way/${id}`, dto);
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

