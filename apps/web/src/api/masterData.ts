import { get, patch, remove } from "@/services/api";
import { PanchayatPopMasterRecord, RightOfWayMasterRecord } from "@/types/masterData";

export async function listPanchayatPopMaster(stateId?: string, districtId?: string) {
  return get<PanchayatPopMasterRecord[]>("/master-data/panchayat-pop", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function updatePanchayatPopMaster(
  id: string,
  payload: Partial<PanchayatPopMasterRecord>
) {
  return patch<PanchayatPopMasterRecord, Partial<PanchayatPopMasterRecord>>(
    `/master-data/panchayat-pop/${id}`,
    payload
  );
}

export async function deletePanchayatPopMaster(id: string) {
  return remove<{ id: string }>(`/master-data/panchayat-pop/${id}`);
}

export async function listRightOfWayMaster(stateId?: string, districtId?: string) {
  return get<RightOfWayMasterRecord[]>("/master-data/right-of-way", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function resetPanchayatPopMaster(stateId?: string, districtId?: string) {
  return remove<{ deleted: number }>("/master-data/panchayat-pop/reset", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function resetRightOfWayMaster(stateId?: string, districtId?: string) {
  return remove<{ deleted: number }>("/master-data/right-of-way/reset", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function getSupervisorsByState(stateId: string) {
  return get<Array<{ id: string; firstName: string; lastName: string; username: string; stateId: string }>>(
    "/master-data/panchayat-pop/supervisors",
    {
      params: { stateId }
    }
  );
}

export async function getRowSupervisorsByState(stateId: string) {
  return get<Array<{ id: string; firstName: string; lastName: string; username: string; stateId: string }>>(
    "/master-data/right-of-way/supervisors",
    {
      params: { stateId }
    }
  );
}

export async function assignRightOfWayToSupervisor(masterId: string, supervisorId: string) {
  return patch<RightOfWayMasterRecord, { supervisorId: string }>(
    `/master-data/right-of-way/${masterId}/assign`,
    { supervisorId }
  );
}

export async function removeRightOfWaySupervisorAssignment(masterId: string, supervisorId: string) {
  return remove<RightOfWayMasterRecord>(
    `/master-data/right-of-way/${masterId}/assign/${supervisorId}`
  );
}

export async function assignPanchayatPopToSupervisor(masterId: string, supervisorId: string) {
  return patch<PanchayatPopMasterRecord, { supervisorId: string }>(
    `/master-data/panchayat-pop/${masterId}/assign`,
    { supervisorId }
  );
}

export async function removePanchayatPopSupervisorAssignment(masterId: string, supervisorId: string) {
  return remove<PanchayatPopMasterRecord>(
    `/master-data/panchayat-pop/${masterId}/assign/${supervisorId}`
  );
}

export async function getAssignedPanchayatPopRecords() {
  return get<PanchayatPopMasterRecord[]>("/master-data/panchayat-pop/assigned-to-me");
}

export async function getAssignedRightOfWayRecords() {
  return get<RightOfWayMasterRecord[]>("/master-data/right-of-way/assigned-to-me");
}

