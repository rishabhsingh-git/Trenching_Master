import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toggle } from "@/components/ui/Toggle";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import { listPanchayatPopMaster } from "@/api/masterData";
import {
  getBlocks,
  getOltLocations,
  getPanchayatNames,
  getDistrictCode,
  getBlockCode,
  getLgdCode
} from "@/api/masterDataDropdowns";
import {
  listPanchayatPopSurveys,
  createPanchayatPopSurvey,
  updatePanchayatPopSurvey,
  deletePanchayatPopSurvey,
  verifyPanchayatPopSurvey,
  rejectPanchayatPopSurvey,
  type PanchayatPopSurvey,
  type CreatePanchayatPopSurveyDto,
  type UpdatePanchayatPopSurveyDto
} from "@/api/surveys";

export default function PanchayatPopPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editingSurvey, setEditingSurvey] = useState<PanchayatPopSurvey | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [stateId, setStateId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [blockName, setBlockName] = useState<string>("");
  const [oltLocation, setOltLocation] = useState<string>("");
  const [panchayatName, setPanchayatName] = useState<string>("");
  
  // Auto-populated fields
  const [districtCode, setDistrictCode] = useState<string>("");
  const [blockCode, setBlockCode] = useState<string>("");
  const [lgdCode, setLgdCode] = useState<string>("");

  // Form data
  const [formData, setFormData] = useState<Partial<CreatePanchayatPopSurveyDto>>({
    contactName: "",
    contactPhone: "",
    remarks: "",
    surveyData: {}
  });

  const isStateLocked = Boolean(user?.stateId) && user?.role !== RoleName.SuperUser;
  const effectiveStateId = isStateLocked ? user?.stateId ?? stateId : stateId;
  const canEdit = user?.role === RoleName.ProjectHead || user?.role === RoleName.ProjectManager || user?.role === RoleName.SuperUser;
  const canDelete = user?.role === RoleName.ProjectHead || user?.role === RoleName.ProjectManager || user?.role === RoleName.SuperUser;
  const canVerify = user?.role === RoleName.DistrictManager || user?.role === RoleName.ProjectManager || user?.role === RoleName.ProjectHead;

  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates,
    retry: 1,
    onError: (error) => {
      console.error("Error loading states:", error);
    }
  });

  const districtsQuery = useQuery({
    queryKey: ["districts", effectiveStateId ?? "none"],
    queryFn: () => listDistricts(effectiveStateId || undefined),
    enabled: Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("Error loading districts:", error);
    }
  });

  const blocksQuery = useQuery({
    queryKey: ["blocks", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => getBlocks(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId && districtId)
  });

  const oltLocationsQuery = useQuery({
    queryKey: ["olt-locations", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => getOltLocations(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId && districtId)
  });

  const panchayatNamesQuery = useQuery({
    queryKey: ["panchayat-names", effectiveStateId ?? "none", districtId ?? "all", blockName ?? "all"],
    queryFn: () => getPanchayatNames(effectiveStateId || undefined, districtId || undefined, blockName || undefined),
    enabled: Boolean(effectiveStateId && districtId && blockName)
  });

  // Auto-populate district code
  useEffect(() => {
    if (effectiveStateId && districtId) {
      getDistrictCode(effectiveStateId, districtId).then((result) => {
        setDistrictCode(result.districtCode || "");
      });
    } else {
      setDistrictCode("");
    }
  }, [effectiveStateId, districtId]);

  // Auto-populate block code
  useEffect(() => {
    if (effectiveStateId && districtId && blockName) {
      getBlockCode(effectiveStateId, districtId, blockName).then((result) => {
        setBlockCode(result.blockCode || "");
      });
    } else {
      setBlockCode("");
    }
  }, [effectiveStateId, districtId, blockName]);

  // Auto-populate LGD code
  useEffect(() => {
    if (effectiveStateId && districtId && blockName && panchayatName) {
      getLgdCode(effectiveStateId, districtId, blockName, panchayatName).then((result) => {
        setLgdCode(result.lgdCode || "");
      });
    } else {
      setLgdCode("");
    }
  }, [effectiveStateId, districtId, blockName, panchayatName]);

  // Get master data for dropdowns
  const masterDataQuery = useQuery({
    queryKey: ["master-data", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listPanchayatPopMaster(effectiveStateId, districtId || undefined),
    enabled: Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("Error loading master data:", error);
    }
  });

  // Get unique values from master data
  const uniqueBlocks = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const blocks = new Set(masterDataQuery.data.map(row => row.block).filter(Boolean));
    return Array.from(blocks).sort();
  }, [masterDataQuery.data]);

  const uniqueOltLocations = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const locations = new Set(masterDataQuery.data.map(row => row.popName).filter(Boolean));
    return Array.from(locations).sort();
  }, [masterDataQuery.data]);

  const uniquePanchayatNames = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const filtered = blockName
      ? masterDataQuery.data.filter(row => row.block === blockName)
      : masterDataQuery.data;
    const panchayats = new Set(filtered.map(row => row.gramPanchayat).filter(Boolean));
    return Array.from(panchayats).sort();
  }, [masterDataQuery.data, blockName]);

  const surveysQuery = useQuery({
    queryKey: ["panchayat-pop-surveys", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listPanchayatPopSurveys(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("Error loading surveys:", error);
    }
  });

  const createMutation = useMutation({
    mutationFn: createPanchayatPopSurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      resetForm();
      setToast({ message: "Survey created successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to create survey. Please try again.", tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdatePanchayatPopSurveyDto }) =>
      updatePanchayatPopSurvey(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setEditingSurvey(null);
      resetForm();
      setToast({ message: "Survey updated successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to update survey. Please try again.", tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deletePanchayatPopSurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setToast({ message: "Survey deleted successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to delete survey. Please try again.", tone: "error" });
    }
  });

  const verifyMutation = useMutation({
    mutationFn: verifyPanchayatPopSurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      setToast({ message: "Survey verified successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to verify survey. Please try again.", tone: "error" });
    }
  });

  const resetForm = () => {
    setStateId("");
    setDistrictId("");
    setBlockName("");
    setOltLocation("");
    setPanchayatName("");
    setDistrictCode("");
    setBlockCode("");
    setLgdCode("");
    setFormData({
      contactName: "",
      contactPhone: "",
      remarks: "",
      surveyData: {}
    });
  };

  const handleSubmit = () => {
    if (!effectiveStateId || !districtId) {
      setToast({ message: "Please select State and District.", tone: "error" });
      return;
    }

    // Find master record
    const masterRecord = masterDataQuery.data?.find(
      row => row.stateId === effectiveStateId &&
        row.districtId === districtId &&
        row.block === blockName &&
        row.popName === oltLocation &&
        row.gramPanchayat === panchayatName
    );

    if (!masterRecord) {
      setToast({ message: "No matching master data found. Please check your selections.", tone: "error" });
      return;
    }

    const surveyData = {
      stateId: effectiveStateId,
      districtId,
      blockName,
      oltLocation,
      panchayatName,
      districtCode,
      blockCode,
      lgdCode,
      ...formData.surveyData
    };

    if (editingSurvey) {
      updateMutation.mutate({
        id: editingSurvey.id,
        dto: {
          ...formData,
          surveyData
        }
      });
    } else {
      createMutation.mutate({
        masterId: masterRecord.id,
        stateId: effectiveStateId,
        districtId,
        ...formData,
        surveyData
      });
    }
  };

  const handleToggleChange = (field: string, value: boolean) => {
    setFormData(prev => ({
      ...prev,
      surveyData: {
        ...prev.surveyData,
        [field]: value
      }
    }));
  };

  const handleTextChange = (field: string, value: string) => {
    if (field.startsWith("surveyData.")) {
      const surveyField = field.replace("surveyData.", "");
      setFormData(prev => ({
        ...prev,
        surveyData: {
          ...prev.surveyData,
          [surveyField]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [field]: value
      }));
    }
  };

  useEffect(() => {
    if (user?.stateId) {
      setStateId(user.stateId);
    }
  }, [user?.stateId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Load editing survey data
  useEffect(() => {
    if (editingSurvey) {
      setStateId(editingSurvey.stateId);
      setDistrictId(editingSurvey.districtId);
      setFormData({
        contactName: editingSurvey.contactName || "",
        contactPhone: editingSurvey.contactPhone || "",
        remarks: editingSurvey.remarks || "",
        projectManagerComments: editingSurvey.projectManagerComments || "",
        projectHeadComments: editingSurvey.projectHeadComments || "",
        surveyData: editingSurvey.surveyData || {}
      });
      if (editingSurvey.surveyData) {
        setBlockName(editingSurvey.surveyData.blockName || "");
        setOltLocation(editingSurvey.surveyData.oltLocation || "");
        setPanchayatName(editingSurvey.surveyData.panchayatName || "");
        setDistrictCode(editingSurvey.surveyData.districtCode || "");
        setBlockCode(editingSurvey.surveyData.blockCode || "");
        setLgdCode(editingSurvey.surveyData.lgdCode || "");
      }
    }
  }, [editingSurvey]);

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Panchayat POP" description="Multi-step survey workflows for POP." />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Panchayat POP Surveys</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create, edit, verify, and track POP survey submissions.
          </p>
        </div>
        {editingSurvey && (
          <Button variant="ghost" onClick={() => {
            setEditingSurvey(null);
            resetForm();
          }}>
            Cancel Edit
          </Button>
        )}
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">
            {editingSurvey ? "Edit Survey" : "Create New Survey"}
          </h2>
        </div>
          
          {statesQuery.isError && (
            <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-xl">
              <p className="text-sm text-rose-600 dark:text-rose-400">
                Error loading states. Please refresh the page.
              </p>
            </div>
          )}

          <div className="space-y-6">
            {/* Dropdown Fields Section */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">State</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={stateId}
                  onChange={(e) => {
                    setStateId(e.target.value);
                    setDistrictId("");
                    setBlockName("");
                    setOltLocation("");
                    setPanchayatName("");
                  }}
                  disabled={isStateLocked}
                >
                  <option value="">Select a state</option>
                  {statesQuery.isLoading && <option disabled>Loading states...</option>}
                  {statesQuery.data?.map((state) => (
                    <option key={state.id} value={state.id}>
                      {state.name}
                    </option>
                  ))}
                  {statesQuery.isError && <option disabled>Error loading states</option>}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">District</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={districtId}
                  onChange={(e) => {
                    setDistrictId(e.target.value);
                    setBlockName("");
                    setOltLocation("");
                    setPanchayatName("");
                  }}
                  disabled={!stateId}
                >
                  <option value="">Select a district</option>
                  {districtsQuery.data?.map((district) => (
                    <option key={district.id} value={district.id}>
                      {district.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">District Code</label>
                <TextInput
                  value={districtCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Block Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={blockName}
                  onChange={(e) => {
                    setBlockName(e.target.value);
                    setPanchayatName("");
                  }}
                  disabled={!districtId}
                >
                  <option value="">Select a block</option>
                  {uniqueBlocks.map((block) => (
                    <option key={block} value={block}>
                      {block}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Block Code</label>
                <TextInput
                  value={blockCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">OLT Location</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={oltLocation}
                  onChange={(e) => setOltLocation(e.target.value)}
                  disabled={!districtId}
                >
                  <option value="">Select OLT location</option>
                  {uniqueOltLocations.map((location) => (
                    <option key={location} value={location}>
                      {location}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Panchayat Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={panchayatName}
                  onChange={(e) => setPanchayatName(e.target.value)}
                  disabled={!blockName}
                >
                  <option value="">Select panchayat</option>
                  {uniquePanchayatNames.map((panchayat) => (
                    <option key={panchayat} value={panchayat}>
                      {panchayat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">LGD Code</label>
                <TextInput
                  value={lgdCode}
                  readOnly
                  className="bg-neutral-100 dark:bg-neutral-900"
                />
              </div>
            </div>

            {/* Contact Information */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Contact Information</h3>
              <div className="grid gap-4 md:grid-cols-2">
                <TextInput
                  label="Contact Name"
                  value={formData.contactName || ""}
                  onChange={(e) => handleTextChange("contactName", e.target.value)}
                />
                <TextInput
                  label="Contact Phone"
                  value={formData.contactPhone || ""}
                  onChange={(e) => handleTextChange("contactPhone", e.target.value)}
                />
              </div>
            </div>

            {/* Yes/No Toggle Fields */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Availability & Infrastructure</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <Toggle
                  label="Pucca Bhawan Availability"
                  checked={formData.surveyData?.puccaBhawanAvailability || false}
                  onChange={(e) => handleToggleChange("puccaBhawanAvailability", e.target.checked)}
                />
                <Toggle
                  label="Security"
                  checked={formData.surveyData?.security || false}
                  onChange={(e) => handleToggleChange("security", e.target.checked)}
                />
                <Toggle
                  label="Electricity"
                  checked={formData.surveyData?.electricity || false}
                  onChange={(e) => handleToggleChange("electricity", e.target.checked)}
                />
                <Toggle
                  label="Electricity / EB availability"
                  checked={formData.surveyData?.electricityEBAvailability || false}
                  onChange={(e) => handleToggleChange("electricityEBAvailability", e.target.checked)}
                />
                <Toggle
                  label="Low Voltage Directive available"
                  checked={formData.surveyData?.lowVoltageDirectiveAvailable || false}
                  onChange={(e) => handleToggleChange("lowVoltageDirectiveAvailable", e.target.checked)}
                />
                <Toggle
                  label="Battery Bank Available"
                  checked={formData.surveyData?.batteryBankAvailable || false}
                  onChange={(e) => handleToggleChange("batteryBankAvailable", e.target.checked)}
                />
                <Toggle
                  label="UPS Available"
                  checked={formData.surveyData?.upsAvailable || false}
                  onChange={(e) => handleToggleChange("upsAvailable", e.target.checked)}
                />
                <Toggle
                  label="Site photographs attached"
                  checked={formData.surveyData?.sitePhotographsAttached || false}
                  onChange={(e) => handleToggleChange("sitePhotographsAttached", e.target.checked)}
                />
                <Toggle
                  label="Earthing Available"
                  checked={formData.surveyData?.earthingAvailable || false}
                  onChange={(e) => handleToggleChange("earthingAvailable", e.target.checked)}
                />
                <Toggle
                  label="Rack Space Available"
                  checked={formData.surveyData?.rackSpaceAvailable || false}
                  onChange={(e) => handleToggleChange("rackSpaceAvailable", e.target.checked)}
                />
                <Toggle
                  label="Diesel Generator Available"
                  checked={formData.surveyData?.dieselGeneratorAvailable || false}
                  onChange={(e) => handleToggleChange("dieselGeneratorAvailable", e.target.checked)}
                />
                <Toggle
                  label="SMPS Available"
                  checked={formData.surveyData?.smpsAvailable || false}
                  onChange={(e) => handleToggleChange("smpsAvailable", e.target.checked)}
                />
                <Toggle
                  label="PIA Sign Off"
                  checked={formData.surveyData?.piaSignOff || false}
                  onChange={(e) => handleToggleChange("piaSignOff", e.target.checked)}
                />
                <Toggle
                  label="SIA Sign off"
                  checked={formData.surveyData?.siaSignOff || false}
                  onChange={(e) => handleToggleChange("siaSignOff", e.target.checked)}
                />
                <Toggle
                  label="TPA Sign off"
                  checked={formData.surveyData?.tpaSignOff || false}
                  onChange={(e) => handleToggleChange("tpaSignOff", e.target.checked)}
                />
              </div>
            </div>

            {/* Additional Fields */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Additional Details</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="Switch board type"
                  value={formData.surveyData?.switchBoardType || ""}
                  onChange={(e) => handleTextChange("surveyData.switchBoardType", e.target.value)}
                />
                <TextInput
                  label="Power sockets"
                  value={formData.surveyData?.powerSockets || ""}
                  onChange={(e) => handleTextChange("surveyData.powerSockets", e.target.value)}
                />
                <TextInput
                  label="Power interruption frequency in a month"
                  value={formData.surveyData?.powerInterruptionFrequency || ""}
                  onChange={(e) => handleTextChange("surveyData.powerInterruptionFrequency", e.target.value)}
                />
                <TextInput
                  label="Phase (Single or Three phase)"
                  value={formData.surveyData?.phase || ""}
                  onChange={(e) => handleTextChange("surveyData.phase", e.target.value)}
                />
                <TextInput
                  label="If Earthing point No, Requirement of Earthing accessories"
                  value={formData.surveyData?.earthingAccessoriesRequirement || ""}
                  onChange={(e) => handleTextChange("surveyData.earthingAccessoriesRequirement", e.target.value)}
                />
                <TextInput
                  label="Rack Space Details"
                  value={formData.surveyData?.rackSpaceDetails || ""}
                  onChange={(e) => handleTextChange("surveyData.rackSpaceDetails", e.target.value)}
                />
                <TextInput
                  label="DG Name and Model"
                  value={formData.surveyData?.dgNameAndModel || ""}
                  onChange={(e) => handleTextChange("surveyData.dgNameAndModel", e.target.value)}
                />
                <TextInput
                  label="DG Capacity in KVA"
                  value={formData.surveyData?.dgCapacityInKVA || ""}
                  onChange={(e) => handleTextChange("surveyData.dgCapacityInKVA", e.target.value)}
                />
                <TextInput
                  label="DG runtime (In Hours)"
                  value={formData.surveyData?.dgRuntimeInHours || ""}
                  onChange={(e) => handleTextChange("surveyData.dgRuntimeInHours", e.target.value)}
                />
                <TextInput
                  label="DG consumption / hour"
                  value={formData.surveyData?.dgConsumptionPerHour || ""}
                  onChange={(e) => handleTextChange("surveyData.dgConsumptionPerHour", e.target.value)}
                />
                <TextInput
                  label="DG automatic start or manual start"
                  value={formData.surveyData?.dgAutomaticOrManualStart || ""}
                  onChange={(e) => handleTextChange("surveyData.dgAutomaticOrManualStart", e.target.value)}
                />
                <TextInput
                  label="SMPS Name and Model"
                  value={formData.surveyData?.smpsNameAndModel || ""}
                  onChange={(e) => handleTextChange("surveyData.smpsNameAndModel", e.target.value)}
                />
                <TextInput
                  label="SMPS Power capacity in Watts"
                  value={formData.surveyData?.smpsPowerCapacityInWatts || ""}
                  onChange={(e) => handleTextChange("surveyData.smpsPowerCapacityInWatts", e.target.value)}
                />
                <TextInput
                  label="Total no. of rectifiers"
                  value={formData.surveyData?.totalNoOfRectifiers || ""}
                  onChange={(e) => handleTextChange("surveyData.totalNoOfRectifiers", e.target.value)}
                />
                <TextInput
                  label="Battery Name and Model"
                  value={formData.surveyData?.batteryNameAndModel || ""}
                  onChange={(e) => handleTextChange("surveyData.batteryNameAndModel", e.target.value)}
                />
                <TextInput
                  label="Battery Capacity in AH"
                  value={formData.surveyData?.batteryCapacityInAH || ""}
                  onChange={(e) => handleTextChange("surveyData.batteryCapacityInAH", e.target.value)}
                />
                <TextInput
                  label="No. of Batteries"
                  value={formData.surveyData?.noOfBatteries || ""}
                  onChange={(e) => handleTextChange("surveyData.noOfBatteries", e.target.value)}
                />
                <TextInput
                  label="Dimension of battery"
                  value={formData.surveyData?.dimensionOfBattery || ""}
                  onChange={(e) => handleTextChange("surveyData.dimensionOfBattery", e.target.value)}
                />
                <TextInput
                  label="UPS Name and Model"
                  value={formData.surveyData?.upsNameAndModel || ""}
                  onChange={(e) => handleTextChange("surveyData.upsNameAndModel", e.target.value)}
                />
                <TextInput
                  label="UPS Capacity in AH"
                  value={formData.surveyData?.upsCapacityInAH || ""}
                  onChange={(e) => handleTextChange("surveyData.upsCapacityInAH", e.target.value)}
                />
                <TextInput
                  label="Backup in hours"
                  value={formData.surveyData?.backupInHours || ""}
                  onChange={(e) => handleTextChange("surveyData.backupInHours", e.target.value)}
                />
                <TextInput
                  label="Survey Engineer Name"
                  value={formData.surveyData?.surveyEngineerName || ""}
                  onChange={(e) => handleTextChange("surveyData.surveyEngineerName", e.target.value)}
                />
                <TextInput
                  label="Signature"
                  value={formData.surveyData?.signature || ""}
                  onChange={(e) => handleTextChange("surveyData.signature", e.target.value)}
                />
                <TextInput
                  label="Survey Date"
                  type="date"
                  value={formData.surveyData?.surveyDate || ""}
                  onChange={(e) => handleTextChange("surveyData.surveyDate", e.target.value)}
                />
                <TextInput
                  label="Survey Forward Date for TPA and SIA assessment"
                  type="date"
                  value={formData.surveyData?.surveyForwardDateForTPAAndSIAAssessment || ""}
                  onChange={(e) => handleTextChange("surveyData.surveyForwardDateForTPAAndSIAAssessment", e.target.value)}
                />
                <TextInput
                  label="SIA Name"
                  value={formData.surveyData?.siaName || ""}
                  onChange={(e) => handleTextChange("surveyData.siaName", e.target.value)}
                />
                <TextInput
                  label="SIA Signature"
                  value={formData.surveyData?.siaSignature || ""}
                  onChange={(e) => handleTextChange("surveyData.siaSignature", e.target.value)}
                />
                <TextInput
                  label="SIA Date"
                  type="date"
                  value={formData.surveyData?.siaDate || ""}
                  onChange={(e) => handleTextChange("surveyData.siaDate", e.target.value)}
                />
                <TextInput
                  label="SIA Remarks (If any)"
                  value={formData.surveyData?.siaRemarks || ""}
                  onChange={(e) => handleTextChange("surveyData.siaRemarks", e.target.value)}
                />
                <TextInput
                  label="TPA Name"
                  value={formData.surveyData?.tpaName || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaName", e.target.value)}
                />
                <TextInput
                  label="TPA Signature"
                  value={formData.surveyData?.tpaSignature || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaSignature", e.target.value)}
                />
                <TextInput
                  label="TPA Date"
                  type="date"
                  value={formData.surveyData?.tpaDate || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaDate", e.target.value)}
                />
                <TextInput
                  label="TPA Remarks (If any)"
                  value={formData.surveyData?.tpaRemarks || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaRemarks", e.target.value)}
                />
              </div>
            </div>

            {/* Remarks and Comments */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Remarks & Comments</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                    Remarks (If Any)
                  </label>
                  <textarea
                    className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                    rows={3}
                    value={formData.remarks || ""}
                    onChange={(e) => handleTextChange("remarks", e.target.value)}
                    placeholder="Enter remarks..."
                  />
                </div>
                {canEdit && (
                  <>
                    <div>
                      <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                        Project Manager Comments
                      </label>
                      <textarea
                        className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                        rows={3}
                        value={formData.projectManagerComments || ""}
                        onChange={(e) => handleTextChange("projectManagerComments", e.target.value)}
                        placeholder="Enter project manager comments..."
                        disabled={user?.role !== RoleName.ProjectManager && user?.role !== RoleName.SuperUser}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                        Project Head Comments
                      </label>
                      <textarea
                        className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                        rows={3}
                        value={formData.projectHeadComments || ""}
                        onChange={(e) => handleTextChange("projectHeadComments", e.target.value)}
                        placeholder="Enter project head comments..."
                        disabled={user?.role !== RoleName.ProjectHead && user?.role !== RoleName.SuperUser}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Submit Buttons */}
            <div className="flex justify-end gap-3 pt-4 border-t border-black/10 dark:border-white/10">
              {editingSurvey && (
                <Button variant="ghost" onClick={() => {
                  setEditingSurvey(null);
                  resetForm();
                }}>
                  Cancel
                </Button>
              )}
              <Button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editingSurvey ? "Update Survey" : "Create Survey"}
              </Button>
            </div>
          </div>
        </div>

      {/* Surveys List */}
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <h2 className="text-lg font-semibold mb-4">Surveys</h2>
          {surveysQuery.isLoading ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading surveys...</p>
          ) : surveysQuery.data && surveysQuery.data.length > 0 ? (
            <div className="space-y-4">
              {surveysQuery.data.map((survey) => (
                <div
                  key={survey.id}
                  className="border border-black/10 dark:border-white/10 rounded-xl p-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">
                        Status: <span className="capitalize">{survey.status.toLowerCase()}</span>
                      </p>
                      <p className="text-sm text-neutral-600 dark:text-neutral-300">
                        Created: {new Date(survey.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {canEdit && (
                        <Button variant="secondary" onClick={() => setEditingSurvey(survey)}>
                          Edit
                        </Button>
                      )}
                      {canVerify && survey.status !== "VERIFIED" && (
                        <Button
                          variant="secondary"
                          onClick={() => verifyMutation.mutate(survey.id)}
                        >
                          Verify
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            if (window.confirm("Delete this survey?")) {
                              deleteMutation.mutate(survey.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600 dark:text-neutral-300">No surveys found.</p>
          )}
        </div>
    </div>
  );
}
