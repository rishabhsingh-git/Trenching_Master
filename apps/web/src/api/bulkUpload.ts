import { post } from "@/services/api";
import { CreatePanchayatPopMasterDto, CreateRightOfWayMasterDto } from "@/types/masterData";

export type BulkUploadError = {
  row: number;
  messages: string[];
};

export type BulkUploadPreview = {
  rows: CreatePanchayatPopMasterDto[];
  errors: BulkUploadError[];
};

export type BulkUploadCommitResult = {
  savedCount: number;
  errors?: BulkUploadError[];
};

export async function previewPanchayatPop(file: File, stateId?: string) {
  const formData = new FormData();
  formData.append("file", file);
  if (stateId) {
    formData.append("stateId", stateId);
  }
  return post<BulkUploadPreview, FormData>("/bulk-upload/panchayat-pop/preview", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  });
}

export async function commitPanchayatPop(rows: CreatePanchayatPopMasterDto[]) {
  return post<BulkUploadCommitResult, CreatePanchayatPopMasterDto[]>(
    "/bulk-upload/panchayat-pop/commit",
    rows
  );
}

export async function previewRightOfWay(file: File, stateId?: string) {
  const formData = new FormData();
  formData.append("file", file);
  if (stateId) {
    formData.append("stateId", stateId);
  }
  return post<BulkUploadPreview, FormData>("/bulk-upload/right-of-way/preview", formData, {
    headers: { "Content-Type": "multipart/form-data" }
  });
}

export async function commitRightOfWay(rows: CreateRightOfWayMasterDto[]) {
  return post<BulkUploadCommitResult, CreateRightOfWayMasterDto[]>(
    "/bulk-upload/right-of-way/commit",
    rows
  );
}

