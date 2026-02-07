import { get } from "@/services/api";

export async function getBlocks(stateId?: string, districtId?: string) {
  return get<string[]>("/master-data/panchayat-pop/blocks", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function getOltLocations(stateId?: string, districtId?: string) {
  return get<string[]>("/master-data/panchayat-pop/olt-locations", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {})
    }
  });
}

export async function getPanchayatNames(stateId?: string, districtId?: string, block?: string) {
  return get<string[]>("/master-data/panchayat-pop/panchayat-names", {
    params: {
      ...(stateId ? { stateId } : {}),
      ...(districtId ? { districtId } : {}),
      ...(block ? { block } : {})
    }
  });
}

export async function getDistrictCode(stateId: string, districtId: string) {
  return get<{ districtCode: string | null }>("/master-data/panchayat-pop/district-code", {
    params: { stateId, districtId }
  });
}

export async function getBlockCode(stateId: string, districtId: string, block: string) {
  return get<{ blockCode: string | null }>("/master-data/panchayat-pop/block-code", {
    params: { stateId, districtId, block }
  });
}

export async function getLgdCode(stateId: string, districtId: string, block: string, panchayatName: string) {
  return get<{ lgdCode: string | null }>("/master-data/panchayat-pop/lgd-code", {
    params: { stateId, districtId, block, panchayatName }
  });
}

