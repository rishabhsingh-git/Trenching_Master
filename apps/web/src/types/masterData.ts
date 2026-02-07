export type CreatePanchayatPopMasterDto = {
  stateId: string;
  districtId: string;
  block: string;
  gramPanchayat: string;
  popName: string;
  latitude: number;
  longitude: number;
  endsAtLatitude?: number;
  extras?: Array<{ key: string; value: string }>;
};

export type CreateRightOfWayMasterDto = {
  stateId: string;
  districtId?: string | null;
  spanId?: string;
  trenchId?: string;
  fromGpName?: string;
  toGpName?: string;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  extras?: Array<{ key: string; value: string }>;
};

export type MasterDataExtra = {
  id?: string;
  key: string;
  value: string;
};

export type PanchayatPopMasterRecord = {
  id: string;
  stateId: string;
  districtId: string;
  block: string;
  gramPanchayat: string;
  popName: string;
  latitude?: number | null;
  longitude?: number | null;
  extras?: MasterDataExtra[];
};

export type RightOfWayMasterRecord = {
  id: string;
  stateId: string;
  districtId?: string | null;
  spanId?: string | null;
  trenchId?: string | null;
  fromGpName?: string | null;
  toGpName?: string | null;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  extras?: MasterDataExtra[];
};

