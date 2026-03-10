import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { Toggle } from "@/components/ui/Toggle";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { RoleName } from "@/types/roles";
import { isSupervisor } from "@/utils/roleUtils";
import { getAssignedPanchayatPopRecords } from "@/api/masterData";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import {
  listPanchayatPopSurveys,
  createPanchayatPopSurvey,
  updatePanchayatPopSurvey,
  type PanchayatPopSurvey,
  type CreatePanchayatPopSurveyDto
} from "@/api/surveys";

export default function SupervisorDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [selectedMasterId, setSelectedMasterId] = useState<string>("");
  const [editingSurvey, setEditingSurvey] = useState<PanchayatPopSurvey | null>(null);
  const [activeTab, setActiveTab] = useState<"create" | "surveys">("create");
  const [selectedSurvey, setSelectedSurvey] = useState<PanchayatPopSurvey | null>(null);

  // Form data
  const [formData, setFormData] = useState<Partial<CreatePanchayatPopSurveyDto>>({
    contactName: user ? `${user.firstName} ${user.lastName}` : "",
    contactPhone: user?.phone || "",
    remarks: "",
    surveyData: {}
  });

  // Fetch assigned master data for the supervisor
  const assignedMasterQuery = useQuery({
    queryKey: ["supervisor-assigned-master", user?.id],
    queryFn: getAssignedPanchayatPopRecords,
    enabled: Boolean(user?.id),
    retry: 1
  });

  // Fetch states and districts for name lookup
  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });

  // Get selected master record (needed for districts query)
  const selectedMaster = useMemo(() => {
    if (!selectedMasterId || !assignedMasterQuery.data) return null;
    return assignedMasterQuery.data.find(m => m.id === selectedMasterId);
  }, [selectedMasterId, assignedMasterQuery.data]);

  const districtsQuery = useQuery({
    queryKey: ["districts", selectedMaster?.stateId ?? "none"],
    queryFn: () => listDistricts(selectedMaster?.stateId || undefined),
    enabled: Boolean(selectedMaster?.stateId)
  });

  const stateMap = useMemo(
    () => new Map(statesQuery.data?.map((state) => [state.id, state.name])),
    [statesQuery.data]
  );

  const districtMap = useMemo(
    () => new Map(districtsQuery.data?.map((district) => [district.id, district.name])),
    [districtsQuery.data]
  );

  // Fetch existing surveys - filter by createdById for supervisors
  const surveysQuery = useQuery({
    queryKey: ["supervisor-surveys", user?.id],
    queryFn: async () => {
      const surveys = await listPanchayatPopSurveys(undefined, undefined, user?.id);
      return surveys || [];
    },
    enabled: Boolean(user?.id),
    retry: 1,
    refetchOnWindowFocus: true,
    refetchOnMount: true
  });


  // Auto-populate fields from master record
  useEffect(() => {
    if (selectedMaster) {
      const stateName = selectedMaster.stateId ? stateMap.get(selectedMaster.stateId) || "" : "";
      const districtName = selectedMaster.districtId ? districtMap.get(selectedMaster.districtId) || "" : "";
      const oldCode = selectedMaster.extras?.find(e => e.key === "oldCode")?.value || 
                     selectedMaster.uniqueId || "";
      
      setFormData(prev => ({
        ...prev,
        // Update contactName and contactPhone at top level, not in surveyData
        contactName: user ? `${user.firstName} ${user.lastName}` : "",
        contactPhone: user?.phone || "",
        surveyData: {
          ...prev.surveyData,
          // Only include fields allowed in surveyData DTO
          
          // Don't include: stateName, districtName, oldCode, contactName, contactPhone
          blockName: selectedMaster.block || "",
          panchayatName: selectedMaster.gramPanchayat || "",
          lgdCode: selectedMaster.extras?.find(e => e.key === "lgdCode")?.value || ""
        }
      }));
    }
  }, [selectedMaster, user, stateMap, districtMap]);

  // Load editing survey
  useEffect(() => {
    if (editingSurvey) {
      setSelectedMasterId(editingSurvey.masterId);
      
      // Convert string "Yes"/"No" back to booleans for toggle fields
      const processedSurveyData = editingSurvey.surveyData ? { ...editingSurvey.surveyData } : {};
      if (typeof processedSurveyData.switchBoardType === 'string') {
        processedSurveyData.switchBoardType = processedSurveyData.switchBoardType === "Yes";
      }
      if (typeof processedSurveyData.powerSockets === 'string') {
        processedSurveyData.powerSockets = processedSurveyData.powerSockets === "Yes";
      }
      if (typeof processedSurveyData.powerInterruptionFrequency === 'string') {
        processedSurveyData.powerInterruptionFrequency = processedSurveyData.powerInterruptionFrequency === "Yes";
      }
      if (typeof processedSurveyData.earthingAccessoriesRequirement === 'string') {
        processedSurveyData.earthingAccessoriesRequirement = processedSurveyData.earthingAccessoriesRequirement === "Yes";
      }
      if (typeof processedSurveyData.dgAutomaticOrManualStart === 'string') {
        processedSurveyData.dgAutomaticOrManualStart = processedSurveyData.dgAutomaticOrManualStart === "Yes" || processedSurveyData.dgAutomaticOrManualStart === "true";
      }
      
      setFormData({
        contactName: editingSurvey.contactName || "",
        contactPhone: editingSurvey.contactPhone || "",
        remarks: editingSurvey.remarks || "",
        surveyData: processedSurveyData
      });
    }
  }, [editingSurvey]);

  const createMutation = useMutation({
    mutationFn: createPanchayatPopSurvey,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supervisor-surveys", user?.id] });
      await queryClient.invalidateQueries({ queryKey: ["supervisor-assigned-master"] });
      await surveysQuery.refetch();
      setToast({ message: "Survey created successfully.", tone: "success" });
      resetForm();
      setActiveTab("surveys");
    },
    onError: () => {
      setToast({ message: "Failed to create survey. Please try again.", tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Partial<CreatePanchayatPopSurveyDto> }) =>
      updatePanchayatPopSurvey(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supervisor-surveys"] });
      setToast({ message: "Survey updated successfully.", tone: "success" });
      setEditingSurvey(null);
      resetForm();
    },
    onError: () => {
      setToast({ message: "Failed to update survey. Please try again.", tone: "error" });
    }
  });

  const submitMutation = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      updatePanchayatPopSurvey(id, { status: "SUBMITTED" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supervisor-surveys"] });
      await queryClient.invalidateQueries({ queryKey: ["surveys-for-approval"] });
      await queryClient.invalidateQueries({ queryKey: ["panchayat-pop-surveys"] });
      await surveysQuery.refetch();
      setToast({ message: "Survey submitted for approval.", tone: "success" });
      setEditingSurvey(null);
      resetForm();
      
      // Scroll to submitted surveys section after a short delay
      setTimeout(() => {
        const submittedSection = document.getElementById("submitted-surveys-section");
        if (submittedSection) {
          submittedSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 300);
    },
    onError: () => {
      setToast({ message: "Failed to submit survey. Please try again.", tone: "error" });
    }
  });

  const resetForm = () => {
    setSelectedMasterId("");
    setFormData({
      contactName: user ? `${user.firstName} ${user.lastName}` : "",
      contactPhone: user?.phone || "",
      remarks: "",
      surveyData: {}
    });
  };

  const handleSubmit = () => {
    if (!selectedMasterId || !selectedMaster) {
      setToast({ message: "Please select an assigned area.", tone: "error" });
      return;
    }

    // For supervisors, get stateId and districtId from the master record, not from user
    const effectiveStateId = selectedMaster.stateId || user?.stateId;
    const effectiveDistrictId = selectedMaster.districtId || user?.districtId;

    if (!effectiveStateId || !effectiveDistrictId) {
      setToast({ message: "State or district information is missing. Please contact administrator.", tone: "error" });
      return;
    }

    // Convert boolean fields to "Yes"/"No" strings for backend compatibility
    const processedSurveyData = { ...formData.surveyData };
    if (typeof processedSurveyData.switchBoardType === 'boolean') {
      processedSurveyData.switchBoardType = processedSurveyData.switchBoardType ? "Yes" : "No";
    }
    if (typeof processedSurveyData.powerSockets === 'boolean') {
      processedSurveyData.powerSockets = processedSurveyData.powerSockets ? "Yes" : "No";
    }
    if (typeof processedSurveyData.powerInterruptionFrequency === 'boolean') {
      processedSurveyData.powerInterruptionFrequency = processedSurveyData.powerInterruptionFrequency ? "Yes" : "No";
    }
    if (typeof processedSurveyData.earthingAccessoriesRequirement === 'boolean') {
      processedSurveyData.earthingAccessoriesRequirement = processedSurveyData.earthingAccessoriesRequirement ? "Yes" : "No";
    }
    if (typeof processedSurveyData.dgAutomaticOrManualStart === 'boolean') {
      processedSurveyData.dgAutomaticOrManualStart = processedSurveyData.dgAutomaticOrManualStart ? "Yes" : "No";
    }

    // Clean surveyData - remove fields that shouldn't be in surveyData
    const cleanedSurveyData = { ...processedSurveyData };
    // Remove fields that are not allowed in surveyData according to DTO validation
    delete (cleanedSurveyData as any).stateName;
    delete (cleanedSurveyData as any).districtName;
    delete (cleanedSurveyData as any).oldCode;
    delete (cleanedSurveyData as any).contactName;
    delete (cleanedSurveyData as any).contactPhone;
    
    const surveyData = {
      ...cleanedSurveyData,
      // Only include fields allowed in surveyData DTO
      blockName: selectedMaster.block || "",
      panchayatName: selectedMaster.gramPanchayat || "",
      lgdCode: selectedMaster.extras?.find(e => e.key === "lgdCode")?.value || ""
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
        masterId: selectedMasterId,
        stateId: effectiveStateId,
        districtId: effectiveDistrictId,
        ...formData,
        surveyData
      });
    }
  };

  const handleSubmitForApproval = () => {
    if (!editingSurvey) {
      setToast({ message: "Please save the survey first.", tone: "error" });
      return;
    }
    submitMutation.mutate({ id: editingSurvey.id });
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
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Determine if survey is editable
  const isSurveyEditable = (survey: PanchayatPopSurvey) => {
    // Draft surveys are always editable
    if (survey.status?.toUpperCase() === "DRAFT") return true;
    
    // Rejected surveys are editable
    if (survey.status?.toUpperCase() === "REJECTED") return true;
    
    // Submitted/Verified surveys are editable only if they have comments/rejection
    if (survey.status?.toUpperCase() === "SUBMITTED" || survey.status?.toUpperCase() === "VERIFIED") {
      return !!(
        survey.districtManagerComments || 
        survey.projectManagerComments || 
        survey.projectHeadComments ||
        survey.status?.toUpperCase() === "REJECTED"
      );
    }
    
    return false;
  };

  // Only show this page to Supervisors
  if (!isSupervisor(user?.role)) {
    return (
      <div className="space-y-6">
        <Seo title="Supervisor Dashboard" description="Supervisor survey dashboard." />
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            This page is only accessible to Supervisors.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Supervisor Dashboard" description="Submit and manage surveys for assigned areas." />
      
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Supervisor Dashboard</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Submit surveys for your assigned areas.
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

      {/* Tabs */}
      <div className="flex items-center gap-2 rounded-full bg-neutral-100 p-1 shadow-sm dark:bg-neutral-900">
        <Button
          type="button"
          variant={activeTab === "create" ? "primary" : "secondary"}
          className={`min-w-[150px] px-6 py-3 text-base ${
            activeTab === "create" ? "shadow-sm" : "opacity-70"
          }`}
          onClick={() => setActiveTab("create")}
        >
          Create Survey
        </Button>
        <Button
          type="button"
          variant={activeTab === "surveys" ? "primary" : "secondary"}
          className={`min-w-[150px] px-6 py-3 text-base ${
            activeTab === "surveys" ? "shadow-sm" : "opacity-70"
          }`}
          onClick={() => setActiveTab("surveys")}
        >
          Surveys ({surveysQuery.data?.length || 0})
        </Button>
      </div>

      {/* Create Survey Tab */}
      {activeTab === "create" && (
        <div className="space-y-6">
          {/* Assigned Areas Selection */}
          <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h2 className="text-lg font-semibold mb-4">My Assigned Areas</h2>
        {assignedMasterQuery.isLoading ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading assigned areas...</p>
        ) : assignedMasterQuery.data && assignedMasterQuery.data.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">Select Assigned Area</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                value={selectedMasterId}
                onChange={(e) => setSelectedMasterId(e.target.value)}
              >
                <option value="">Select an assigned area</option>
                {assignedMasterQuery.data
                  .filter((master) => {
                    // Filter out areas that have submitted surveys (not DRAFT or REJECTED)
                    const hasSubmittedSurvey = surveysQuery.data?.some(
                      (survey) => 
                        survey.masterId === master.id && 
                        survey.status?.toUpperCase() !== "DRAFT" && 
                        survey.status?.toUpperCase() !== "REJECTED"
                    );
                    return !hasSubmittedSurvey;
                  })
                  .map((master) => (
                    <option key={master.id} value={master.id}>
                      {master.block} - {master.gramPanchayat} ({master.popName})
                    </option>
                  ))}
              </select>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
              <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                {assignedMasterQuery.data.length} area{assignedMasterQuery.data.length !== 1 ? 's' : ''} assigned to you
              </p>
              <div className="mt-2 space-y-1">
                {assignedMasterQuery.data.map((master) => (
                  <div key={master.id} className="text-xs text-blue-700 dark:text-blue-300">
                    • {master.block} - {master.gramPanchayat} ({master.popName})
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/20">
            <p className="text-sm text-amber-700 dark:text-amber-300">
              No areas assigned to you yet. Please contact your District Manager.
            </p>
          </div>
        )}
      </div>

      {/* Survey Form - Similar to PanchayatPopPage but with auto-populated fields */}
      {selectedMaster && (
        <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
          <h2 className="text-lg font-semibold mb-4">
            {editingSurvey ? "Edit Survey" : "Create Survey"}
          </h2>

          {/* Auto-populated Fields (Read-only) */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-6">
            <TextInput
              label="State"
              value={selectedMaster.stateId ? (stateMap.get(selectedMaster.stateId) || "") : ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="District"
              value={selectedMaster.districtId ? (districtMap.get(selectedMaster.districtId) || "") : ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="Block Name"
              value={selectedMaster.block || ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="Panchayat Name"
              value={selectedMaster.gramPanchayat || ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="Old Code"
              value={selectedMaster.extras?.find(e => e.key === "oldCode")?.value || selectedMaster.uniqueId || ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="LGD Code"
              value={selectedMaster.extras?.find(e => e.key === "lgdCode")?.value || ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
            <TextInput
              label="OLT Location"
              value={selectedMaster.popName || ""}
              readOnly
              className="bg-neutral-100 dark:bg-neutral-900"
            />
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

          {/* Availability & Infrastructure */}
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
                label="Electricity / EB availability"
                checked={formData.surveyData?.electricityEBAvailability || false}
                onChange={(e) => handleToggleChange("electricityEBAvailability", e.target.checked)}
              />
              <Toggle
                label="Earthing"
                checked={formData.surveyData?.earthingAvailable || false}
                onChange={(e) => handleToggleChange("earthingAvailable", e.target.checked)}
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

          {/* Electricity / EB availability Card - Only show if toggle is Yes */}
          {(formData.surveyData?.electricityEBAvailability) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 dark:border-blue-800 dark:bg-blue-900/20">
                <h3 className="text-base font-semibold mb-4 text-blue-900 dark:text-blue-100">Electricity / EB availability</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-black dark:text-white">Phase (Single or Three phase)</label>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="phase"
                          value="Single"
                          checked={formData.surveyData?.phase === "Single"}
                          onChange={(e) => handleTextChange("surveyData.phase", e.target.value)}
                          className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                        />
                        <span className="text-sm text-black dark:text-white">Single</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="phase"
                          value="Three"
                          checked={formData.surveyData?.phase === "Three"}
                          onChange={(e) => handleTextChange("surveyData.phase", e.target.value)}
                          className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                        />
                        <span className="text-sm text-black dark:text-white">Three</span>
                      </label>
                    </div>
                  </div>
                  <TextInput
                    label="In Hours"
                    type="number"
                    value={formData.surveyData?.electricityHours || ""}
                    onChange={(e) => handleTextChange("surveyData.electricityHours", e.target.value)}
                  />
                  <Toggle
                    label="Switch board type"
                    checked={typeof formData.surveyData?.switchBoardType === "boolean" ? formData.surveyData.switchBoardType : false}
                    onChange={(e) => handleToggleChange("switchBoardType", e.target.checked)}
                  />
                  <Toggle
                    label="Power sockets"
                    checked={typeof formData.surveyData?.powerSockets === "boolean" ? formData.surveyData.powerSockets : false}
                    onChange={(e) => handleToggleChange("powerSockets", e.target.checked)}
                  />
                  <Toggle
                    label="Power interruption frequency in a month"
                    checked={typeof formData.surveyData?.powerInterruptionFrequency === "boolean" ? formData.surveyData.powerInterruptionFrequency : false}
                    onChange={(e) => handleToggleChange("powerInterruptionFrequency", e.target.checked)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Earthing Card - Only show if toggle is Yes */}
          {(formData.surveyData?.earthingAvailable) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-green-200 bg-green-50 p-6 dark:border-green-800 dark:bg-green-900/20">
                <h3 className="text-base font-semibold mb-4 text-green-900 dark:text-green-100">Earthing</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <Toggle
                    label="If Earthing point No, Requirement of Earthing accessories"
                    checked={typeof formData.surveyData?.earthingAccessoriesRequirement === "boolean" ? formData.surveyData.earthingAccessoriesRequirement : false}
                    onChange={(e) => handleToggleChange("earthingAccessoriesRequirement", e.target.checked)}
                  />
                  <Toggle
                    label="Rack Space Available"
                    checked={formData.surveyData?.rackSpaceAvailable || false}
                    onChange={(e) => handleToggleChange("rackSpaceAvailable", e.target.checked)}
                  />
                  <TextInput
                    label="Details"
                    value={formData.surveyData?.rackSpaceDetails || ""}
                    onChange={(e) => handleTextChange("surveyData.rackSpaceDetails", e.target.value)}
                    placeholder="Enter rack space details..."
                  />
                </div>
              </div>
            </div>
          )}

          {/* Diesel Generator Card - Only show if toggle is Yes */}
          {(formData.surveyData?.dieselGeneratorAvailable) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-6 dark:border-purple-800 dark:bg-purple-900/20">
                <h3 className="text-base font-semibold mb-4 text-purple-900 dark:text-purple-100">Diesel Generator</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.dgNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.dgNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity in KVA"
                    value={formData.surveyData?.dgCapacityInKVA || ""}
                    onChange={(e) => handleTextChange("surveyData.dgCapacityInKVA", e.target.value)}
                  />
                  <TextInput
                    label="DG runtime (meter reading)"
                    type="number"
                    value={formData.surveyData?.dgRuntimeInHours || ""}
                    onChange={(e) => handleTextChange("surveyData.dgRuntimeInHours", e.target.value)}
                  />
                  <TextInput
                    label="DG consumption / hour"
                    value={formData.surveyData?.dgConsumptionPerHour || ""}
                    onChange={(e) => handleTextChange("surveyData.dgConsumptionPerHour", e.target.value)}
                  />
                  <Toggle
                    label="DG automatic start or manual start"
                    checked={typeof formData.surveyData?.dgAutomaticOrManualStart === 'boolean' 
                      ? formData.surveyData.dgAutomaticOrManualStart 
                      : formData.surveyData?.dgAutomaticOrManualStart === "Yes" || formData.surveyData?.dgAutomaticOrManualStart === "true"}
                    onChange={(e) => handleToggleChange("dgAutomaticOrManualStart", e.target.checked)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SMPS Card - Only show if toggle is Yes */}
          {(formData.surveyData?.smpsAvailable) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-6 dark:border-orange-800 dark:bg-orange-900/20">
                <h3 className="text-base font-semibold mb-4 text-orange-900 dark:text-orange-100">SMPS</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.smpsNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.smpsNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Power capacity in Watts"
                    value={formData.surveyData?.smpsPowerCapacityInWatts || ""}
                    onChange={(e) => handleTextChange("surveyData.smpsPowerCapacityInWatts", e.target.value)}
                  />
                  <TextInput
                    label="Total no. of rectifiers"
                    value={formData.surveyData?.totalNoOfRectifiers || ""}
                    onChange={(e) => handleTextChange("surveyData.totalNoOfRectifiers", e.target.value)}
                  />
                  <Toggle
                    label="Low Voltage Directive available"
                    checked={formData.surveyData?.lowVoltageDirectiveAvailable || false}
                    onChange={(e) => handleToggleChange("lowVoltageDirectiveAvailable", e.target.checked)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Battery Bank Card - Only show if toggle is Yes */}
          {(formData.surveyData?.batteryBankAvailable) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-6 dark:border-yellow-800 dark:bg-yellow-900/20">
                <h3 className="text-base font-semibold mb-4 text-yellow-900 dark:text-yellow-100">Battery Bank</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.batteryNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.batteryNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity of battery in AH"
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
                </div>
              </div>
            </div>
          )}

          {/* UPS Card - Only show if toggle is Yes */}
          {(formData.surveyData?.upsAvailable) && (
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-6 dark:border-indigo-800 dark:bg-indigo-900/20">
                <h3 className="text-base font-semibold mb-4 text-indigo-900 dark:text-indigo-100">UPS</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <TextInput
                    label="Name and Model"
                    value={formData.surveyData?.upsNameAndModel || ""}
                    onChange={(e) => handleTextChange("surveyData.upsNameAndModel", e.target.value)}
                  />
                  <TextInput
                    label="Capacity of battery in AH"
                    value={formData.surveyData?.upsCapacityInAH || ""}
                    onChange={(e) => handleTextChange("surveyData.upsCapacityInAH", e.target.value)}
                  />
                  <TextInput
                    label="Backup in hours"
                    value={formData.surveyData?.backupInHours || ""}
                    onChange={(e) => handleTextChange("surveyData.backupInHours", e.target.value)}
                  />
                  <Toggle
                    label="Site photographs attached"
                    checked={formData.surveyData?.sitePhotographsAttached || false}
                    onChange={(e) => handleToggleChange("sitePhotographsAttached", e.target.checked)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Site Survey Action Register Card */}
          <div className="border-t border-black/10 dark:border-white/10 pt-6">
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 dark:border-teal-800 dark:bg-teal-900/20">
              <h3 className="text-base font-semibold mb-4 text-teal-900 dark:text-teal-100">Site Survey Action Register</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
                <div className="md:col-span-2 lg:col-span-3">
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
              </div>
            </div>
          </div>

          {/* SIA use only Card */}
          <div className="border-t border-black/10 dark:border-white/10 pt-6">
            <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-6 dark:border-cyan-800 dark:bg-cyan-900/20">
              <h3 className="text-base font-semibold mb-4 text-cyan-900 dark:text-cyan-100">SIA use only</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="SIA Name"
                  value={formData.surveyData?.siaName || ""}
                  onChange={(e) => handleTextChange("surveyData.siaName", e.target.value)}
                />
                <TextInput
                  label="Signature"
                  value={formData.surveyData?.siaSignature || ""}
                  onChange={(e) => handleTextChange("surveyData.siaSignature", e.target.value)}
                />
                <TextInput
                  label="Date"
                  type="date"
                  value={formData.surveyData?.siaDate || ""}
                  onChange={(e) => handleTextChange("surveyData.siaDate", e.target.value)}
                />
                <div className="md:col-span-2 lg:col-span-3">
                  <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                    Remarks (If any)
                  </label>
                  <textarea
                    className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                    rows={3}
                    value={formData.surveyData?.siaRemarks || ""}
                    onChange={(e) => handleTextChange("surveyData.siaRemarks", e.target.value)}
                    placeholder="Enter SIA remarks..."
                  />
                </div>
              </div>
            </div>
          </div>

          {/* TPA use only Card */}
          <div className="border-t border-black/10 dark:border-white/10 pt-6">
            <div className="rounded-xl border border-pink-200 bg-pink-50 p-6 dark:border-pink-800 dark:bg-pink-900/20">
              <h3 className="text-base font-semibold mb-4 text-pink-900 dark:text-pink-100">TPA use only</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="TPA Name"
                  value={formData.surveyData?.tpaName || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaName", e.target.value)}
                />
                <TextInput
                  label="Signature"
                  value={formData.surveyData?.tpaSignature || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaSignature", e.target.value)}
                />
                <TextInput
                  label="Date"
                  type="date"
                  value={formData.surveyData?.tpaDate || ""}
                  onChange={(e) => handleTextChange("surveyData.tpaDate", e.target.value)}
                />
                <div className="md:col-span-2 lg:col-span-3">
                  <label className="text-sm font-medium text-black dark:text-white mb-2 block">
                    Remarks (If any)
                  </label>
                  <textarea
                    className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                    rows={3}
                    value={formData.surveyData?.tpaRemarks || ""}
                    onChange={(e) => handleTextChange("surveyData.tpaRemarks", e.target.value)}
                    placeholder="Enter TPA remarks..."
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-black/10 dark:border-white/10 mt-6">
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
              {editingSurvey ? "Update Survey" : "Save Survey"}
            </Button>
            {editingSurvey && editingSurvey.status === "DRAFT" && (
              <Button
                variant="primary"
                onClick={handleSubmitForApproval}
                disabled={submitMutation.isPending}
              >
                Submit for Approval
              </Button>
            )}
          </div>
        </div>
        )}
      </div>
      )}

      {/* Surveys Tab - All Submitted Surveys */}
      {activeTab === "surveys" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">
                All Surveys ({surveysQuery.data?.length || 0})
              </h2>
              <Button 
                variant="ghost" 
                onClick={() => surveysQuery.refetch()}
                disabled={surveysQuery.isLoading}
              >
                {surveysQuery.isLoading ? "Refreshing..." : "Refresh"}
              </Button>
            </div>
            {surveysQuery.isLoading ? (
              <p className="text-sm text-neutral-600 dark:text-neutral-300">Loading surveys...</p>
            ) : surveysQuery.isError ? (
              <p className="text-sm text-red-600 dark:text-red-400">Error loading surveys. Please refresh the page.</p>
            ) : surveysQuery.data && surveysQuery.data.length > 0 ? (
              <div className="space-y-4">
                {surveysQuery.data.map((survey) => {
                  const stateName = survey.surveyData?.stateName || survey.master?.state?.name || "N/A";
                  const districtName = survey.surveyData?.districtName || survey.master?.district?.name || "N/A";
                  const panchayatName = survey.surveyData?.panchayatName || survey.master?.gramPanchayat || "N/A";
                  const uniqueId = survey.master?.uniqueId || "N/A";
                  const editable = isSurveyEditable(survey);
                  
                  return (
                    <div
                      key={survey.id}
                      className="border border-black/10 dark:border-white/10 rounded-xl p-4 bg-neutral-50 dark:bg-neutral-900"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm mb-3">
                        <div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-1">Unique ID</p>
                          <p className="font-medium">{uniqueId}</p>
                        </div>
                        <div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-1">State</p>
                          <p className="font-medium">{stateName}</p>
                        </div>
                        <div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-1">District</p>
                          <p className="font-medium">{districtName}</p>
                        </div>
                        <div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-1">Panchayat</p>
                          <p className="font-medium">{panchayatName}</p>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-1">Status</p>
                            <span className={`text-xs px-2 py-1 rounded capitalize ${
                              survey.status?.toUpperCase() === "VERIFIED" ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" :
                              survey.status?.toUpperCase() === "SUBMITTED" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" :
                              survey.status?.toUpperCase() === "REJECTED" ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" :
                              "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
                            }`}>
                              {survey.status?.toLowerCase()}
                            </span>
                            {survey.submittedAt && (
                              <p className="text-xs text-neutral-500 mt-1">
                                Submitted: {new Date(survey.submittedAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              variant="secondary" 
                              onClick={() => setSelectedSurvey(survey)}
                            >
                              View Details
                            </Button>
                            {editable && (
                              <Button 
                                variant="secondary" 
                                onClick={() => {
                                  setEditingSurvey(survey);
                                  setActiveTab("create");
                                }}
                              >
                                Edit
                              </Button>
                            )}
                          </div>
                        </div>
                        {(survey.districtManagerComments || survey.projectManagerComments || survey.projectHeadComments) && (
                          <div className="mt-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded text-xs">
                            <p className="font-medium text-yellow-800 dark:text-yellow-200 mb-2">Comments Added - Survey is now editable</p>
                            {survey.districtManagerComments && (
                              <p className="text-yellow-700 dark:text-yellow-300"><strong>DM:</strong> {survey.districtManagerComments}</p>
                            )}
                            {survey.projectManagerComments && (
                              <p className="text-yellow-700 dark:text-yellow-300 mt-1"><strong>PM:</strong> {survey.projectManagerComments}</p>
                            )}
                            {survey.projectHeadComments && (
                              <p className="text-yellow-700 dark:text-yellow-300 mt-1"><strong>PH:</strong> {survey.projectHeadComments}</p>
                            )}
                          </div>
                        )}
                        {survey.status?.toUpperCase() === "REJECTED" && survey.rejectedBy && (
                          <div className="mt-3 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-xs text-red-800 dark:text-red-200">
                            <p className="font-medium">Rejected by: {survey.rejectedBy.firstName} {survey.rejectedBy.lastName} ({survey.rejectedBy.role?.name})</p>
                            {survey.rejectedAt && (
                              <p className="text-xs mt-1">Rejected on: {new Date(survey.rejectedAt).toLocaleString()}</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-neutral-600 dark:text-neutral-300">No surveys found.</p>
            )}
          </div>
        </div>
      )}

      {/* Survey Details Modal */}
      {selectedSurvey && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 text-sm shadow-2xl dark:bg-black border border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold">Survey Details</h3>
              <Button variant="ghost" onClick={() => setSelectedSurvey(null)}>
                Close
              </Button>
            </div>
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Unique ID</label>
                  <p className="text-sm font-medium">{selectedSurvey.master?.uniqueId || "N/A"}</p>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Status</label>
                  <p className="text-sm capitalize">{selectedSurvey.status?.toLowerCase()}</p>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">State</label>
                  <p className="text-sm">{selectedSurvey.surveyData?.stateName || selectedSurvey.master?.state?.name || "N/A"}</p>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">District</label>
                  <p className="text-sm">{selectedSurvey.surveyData?.districtName || selectedSurvey.master?.district?.name || "N/A"}</p>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Panchayat</label>
                  <p className="text-sm">{selectedSurvey.surveyData?.panchayatName || selectedSurvey.master?.gramPanchayat || "N/A"}</p>
                </div>
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Created</label>
                  <p className="text-sm">{new Date(selectedSurvey.createdAt).toLocaleString()}</p>
                </div>
              </div>
              {selectedSurvey.remarks && (
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Remarks</label>
                  <p className="text-sm mt-1">{selectedSurvey.remarks}</p>
                </div>
              )}
              {(selectedSurvey.districtManagerComments || selectedSurvey.projectManagerComments || selectedSurvey.projectHeadComments) && (
                <div>
                  <label className="text-xs text-neutral-600 dark:text-neutral-400">Comments</label>
                  <div className="mt-2 space-y-2">
                    {selectedSurvey.districtManagerComments && (
                      <p className="text-sm"><strong>DM:</strong> {selectedSurvey.districtManagerComments}</p>
                    )}
                    {selectedSurvey.projectManagerComments && (
                      <p className="text-sm"><strong>PM:</strong> {selectedSurvey.projectManagerComments}</p>
                    )}
                    {selectedSurvey.projectHeadComments && (
                      <p className="text-sm"><strong>PH:</strong> {selectedSurvey.projectHeadComments}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

