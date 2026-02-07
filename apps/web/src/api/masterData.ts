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

