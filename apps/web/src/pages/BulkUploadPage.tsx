import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { TextInput } from "@/components/ui/TextInput";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import {
  previewPanchayatPop,
  commitPanchayatPop,
  previewRightOfWay,
  commitRightOfWay,
  BulkUploadCommitResult
} from "@/api/bulkUpload";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { CreatePanchayatPopMasterDto, CreateRightOfWayMasterDto } from "@/types/masterData";

export default function BulkUploadPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [stateId, setStateId] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadType, setUploadType] = useState<"panchayat-pop" | "right-of-way">("panchayat-pop");
  const [previewRows, setPreviewRows] = useState<Array<CreatePanchayatPopMasterDto | CreateRightOfWayMasterDto>>([]);
  const [previewErrors, setPreviewErrors] = useState<Array<{ row: number; messages: string[] }>>([]);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);

  const isStateLocked = Boolean(user?.stateId) && user?.role !== RoleName.SuperUser;

  useEffect(() => {
    if (user?.stateId) {
      setStateId(user.stateId);
    }
  }, [user?.stateId]);

  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });

  const districtsQuery = useQuery({
    queryKey: ["districts", stateId ?? "none"],
    queryFn: () => listDistricts(stateId || undefined),
    enabled: Boolean(stateId)
  });

  const districtMap = useMemo(
    () => new Map(districtsQuery.data?.map((district) => [district.id, district.name])),
    [districtsQuery.data]
  );

  const previewMutation = useMutation({
    mutationFn: (payload: { file: File; stateId?: string }) =>
      uploadType === "panchayat-pop"
        ? previewPanchayatPop(payload.file, payload.stateId)
        : previewRightOfWay(payload.file, payload.stateId),
    onSuccess: (data) => {
      setPreviewRows(data.rows);
      setPreviewErrors(data.errors);
    }
  });

  const commitMutation = useMutation({
    mutationFn: (rows: Array<CreatePanchayatPopMasterDto | CreateRightOfWayMasterDto>) =>
      uploadType === "panchayat-pop"
        ? commitPanchayatPop(rows as CreatePanchayatPopMasterDto[])
        : commitRightOfWay(rows as CreateRightOfWayMasterDto[]),
    onSuccess: (data) => {
      const total = previewRows.length;
      const failed = Math.max(total - data.savedCount, 0);
      const message =
        failed > 0
          ? `Saved ${data.savedCount} rows. ${failed} rows failed.`
          : `Saved ${data.savedCount} rows successfully.`;
      setToast({
        message,
        tone: failed > 0 ? "info" : "success"
      });
      queryClient.invalidateQueries({ queryKey: ["master-data"] });
      queryClient.invalidateQueries({ queryKey: ["right-of-way-master"] });
      setPreviewRows([]);
      setPreviewErrors([]);
      setFile(null);
    },
    onError: () => {
      setToast({ message: "Failed to save rows. Please try again.", tone: "error" });
    }
  });


  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const normalizeLabel = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

  const previewHeaders = useMemo(() => {
    const headers = new Map<number, { key: string; label: string; normalized: string }>();
    previewRows.forEach((row) => {
      (row as CreatePanchayatPopMasterDto | CreateRightOfWayMasterDto).extras?.forEach((extra, extraIndex) => {
        const match = extra.key.match(/^__col_(\d+)__(.+)$/);
        const index = match ? Number(match[1]) : extraIndex + 1;
        if (!headers.has(index)) {
          const label = match ? match[2] : extra.key;
          const normalized = normalizeLabel(label);
          // Exclude Span_ID and Trunch-ID from preview for ROW (they're auto-generated)
          if (uploadType === "right-of-way" && (normalized === "spanid" || normalized === "trunchid" || normalized === "trenchid")) {
            return; // Skip these headers
          }
          headers.set(index, { key: extra.key, label, normalized });
        }
      });
    });
    return Array.from(headers.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, header]) => header);
  }, [previewRows, uploadType]);

  const rightOfWayFallbackHeaders = useMemo(
    () =>
      [
        // Span ID and Trunch ID are auto-generated, don't show in preview
        "From GP",
        "To GP",
        "Start Latitude",
        "Start Longitude",
        "End Latitude",
        "End Longitude"
      ].map((label) => ({
        key: label,
        label,
        normalized: normalizeLabel(label)
      })),
    [normalizeLabel]
  );

  const getPreviewExtraFromKeys = (row: CreatePanchayatPopMasterDto, keys: string[]) => {
    for (const key of keys) {
      const value = row.extras?.find((extra) => extra.key === key)?.value;
      if (value && value.trim().length > 0) {
        return value;
      }
    }
    return "NA";
  };

  const resolvePreviewValue = (
    row: CreatePanchayatPopMasterDto,
    header: { key: string; normalized: string }
  ) => {
    const extraValue = row.extras?.find((extra) => extra.key === header.key)?.value ?? "NA";
    if (extraValue !== "NA") {
      return extraValue;
    }
    switch (header.normalized) {
      case "districtname":
        return districtMap.get(row.districtId) ?? extraValue;
      case "blockname":
        return row.block || extraValue;
      case "panchayatname":
        return row.gramPanchayat || extraValue;
      case "oltlocation":
        return row.popName || extraValue;
      case "latitude":
        return row.latitude ? String(row.latitude) : "NA";
      case "longitude":
        return row.longitude ? String(row.longitude) : "NA";
      default:
        return extraValue;
    }
  };

  const resolveRowPreviewValue = (
    row: CreateRightOfWayMasterDto,
    header: { key: string; normalized: string }
  ) => {
    const extraValue = row.extras?.find((extra) => extra.key === header.key)?.value ?? "NA";
    if (extraValue !== "NA") {
      return extraValue;
    }
    switch (header.normalized) {
      case "spanid":
        // Span ID is auto-generated, don't show in preview
        return "";
      case "trunchid":
      case "trenchid":
        // Trunch ID is auto-generated, don't show in preview
        return "";
      case "fromgp":
      case "fromgpname":
        return row.fromGpName || "NA";
      case "togp":
      case "togpname":
        return row.toGpName || "NA";
      case "startlatitude":
        return row.startLatitude ? String(row.startLatitude) : "NA";
      case "startlongitude":
        return row.startLongitude ? String(row.startLongitude) : "NA";
      case "endlatitude":
        return row.endLatitude ? String(row.endLatitude) : "NA";
      case "endlongitude":
        return row.endLongitude ? String(row.endLongitude) : "NA";
      default:
        return extraValue;
    }
  };

  const handlePreview = async () => {
    if (!file) {
      return;
    }
    await previewMutation.mutateAsync({ file, stateId: stateId || user?.stateId });
  };

  const handleCommit = async () => {
    if (previewRows.length === 0) {
      return;
    }
    await commitMutation.mutateAsync(previewRows);
  };

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Bulk Uploads" description="Upload CSV/Excel files for master data." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bulk Upload</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Upload Panchayat POP data (master data up to latitude/longitude).
          </p>
        </div>
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">Upload type</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
              value={uploadType}
              onChange={(event) => {
                setUploadType(event.target.value as "panchayat-pop" | "right-of-way");
                setPreviewRows([]);
                setPreviewErrors([]);
              }}
            >
              <option value="panchayat-pop">Panchayat POP</option>
              <option value="right-of-way">Right of Way (ROW)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">State</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              value={stateId}
              onChange={(event) => setStateId(event.target.value)}
              disabled={isStateLocked}
            >
              <option value="">Select a state</option>
              {(isStateLocked
                ? statesQuery.data?.filter((state) => state.id === user?.stateId)
                : statesQuery.data
              )?.map((state) => (
                <option key={state.id} value={state.id}>
                  {state.name}
                </option>
              ))}
            </select>
          </div>
          <TextInput
            label="Upload file"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" onClick={handlePreview} disabled={!file || !stateId}>
            {previewMutation.isPending ? "Previewing..." : "Preview upload"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleCommit}
            disabled={previewRows.length === 0 || previewErrors.length > 0}
          >
            {commitMutation.isPending ? "Saving..." : "Commit valid rows"}
          </Button>
        </div>
      </div>

      {previewErrors.length > 0 ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
          <h2 className="text-lg font-semibold">Validation errors</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
            {previewErrors.map((error) => (
              <li key={`${error.row}-${error.messages.join("-")}`}>
                Row {error.row}: {error.messages.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {previewRows.length > 0 ? (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <h2 className="text-lg font-semibold">Preview rows</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-black/10 text-xs uppercase text-neutral-500 dark:border-white/10 dark:text-neutral-400">
                <tr>
                  {uploadType === "panchayat-pop"
                    ? previewHeaders.map((header) => (
                        <th key={header.key} className="px-3 py-2">
                          {header.label}
                        </th>
                      ))
                    : (previewHeaders.length > 0 ? previewHeaders : rightOfWayFallbackHeaders).map(
                        (header) => (
                          <th key={header.key} className="px-3 py-2">
                            {header.label}
                          </th>
                        )
                      )}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, index) =>
                  uploadType === "panchayat-pop" ? (
                    <tr key={`${(row as CreatePanchayatPopMasterDto).districtId}-${index}`} className="border-b border-black/5 dark:border-white/10">
                      {previewHeaders.map((header) => (
                        <td key={header.key} className="px-3 py-2">
                          {resolvePreviewValue(row as CreatePanchayatPopMasterDto, header)}
                        </td>
                      ))}
                    </tr>
                  ) : (
                    <tr key={`${(row as CreateRightOfWayMasterDto).fromGpName}-${(row as CreateRightOfWayMasterDto).toGpName}-${index}`} className="border-b border-black/5 dark:border-white/10">
                      {(previewHeaders.length > 0 ? previewHeaders : rightOfWayFallbackHeaders).map(
                        (header) => (
                          <td key={header.key} className="px-3 py-2">
                            {resolveRowPreviewValue(row as CreateRightOfWayMasterDto, header)}
                          </td>
                        )
                      )}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

    </div>
  );
}

