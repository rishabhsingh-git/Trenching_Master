import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ColumnDef,
  SortingState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable
} from "@tanstack/react-table";
import { Seo } from "@/components/seo/Seo";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import {
  deletePanchayatPopMaster,
  listPanchayatPopMaster,
  listRightOfWayMaster,
  resetPanchayatPopMaster,
  resetRightOfWayMaster,
  updatePanchayatPopMaster
} from "@/api/masterData";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { MasterDataExtra, PanchayatPopMasterRecord, RightOfWayMasterRecord } from "@/types/masterData";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { TextInput } from "@/components/ui/TextInput";

export default function MasterDataPage() {
  const rowSortableHeaders = useMemo(
    () => new Set(["spanid", "trenchid", "trunchid", "fromgp", "fromgpname", "togp", "togpname"]),
    []
  );
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"panchayat-pop" | "right-of-way">("panchayat-pop");
  const [stateId, setStateId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [popFilter, setPopFilter] = useState<string>("");
  const [editingRow, setEditingRow] = useState<PanchayatPopMasterRecord | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [resetTarget, setResetTarget] = useState<"panchayat-pop" | "right-of-way" | null>(null);
  const [panchayatPagination, setPanchayatPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [rowPagination, setRowPagination] = useState({ pageIndex: 0, pageSize: 10 });
  const [rowSorting, setRowSorting] = useState<SortingState>([]);
  const isStateLocked = Boolean(user?.stateId) && user?.role !== RoleName.SuperUser;
  const canResetAll =
    user?.role === RoleName.SuperUser ||
    user?.role === RoleName.ProjectHead ||
    user?.role === RoleName.ProjectManager;
  const effectiveStateId = isStateLocked ? user?.stateId ?? stateId : stateId;
  const resetScopeLabel = effectiveStateId ? "the selected filters" : "all states";

  const resetFilters = () => {
    setStateId(isStateLocked ? user?.stateId ?? "" : "");
    setDistrictId("");
    setPopFilter("");
  };

  useEffect(() => {
    if (user?.stateId) {
      setStateId(user.stateId);
    }
  }, [user?.stateId]);


  useEffect(() => {
    setDistrictId("");
    setPopFilter("");
  }, [stateId]);

  useEffect(() => {
    if (activeTab !== "panchayat-pop") {
      setEditingRow(null);
    }
  }, [activeTab]);

  useEffect(() => {
    setPanchayatPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [stateId, districtId, popFilter]);

  useEffect(() => {
    setRowPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [stateId, districtId]);

  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });

  useEffect(() => {
    if (isStateLocked || stateId || !statesQuery.data) {
      return;
    }
    const savedStateId = window.localStorage.getItem("masterDataStateId");
    if (!savedStateId) {
      return;
    }
    const exists = statesQuery.data.some((state) => state.id === savedStateId);
    if (exists) {
      setStateId(savedStateId);
    }
  }, [isStateLocked, stateId, statesQuery.data]);

  const stateMap = useMemo(
    () => new Map(statesQuery.data?.map((state) => [state.id, state.name])),
    [statesQuery.data]
  );

  const districtsQuery = useQuery({
    queryKey: ["districts", effectiveStateId ?? "none"],
    queryFn: () => listDistricts(effectiveStateId || undefined),
    enabled: Boolean(effectiveStateId)
  });

  const districtMap = useMemo(
    () => new Map(districtsQuery.data?.map((district) => [district.id, district.name])),
    [districtsQuery.data]
  );

  const masterQuery = useQuery({
    queryKey: ["master-data", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listPanchayatPopMaster(effectiveStateId, districtId || undefined),
    enabled: Boolean(effectiveStateId)
  });

  const rightOfWayQuery = useQuery({
    queryKey: ["right-of-way-master", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listRightOfWayMaster(effectiveStateId, districtId || undefined),
    enabled: Boolean(effectiveStateId)
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: string; data: Partial<PanchayatPopMasterRecord> }) =>
      updatePanchayatPopMaster(payload.id, payload.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["master-data"] });
      setEditingRow(null);
      setToast({ message: "Row updated successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to update row. Please try again.", tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePanchayatPopMaster(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["master-data"] });
      setToast({ message: "Row deleted successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to delete row. Please try again.", tone: "error" });
    }
  });

  const resetMutation = useMutation({
    mutationFn: (target: "panchayat-pop" | "right-of-way") => {
      // Right of Way requires state selection
      if (target === "right-of-way" && !effectiveStateId) {
        throw new Error("State selection is required for Right of Way reset");
      }
      return target === "panchayat-pop"
        ? resetPanchayatPopMaster(effectiveStateId || undefined, districtId || undefined)
        : resetRightOfWayMaster(effectiveStateId!, districtId || undefined);
    },
    onSuccess: (data, target) => {
      queryClient.invalidateQueries({ queryKey: ["master-data"] });
      queryClient.invalidateQueries({ queryKey: ["right-of-way-master"] });
      setToast({
        message: `Deleted ${data.deleted} rows from ${target === "panchayat-pop" ? "Panchayat POP" : "Right of Way"}.`,
        tone: "success"
      });
      setResetTarget(null);
    },
    onError: (error) => {
      setToast({
        message: error instanceof Error && error.message.includes("State selection")
          ? "Please select a state first."
          : "Failed to delete rows. Please try again.",
        tone: "error"
      });
    }
  });

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const popOptions = useMemo(() => {
    const names = new Set<string>();
    (masterQuery.data ?? []).forEach((row) => {
      if (row.popName) {
        names.add(row.popName);
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [masterQuery.data]);

  const filteredRows = useMemo(() => {
    const rows = masterQuery.data ?? [];
    if (!popFilter) {
      return rows;
    }
    return rows.filter((row) => row.popName === popFilter);
  }, [masterQuery.data, popFilter]);

  const formatValue = (value: unknown) => {
    if (value == null) {
      return "NA";
    }
    if (typeof value === "string" && value.trim().length === 0) {
      return "NA";
    }
    return String(value);
  };

  const getExtra = (row: PanchayatPopMasterRecord, key: string) =>
    row.extras?.find((item) => item.key === key)?.value ?? "";

  const normalizeLabel = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

  // Predefined column order (excluding SL NO which is always first)
  const panchayatPopColumnOrder = useMemo(() => {
    const order = [
      "STATE",
      "STATE CODE",
      "BA",
      "OA",
      "District Name",
      "District Code",
      "Block Name",
      "Block Code",
      "OLT LOCATION",
      "LGD_Code",
      "POP Status",
      "Panchayat Name",
      "Gram Panchayat ID (as per nomenclature)",
      "Site Address",
      "Ring Name",
      "Latitude of the Panchayat POP",
      "Longitude of the Panchayat POP",
      "Site Contact Person Name",
      "Site Contact Person Number",
      "Pucca Bhawan Availability",
      "Security",
      "Electricity",
      "Electricity / EB availability",
      "Switch board type",
      "Power sockets",
      "Power interruption frequency in a month",
      "Phase (Single or Three phase)",
      "Earthing Available (Yes/No)",
      "If Earthing point No, Requirement of Earthing accessories",
      "Rack Space Available (Yes/No)",
      "Rack Space Details",
      "Diesel Generator Available (Yes/No)",
      "DG Name and Model",
      "DG Capacity in KVA",
      "DG runtime (In Hours)",
      "DG consumption / hour",
      "DG automatic start or manual start",
      "SMPS Available (Yes/No)",
      "SMPS Name and Model",
      "SMPS Power capacity in Watts",
      "Total no. of rectifiers",
      "Low Voltage Directive available (Yes/No)",
      "Battery Bank Available (Yes/No)",
      "Battery Name and Model",
      "Battery Capacity in AH",
      "No. of Batteries",
      "Dimension of battery",
      "UPS Available (Yes/No)",
      "UPS Name and Model",
      "UPS Capacity in AH",
      "Backup in hours",
      "Site photographs attached (Yes/No)",
      "Survey Engineer Name",
      "Signature",
      "Survey Date",
      "Survey Forward Date for TPA and SIA assessment",
      "Remarks (If Any)",
      "SIA Name",
      "SIA Signature",
      "SIA Date",
      "SIA Remarks (If any)",
      "TPA Name",
      "TPA Signature",
      "TPA Date",
      "TPA Remarks (If any)"
    ];
    // Create a map for quick lookup: normalized label -> order index
    const orderMap = new Map<string, number>();
    order.forEach((label, index) => {
      const normalized = normalizeLabel(label);
      orderMap.set(normalized, index);
      // Add aliases for common variations
      if (normalized === "state") {
        orderMap.set("statename", index);
        orderMap.set("staten", index);
      }
      if (normalized === "statecode") {
        orderMap.set("statecod", index);
      }
      if (normalized === "districtname") {
        orderMap.set("districtnam", index);
      }
      if (normalized === "districtcode") {
        orderMap.set("districtcod", index);
      }
      if (normalized === "blockname") {
        orderMap.set("blocknam", index);
      }
      if (normalized === "blockcode") {
        orderMap.set("blockcod", index);
      }
      if (normalized === "oltlocation") {
        orderMap.set("oltlocatio", index);
        orderMap.set("popname", index);
      }
      if (normalized === "panchayatname") {
        orderMap.set("panchayatnam", index);
        orderMap.set("grampanchayat", index);
      }
      if (normalized === "latitudeofthepanchayatpop") {
        orderMap.set("latitude", index);
        orderMap.set("latitud", index);
      }
      if (normalized === "longitudeofthepanchayatpop") {
        orderMap.set("longitude", index);
        orderMap.set("longitud", index);
      }
    });
    return orderMap;
  }, []);

  const orderedHeaders = useMemo(() => {
    const headers = new Map<string, { key: string; label: string; normalized: string }>();
    
    // First, collect all headers from extras
    (masterQuery.data ?? []).forEach((row) => {
      row.extras?.forEach((extra) => {
        const match = extra.key.match(/^__col_(\d+)__(.+)$/);
        const label = match ? match[2] : extra.key;
        const normalized = normalizeLabel(label);
        if (!headers.has(normalized)) {
          headers.set(normalized, { key: extra.key, label, normalized });
        }
      });
    });
    
    // Add standard columns that might not be in extras but should be displayed
    const standardColumns = [
      { key: "__state__", label: "STATE", normalized: normalizeLabel("STATE") },
      { key: "__statecode__", label: "STATE CODE", normalized: normalizeLabel("STATE CODE") },
      { key: "__districtname__", label: "District Name", normalized: normalizeLabel("District Name") },
      { key: "__blockname__", label: "Block Name", normalized: normalizeLabel("Block Name") },
      { key: "__panchayatname__", label: "Panchayat Name", normalized: normalizeLabel("Panchayat Name") },
      { key: "__oltlocation__", label: "OLT LOCATION", normalized: normalizeLabel("OLT LOCATION") },
      { key: "__latitude__", label: "Latitude of the Panchayat POP", normalized: normalizeLabel("Latitude of the Panchayat POP") },
      { key: "__longitude__", label: "Longitude of the Panchayat POP", normalized: normalizeLabel("Longitude of the Panchayat POP") }
    ];
    
    standardColumns.forEach(col => {
      if (!headers.has(col.normalized)) {
        headers.set(col.normalized, col);
      }
    });
    
    // Sort headers by predefined order
    const headerArray = Array.from(headers.values());
    return headerArray.sort((a, b) => {
      const orderA = panchayatPopColumnOrder.get(a.normalized);
      const orderB = panchayatPopColumnOrder.get(b.normalized);
      
      // If both are in the order list, sort by their order
      if (orderA !== undefined && orderB !== undefined) {
        return orderA - orderB;
      }
      // If only A is in the order list, A comes first
      if (orderA !== undefined) {
        return -1;
      }
      // If only B is in the order list, B comes first
      if (orderB !== undefined) {
        return 1;
      }
      // If neither is in the order list, maintain original order (by label)
      return a.label.localeCompare(b.label);
    });
  }, [masterQuery.data, panchayatPopColumnOrder]);

  // Predefined column order for Right of Way (excluding Sr.No which is always first)
  const rightOfWayColumnOrder = useMemo(() => {
    const order = [
      "STATE NAME",
      "Span_ID",
      "Trunch-ID",
      "From GP Name",
      "To GP Name",
      "ROW Chainage A Start Latitude",
      "ROW Chainage A Start Longitude",
      "ROW Chainage B End Latitude",
      "ROW Chainage B End Longitude",
      "Hilly Area (Metre)",
      "Ghat Area (Metre)",
      "Forest Area (Metre)",
      "Plain Area (Metre)",
      "River Crossing (Metre)",
      "Culvert (Metre)",
      "Level Crossing (Metre)",
      "Road Cross (Metre)",
      "Built up Area (Metre)",
      "Service Provider Cable",
      "Sewage",
      "Road Expansion",
      "Water Pipe Laying",
      "Drainage",
      "Other",
      "PIA Sign Off",
      "SIA Sign off",
      "TPA Sign off"
    ];
    // Create a map for quick lookup: normalized label -> order index
    const orderMap = new Map<string, number>();
    order.forEach((label, index) => {
      const normalized = normalizeLabel(label);
      orderMap.set(normalized, index);
      // Add aliases for common variations
      if (normalized === "statename") {
        orderMap.set("state", index);
        orderMap.set("staten", index);
      }
      if (normalized === "spanid") {
        orderMap.set("spanid", index);
        orderMap.set("span_id", index);
      }
      if (normalized === "trunchid") {
        orderMap.set("trenchid", index);
        orderMap.set("trench_id", index);
        orderMap.set("trunchid", index);
      }
      if (normalized === "fromgpname") {
        orderMap.set("fromgp", index);
        orderMap.set("fromgpname", index);
      }
      if (normalized === "togpname") {
        orderMap.set("togp", index);
        orderMap.set("togpname", index);
      }
      if (normalized === "rowchainageastartlatitude") {
        orderMap.set("startlatitude", index);
        orderMap.set("startlat", index);
      }
      if (normalized === "rowchainageastartlongitude") {
        orderMap.set("startlongitude", index);
        orderMap.set("startlng", index);
      }
      if (normalized === "rowchainagebendlatitude") {
        orderMap.set("endlatitude", index);
        orderMap.set("endlat", index);
      }
      if (normalized === "rowchainagebendlongitude") {
        orderMap.set("endlongitude", index);
        orderMap.set("endlng", index);
      }
    });
    return orderMap;
  }, []);

  const orderedRowHeaders = useMemo(() => {
    const headers = new Map<string, { key: string; label: string; normalized: string }>();
    
    // First, collect all headers from extras
    (rightOfWayQuery.data ?? []).forEach((row) => {
      row.extras?.forEach((extra) => {
        const match = extra.key.match(/^__col_(\d+)__(.+)$/);
        const label = match ? match[2] : extra.key;
        const normalized = normalizeLabel(label);
        if (!headers.has(normalized)) {
          headers.set(normalized, { key: extra.key, label, normalized });
        }
      });
    });
    
    // Add standard columns that might not be in extras but should be displayed
    const standardColumns = [
      { key: "__statename__", label: "STATE NAME", normalized: normalizeLabel("STATE NAME") },
      { key: "__spanid__", label: "Span_ID", normalized: normalizeLabel("Span_ID") },
      { key: "__trenchid__", label: "Trunch-ID", normalized: normalizeLabel("Trunch-ID") },
      { key: "__fromgpname__", label: "From GP Name", normalized: normalizeLabel("From GP Name") },
      { key: "__togpname__", label: "To GP Name", normalized: normalizeLabel("To GP Name") },
      { key: "__startlatitude__", label: "ROW Chainage A Start Latitude", normalized: normalizeLabel("ROW Chainage A Start Latitude") },
      { key: "__startlongitude__", label: "ROW Chainage A Start Longitude", normalized: normalizeLabel("ROW Chainage A Start Longitude") },
      { key: "__endlatitude__", label: "ROW Chainage B End Latitude", normalized: normalizeLabel("ROW Chainage B End Latitude") },
      { key: "__endlongitude__", label: "ROW Chainage B End Longitude", normalized: normalizeLabel("ROW Chainage B End Longitude") }
    ];
    
    standardColumns.forEach(col => {
      if (!headers.has(col.normalized)) {
        headers.set(col.normalized, col);
      }
    });
    
    // Sort headers by predefined order
    const headerArray = Array.from(headers.values());
    return headerArray.sort((a, b) => {
      const orderA = rightOfWayColumnOrder.get(a.normalized);
      const orderB = rightOfWayColumnOrder.get(b.normalized);
      
      // If both are in the order list, sort by their order
      if (orderA !== undefined && orderB !== undefined) {
        return orderA - orderB;
      }
      // If only A is in the order list, A comes first
      if (orderA !== undefined) {
        return -1;
      }
      // If only B is in the order list, B comes first
      if (orderB !== undefined) {
        return 1;
      }
      // If neither is in the order list, maintain original order (by label)
      return a.label.localeCompare(b.label);
    });
  }, [rightOfWayQuery.data, rightOfWayColumnOrder]);

  const canEdit = user?.role === RoleName.ProjectHead || user?.role === RoleName.ProjectManager || user?.role === RoleName.SuperUser;

  const startEdit = (row: PanchayatPopMasterRecord) => {
    setEditingRow(row);
    setEditForm({
      districtId: row.districtId ?? "",
      block: row.block ?? "",
      gramPanchayat: row.gramPanchayat ?? "",
      popName: row.popName ?? "",
      latitude: row.latitude?.toString() ?? "",
      longitude: row.longitude?.toString() ?? "",
      stateCode: getExtra(row, "stateCode"),
      ba: getExtra(row, "ba"),
      oa: getExtra(row, "oa"),
      districtCode: getExtra(row, "districtCode"),
      blockCode: getExtra(row, "blockCode"),
      lgdCode: getExtra(row, "lgdCode"),
      popStatus: getExtra(row, "popStatus"),
      gramPanchayatId: getExtra(row, "gramPanchayatId"),
      siteAddress: getExtra(row, "siteAddress"),
      ringName: getExtra(row, "ringName")
    });
  };

  const buildExtras = (form: Record<string, string>): MasterDataExtra[] => [
    { key: "stateCode", value: form.stateCode ?? "" },
    { key: "ba", value: form.ba ?? "" },
    { key: "oa", value: form.oa ?? "" },
    { key: "districtCode", value: form.districtCode ?? "" },
    { key: "blockCode", value: form.blockCode ?? "" },
    { key: "lgdCode", value: form.lgdCode ?? "" },
    { key: "popStatus", value: form.popStatus ?? "" },
    { key: "gramPanchayatId", value: form.gramPanchayatId ?? "" },
    { key: "siteAddress", value: form.siteAddress ?? "" },
    { key: "ringName", value: form.ringName ?? "" }
  ].filter((item) => item.value.trim().length > 0);

  const resolveMasterValue = (
    row: PanchayatPopMasterRecord,
    header: { key: string; normalized: string }
  ) => {
    const extraValue = getExtra(row, header.key);
    if (extraValue && extraValue !== "NA") {
      return extraValue;
    }
    switch (header.normalized) {
      case "state":
      case "statename":
      case "staten":
        return row.stateId ? stateMap.get(row.stateId) ?? extraValue ?? "NA" : extraValue ?? "NA";
      case "districtname":
      case "districtnam":
        return districtMap.get(row.districtId) ?? extraValue ?? "NA";
      case "blockname":
      case "blocknam":
        return row.block || extraValue || "NA";
      case "panchayatname":
      case "panchayatnam":
      case "grampanchayat":
        return row.gramPanchayat || extraValue || "NA";
      case "oltlocation":
      case "oltlocatio":
      case "popname":
        return row.popName || extraValue || "NA";
      case "latitude":
      case "latitud":
      case "latitudeofthepanchayatpop":
        return row.latitude && row.latitude !== 0 ? String(row.latitude) : "NA";
      case "longitude":
      case "longitud":
      case "longitudeofthepanchayatpop":
        return row.longitude && row.longitude !== 0 ? String(row.longitude) : "NA";
      default:
        return extraValue || "NA";
    }
  };

  const columns = useMemo<ColumnDef<PanchayatPopMasterRecord>[]>(
    () => {
      if (orderedHeaders.length > 0) {
        return orderedHeaders.map((header) => ({
          header: header.label,
          accessorFn: (row) => formatValue(resolveMasterValue(row, header))
        }));
      }
      
      return [
        { header: "STATE CODE", accessorFn: (row) => formatValue(getExtra(row, "stateCode")) },
        { header: "BA", accessorFn: (row) => formatValue(getExtra(row, "ba")) },
        { header: "OA", accessorFn: (row) => formatValue(getExtra(row, "oa")) },
        {
          header: "District Name",
          accessorFn: (row) =>
            formatValue(districtMap.get(row.districtId) || getExtra(row, "districtname"))
        },
        { header: "District Code", accessorFn: (row) => formatValue(getExtra(row, "districtCode")) },
        { header: "Block Name", accessorFn: (row) => formatValue(row.block) },
        { header: "Block Code", accessorFn: (row) => formatValue(getExtra(row, "blockCode")) },
        { header: "OLT LOCATION", accessorFn: (row) => formatValue(row.popName) },
        { header: "LGD_Code", accessorFn: (row) => formatValue(getExtra(row, "lgdCode")) },
        { header: "POP Status", accessorFn: (row) => formatValue(getExtra(row, "popStatus")) },
        { header: "Panchayat Name", accessorFn: (row) => formatValue(row.gramPanchayat) },
        { header: "Gram Panchayat ID", accessorFn: (row) => formatValue(getExtra(row, "gramPanchayatId")) },
        { header: "Site Address", accessorFn: (row) => formatValue(getExtra(row, "siteAddress")) },
        { header: "Ring Name", accessorFn: (row) => formatValue(getExtra(row, "ringName")) },
        {
          header: "Latitude",
          accessorFn: (row) => (row.latitude && row.latitude !== 0 ? String(row.latitude) : "NA")
        },
        {
          header: "Longitude",
          accessorFn: (row) => (row.longitude && row.longitude !== 0 ? String(row.longitude) : "NA")
        }
      ];
    },
    [districtMap, orderedHeaders, stateMap]
  );

  const resolveRowExtra = (row: RightOfWayMasterRecord, key: string) =>
    row.extras?.find((item) => item.key === key)?.value ?? "";

  const resolveRowValue = (
    row: RightOfWayMasterRecord,
    header: { key: string; normalized: string }
  ) => {
    const extraValue = resolveRowExtra(row, header.key);
    if (extraValue && extraValue !== "NA") {
      return extraValue;
    }
    switch (header.normalized) {
      case "statename":
      case "state":
      case "staten":
        return row.stateId ? stateMap.get(row.stateId) ?? extraValue ?? "NA" : extraValue ?? "NA";
      case "spanid":
      case "span_id":
        return row.spanId ?? extraValue ?? "NA";
      case "trenchid":
      case "trench_id":
      case "trunchid":
        return row.trenchId ?? extraValue ?? "NA";
      case "fromgp":
      case "fromgpname":
        return row.fromGpName ?? extraValue ?? "NA";
      case "togp":
      case "togpname":
        return row.toGpName ?? extraValue ?? "NA";
      case "startlatitude":
      case "startlat":
      case "rowchainageastartlatitude":
        return row.startLatitude ? String(row.startLatitude) : extraValue ?? "NA";
      case "startlongitude":
      case "startlng":
      case "rowchainageastartlongitude":
        return row.startLongitude ? String(row.startLongitude) : extraValue ?? "NA";
      case "endlatitude":
      case "endlat":
      case "rowchainagebendlatitude":
        return row.endLatitude ? String(row.endLatitude) : extraValue ?? "NA";
      case "endlongitude":
      case "endlng":
      case "rowchainagebendlongitude":
        return row.endLongitude ? String(row.endLongitude) : extraValue ?? "NA";
      default:
        return extraValue || "NA";
    }
  };

  const rightOfWayColumns = useMemo<ColumnDef<RightOfWayMasterRecord>[]>(
    () => {
      if (orderedRowHeaders.length > 0) {
        return orderedRowHeaders.map((header) => {
          const canSort = rowSortableHeaders.has(header.normalized);
          return {
            header: header.label,
            accessorFn: (row) => formatValue(resolveRowValue(row, header)),
            enableSorting: canSort,
            sortingFn: canSort ? "alphanumeric" : undefined
          };
        });
      }
      
      return [
        {
          header: "STATE NAME",
          accessorFn: (row) => formatValue(row.stateId ? stateMap.get(row.stateId) : undefined)
        },
        {
          header: "Span_ID",
          accessorFn: (row) => formatValue(row.spanId),
          enableSorting: true,
          sortingFn: "alphanumeric"
        },
        {
          header: "Trunch-ID",
          accessorFn: (row) => formatValue(row.trenchId),
          enableSorting: true,
          sortingFn: "alphanumeric"
        },
        {
          header: "From GP Name",
          accessorFn: (row) => formatValue(row.fromGpName),
          enableSorting: true,
          sortingFn: "alphanumeric"
        },
        {
          header: "To GP Name",
          accessorFn: (row) => formatValue(row.toGpName),
          enableSorting: true,
          sortingFn: "alphanumeric"
        },
        { header: "ROW Chainage A Start Latitude", accessorFn: (row) => formatValue(row.startLatitude) },
        { header: "ROW Chainage A Start Longitude", accessorFn: (row) => formatValue(row.startLongitude) },
        { header: "ROW Chainage B End Latitude", accessorFn: (row) => formatValue(row.endLatitude) },
        { header: "ROW Chainage B End Longitude", accessorFn: (row) => formatValue(row.endLongitude) }
      ];
    },
    [districtMap, orderedRowHeaders, rowSortableHeaders, stateMap]
  );

  const actionColumn: ColumnDef<PanchayatPopMasterRecord> | null = canEdit
    ? {
        header: "Actions",
        cell: (info) => (
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => startEdit(info.row.original)}>
              Edit
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (window.confirm("Delete this row?")) {
                  deleteMutation.mutate(info.row.original.id);
                }
                
              }}
            >
              Delete
            </Button>
          </div>
        )
      }
    : null;

  const panchayatTable = useReactTable({
    data: filteredRows,
    columns: actionColumn ? [...columns, actionColumn] : columns,
    state: { pagination: panchayatPagination },
    onPaginationChange: setPanchayatPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  });

  const rightOfWayTable = useReactTable({
    data: rightOfWayQuery.data ?? [],
    columns: rightOfWayColumns,
    state: { pagination: rowPagination, sorting: rowSorting },
    onPaginationChange: setRowPagination,
    onSortingChange: setRowSorting,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  const columnsCount = actionColumn ? columns.length + 1 : columns.length;
  const rowColumnsCount = rightOfWayColumns.length;

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Master Data" description="Manage Panchayat POP and Right of Way master data." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 rounded-full bg-neutral-100 p-1 shadow-sm dark:bg-neutral-900">
            <Button
              type="button"
              variant={activeTab === "panchayat-pop" ? "primary" : "secondary"}
              className={`min-w-[190px] px-6 py-3 text-base ${
                activeTab === "panchayat-pop" ? "shadow-sm" : "opacity-70"
              }`}
              onClick={() => setActiveTab("panchayat-pop")}
              aria-pressed={activeTab === "panchayat-pop"}
            >
              Panchayat POP
            </Button>
            <Button
              type="button"
              variant={activeTab === "right-of-way" ? "primary" : "secondary"}
              className={`min-w-[190px] px-6 py-3 text-base ${
                activeTab === "right-of-way" ? "shadow-sm" : "opacity-70"
              }`}
              onClick={() => setActiveTab("right-of-way")}
              aria-pressed={activeTab === "right-of-way"}
            >
              Right of Way (ROW)
            </Button>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setResetTarget(activeTab)}
            disabled={
              activeTab === "right-of-way"
                ? !effectiveStateId // Right of Way requires state selection
                : !effectiveStateId && !canResetAll // Panchayat POP can reset all if user has permission
            }
            className="px-6 py-3 text-base"
          >
            Reset {activeTab === "panchayat-pop" ? "Panchayat POP" : "Right of Way"}
          </Button>
        </div>
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <div className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">State</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              value={stateId}
              onChange={(event) => {
                const nextStateId = event.target.value;
                setStateId(nextStateId);
                if (nextStateId) {
                  window.localStorage.setItem("masterDataStateId", nextStateId);
                } else {
                  window.localStorage.removeItem("masterDataStateId");
                }
              }}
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
          <div className="space-y-1">
            <label className="text-sm font-medium text-black dark:text-white">District</label>
            <select
              className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              value={districtId}
              onChange={(event) => setDistrictId(event.target.value)}
              disabled={!stateId}
            >
              <option value="">All districts</option>
              {districtsQuery.data?.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.name}
                </option>
              ))}
            </select>
          </div>
          {activeTab === "panchayat-pop" ? (
            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">OLT Location</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                value={popFilter}
                onChange={(event) => setPopFilter(event.target.value)}
                disabled={!stateId}
              >
                <option value="">All OLT locations</option>
                {popOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="hidden md:block" />
          )}
          <div className="flex items-end">
            <Button type="button" variant="secondary" onClick={resetFilters}>
              Reset filters
            </Button>
          </div>
        </div>
      </div>

      {resetTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-sm shadow-xl dark:bg-black">
            <h3 className="text-lg font-semibold">Confirm reset</h3>
            <p className="mt-2 text-neutral-600 dark:text-neutral-300">
              Are you sure you want to delete all{" "}
              {resetTarget === "panchayat-pop" ? "Panchayat POP" : "Right of Way"} rows
              {effectiveStateId
                ? ` for ${stateMap.get(effectiveStateId) || "the selected state"}${districtId ? ` - ${districtMap.get(districtId) || "selected district"}` : ""}?`
                : resetTarget === "right-of-way"
                ? "? Please select a state first."
                : ` for ${resetScopeLabel}?`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (resetTarget === "right-of-way" && !effectiveStateId) {
                    setToast({ message: "Please select a state first.", tone: "error" });
                    setResetTarget(null);
                    return;
                  }
                  resetMutation.mutate(resetTarget);
                }}
                disabled={resetTarget === "right-of-way" && !effectiveStateId}
              >
                Yes, delete
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === "panchayat-pop" && editingRow ? (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Edit row</h2>
            <Button type="button" variant="ghost" onClick={() => setEditingRow(null)}>
              Close
            </Button>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">District</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                value={editForm.districtId ?? ""}
                onChange={(event) => setEditForm((prev) => ({ ...prev, districtId: event.target.value }))}
              >
                <option value="">Select district</option>
                {districtsQuery.data?.map((district) => (
                  <option key={district.id} value={district.id}>
                    {district.name}
                  </option>
                ))}
              </select>
            </div>
            <TextInput
              label="Block Name"
              value={editForm.block ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, block: event.target.value }))}
            />
            <TextInput
              label="Panchayat Name"
              value={editForm.gramPanchayat ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, gramPanchayat: event.target.value }))}
            />
            <TextInput
              label="OLT Location"
              value={editForm.popName ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, popName: event.target.value }))}
            />
            <TextInput
              label="Latitude"
              value={editForm.latitude ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, latitude: event.target.value }))}
            />
            <TextInput
              label="Longitude"
              value={editForm.longitude ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, longitude: event.target.value }))}
            />
            <TextInput
              label="State Code"
              value={editForm.stateCode ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, stateCode: event.target.value }))}
            />
            <TextInput
              label="BA"
              value={editForm.ba ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, ba: event.target.value }))}
            />
            <TextInput
              label="OA"
              value={editForm.oa ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, oa: event.target.value }))}
            />
            <TextInput
              label="District Code"
              value={editForm.districtCode ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, districtCode: event.target.value }))}
            />
            <TextInput
              label="Block Code"
              value={editForm.blockCode ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, blockCode: event.target.value }))}
            />
            <TextInput
              label="LGD Code"
              value={editForm.lgdCode ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, lgdCode: event.target.value }))}
            />
            <TextInput
              label="POP Status"
              value={editForm.popStatus ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, popStatus: event.target.value }))}
            />
            <TextInput
              label="Gram Panchayat ID"
              value={editForm.gramPanchayatId ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, gramPanchayatId: event.target.value }))}
            />
            <TextInput
              label="Site Address"
              value={editForm.siteAddress ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, siteAddress: event.target.value }))}
            />
            <TextInput
              label="Ring Name"
              value={editForm.ringName ?? ""}
              onChange={(event) => setEditForm((prev) => ({ ...prev, ringName: event.target.value }))}
            />
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEditingRow(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!editingRow) {
                  return;
                }
                updateMutation.mutate({
                  id: editingRow.id,
                  data: {
                    districtId: editForm.districtId || editingRow.districtId,
                    block: editForm.block,
                    gramPanchayat: editForm.gramPanchayat,
                    popName: editForm.popName,
                    latitude: editForm.latitude ? Number(editForm.latitude) : undefined,
                    longitude: editForm.longitude ? Number(editForm.longitude) : undefined,
                    extras: buildExtras(editForm)
                  }
                });
              }}
            >
              Save changes
            </Button>
          </div>
        </div>
      ) : null}

      {activeTab === "panchayat-pop" ? (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Panchayat POP rows</h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                {masterQuery.isLoading ? "Loading rows..." : `${filteredRows.length} rows`}
              </p>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-black/10 text-xs uppercase text-neutral-500 dark:border-white/10 dark:text-neutral-400">
                {panchayatTable.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id} className="px-3 py-2">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {panchayatTable.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={columnsCount} className="px-3 py-4 text-sm text-neutral-500">
                      No rows found.
                    </td>
                  </tr>
                ) : (
                  panchayatTable.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="border-b border-black/5 dark:border-white/10">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2">
                          {cell.column.columnDef.cell
                            ? flexRender(cell.column.columnDef.cell, cell.getContext())
                            : String(cell.getValue() ?? "NA")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-600 dark:text-neutral-300">
            <div>
              Page {panchayatTable.getState().pagination.pageIndex + 1} of{" "}
              {Math.max(panchayatTable.getPageCount(), 1)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm">Rows per page</label>
              <select
                className="rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                value={panchayatTable.getState().pagination.pageSize}
                onChange={(event) => panchayatTable.setPageSize(Number(event.target.value))}
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="secondary"
                onClick={() => panchayatTable.previousPage()}
                disabled={!panchayatTable.getCanPreviousPage()}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => panchayatTable.nextPage()}
                disabled={!panchayatTable.getCanNextPage()}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Right of Way rows</h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                {rightOfWayQuery.isLoading ? "Loading rows..." : `${rightOfWayQuery.data?.length ?? 0} rows`}
              </p>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-black/10 text-xs uppercase text-neutral-500 dark:border-white/10 dark:text-neutral-400">
                {rightOfWayTable.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id} className="px-3 py-2">
                        {header.isPlaceholder ? null : (() => {
                          const headerContent = flexRender(header.column.columnDef.header, header.getContext());
                          if (!header.column.getCanSort()) {
                            return headerContent;
                          }
                          const sortState = header.column.getIsSorted();
                          const indicator = sortState === "asc" ? "^" : sortState === "desc" ? "v" : "";
                          return (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-2 text-left"
                            >
                              <span>{headerContent}</span>
                              <span className="text-xs text-neutral-500 dark:text-neutral-400">{indicator}</span>
                            </button>
                          );
                        })()}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {rightOfWayTable.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={rowColumnsCount} className="px-3 py-4 text-sm text-neutral-500">
                      No rows found.
                    </td>
                  </tr>
                ) : (
                  rightOfWayTable.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="border-b border-black/5 dark:border-white/10">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2">
                          {cell.column.columnDef.cell
                            ? flexRender(cell.column.columnDef.cell, cell.getContext())
                            : String(cell.getValue() ?? "NA")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-600 dark:text-neutral-300">
            <div>
              Page {rightOfWayTable.getState().pagination.pageIndex + 1} of{" "}
              {Math.max(rightOfWayTable.getPageCount(), 1)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm">Rows per page</label>
              <select
                className="rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                value={rightOfWayTable.getState().pagination.pageSize}
                onChange={(event) => rightOfWayTable.setPageSize(Number(event.target.value))}
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="secondary"
                onClick={() => rightOfWayTable.previousPage()}
                disabled={!rightOfWayTable.getCanPreviousPage()}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => rightOfWayTable.nextPage()}
                disabled={!rightOfWayTable.getCanNextPage()}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

