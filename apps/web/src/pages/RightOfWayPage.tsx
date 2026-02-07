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
import { listRightOfWayMaster } from "@/api/masterData";
import {
  listRightOfWaySurveys,
  createRightOfWaySurvey,
  updateRightOfWaySurvey,
  deleteRightOfWaySurvey,
  verifyRightOfWaySurvey,
  rejectRightOfWaySurvey,
  type RightOfWaySurvey,
  type CreateRightOfWaySurveyDto,
  type UpdateRightOfWaySurveyDto
} from "@/api/surveys";

export default function RightOfWayPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editingSurvey, setEditingSurvey] = useState<RightOfWaySurvey | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [stateId, setStateId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [spanId, setSpanId] = useState<string>("");
  const [trenchId, setTrenchId] = useState<string>("");
  const [fromGpName, setFromGpName] = useState<string>("");
  const [toGpName, setToGpName] = useState<string>("");

  // Form data
  const [formData, setFormData] = useState<Partial<CreateRightOfWaySurveyDto>>({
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

  // Get master data for dropdowns
  const masterDataQuery = useQuery({
    queryKey: ["right-of-way-master", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listRightOfWayMaster(effectiveStateId, districtId || undefined),
    enabled: Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("Error loading master data:", error);
    }
  });

  // Get unique values from master data
  const uniqueSpanIds = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const spans = new Set(masterDataQuery.data.map(row => row.spanId).filter(Boolean));
    return Array.from(spans).sort();
  }, [masterDataQuery.data]);

  const uniqueTrenchIds = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const trenches = new Set(masterDataQuery.data.map(row => row.trenchId).filter(Boolean));
    return Array.from(trenches).sort();
  }, [masterDataQuery.data]);

  const uniqueFromGpNames = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const gps = new Set(masterDataQuery.data.map(row => row.fromGpName).filter(Boolean));
    return Array.from(gps).sort();
  }, [masterDataQuery.data]);

  const uniqueToGpNames = useMemo(() => {
    if (!masterDataQuery.data) return [];
    const gps = new Set(masterDataQuery.data.map(row => row.toGpName).filter(Boolean));
    return Array.from(gps).sort();
  }, [masterDataQuery.data]);

  const surveysQuery = useQuery({
    queryKey: ["right-of-way-surveys", effectiveStateId ?? "none", districtId ?? "all"],
    queryFn: () => listRightOfWaySurveys(effectiveStateId || undefined, districtId || undefined),
    enabled: Boolean(effectiveStateId),
    retry: 1,
    onError: (error) => {
      console.error("Error loading surveys:", error);
    }
  });

  const createMutation = useMutation({
    mutationFn: createRightOfWaySurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      resetForm();
      setToast({ message: "Survey created successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to create survey. Please try again.", tone: "error" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateRightOfWaySurveyDto }) =>
      updateRightOfWaySurvey(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      setEditingSurvey(null);
      resetForm();
      setToast({ message: "Survey updated successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to update survey. Please try again.", tone: "error" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRightOfWaySurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      setToast({ message: "Survey deleted successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to delete survey. Please try again.", tone: "error" });
    }
  });

  const verifyMutation = useMutation({
    mutationFn: verifyRightOfWaySurvey,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["right-of-way-surveys"] });
      setToast({ message: "Survey verified successfully.", tone: "success" });
    },
    onError: () => {
      setToast({ message: "Failed to verify survey. Please try again.", tone: "error" });
    }
  });

  const resetForm = () => {
    setStateId("");
    setDistrictId("");
    setSpanId("");
    setTrenchId("");
    setFromGpName("");
    setToGpName("");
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
        row.spanId === spanId &&
        row.trenchId === trenchId &&
        row.fromGpName === fromGpName &&
        row.toGpName === toGpName
    );

    if (!masterRecord) {
      setToast({ message: "No matching master data found. Please check your selections.", tone: "error" });
      return;
    }

    const surveyData = {
      stateId: effectiveStateId,
      districtId,
      spanId,
      trenchId,
      fromGpName,
      toGpName,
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
        setSpanId(editingSurvey.surveyData.spanId || "");
        setTrenchId(editingSurvey.surveyData.trenchId || "");
        setFromGpName(editingSurvey.surveyData.fromGpName || "");
        setToGpName(editingSurvey.surveyData.toGpName || "");
      }
    }
  }, [editingSurvey]);

  return (
    <div className="space-y-6">
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <Seo title="Right of Way" description="Right of Way survey workflows." />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Right of Way Surveys</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Manage ROW survey submissions, verification, and status tracking.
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
                    setSpanId("");
                    setTrenchId("");
                    setFromGpName("");
                    setToGpName("");
                  }}
                  disabled={isStateLocked}
                >
                  <option value="">Select a state</option>
                  {statesQuery.data?.map((state) => (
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
                  onChange={(e) => {
                    setDistrictId(e.target.value);
                    setSpanId("");
                    setTrenchId("");
                    setFromGpName("");
                    setToGpName("");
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
                <label className="text-sm font-medium text-black dark:text-white">Span_ID</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={spanId}
                  onChange={(e) => setSpanId(e.target.value)}
                  disabled={!districtId}
                >
                  <option value="">Select Span ID</option>
                  {uniqueSpanIds.map((span) => (
                    <option key={span} value={span}>
                      {span}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">Trunch-ID</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={trenchId}
                  onChange={(e) => setTrenchId(e.target.value)}
                  disabled={!districtId}
                >
                  <option value="">Select Trench ID</option>
                  {uniqueTrenchIds.map((trench) => (
                    <option key={trench} value={trench}>
                      {trench}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">From GP Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={fromGpName}
                  onChange={(e) => setFromGpName(e.target.value)}
                  disabled={!districtId}
                >
                  <option value="">Select From GP</option>
                  {uniqueFromGpNames.map((gp) => (
                    <option key={gp} value={gp}>
                      {gp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-black dark:text-white">To GP Name</label>
                <select
                  className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                  value={toGpName}
                  onChange={(e) => setToGpName(e.target.value)}
                  disabled={!districtId}
                >
                  <option value="">Select To GP</option>
                  {uniqueToGpNames.map((gp) => (
                    <option key={gp} value={gp}>
                      {gp}
                    </option>
                  ))}
                </select>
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

            {/* Area Fields (in Metre) */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Area Measurements (in Metre)</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="Hilly Area (Metre)"
                  value={formData.surveyData?.hillyArea || ""}
                  onChange={(e) => handleTextChange("surveyData.hillyArea", e.target.value)}
                />
                <TextInput
                  label="Ghat Area (Metre)"
                  value={formData.surveyData?.ghatArea || ""}
                  onChange={(e) => handleTextChange("surveyData.ghatArea", e.target.value)}
                />
                <TextInput
                  label="Forest Area (Metre)"
                  value={formData.surveyData?.forestArea || ""}
                  onChange={(e) => handleTextChange("surveyData.forestArea", e.target.value)}
                />
                <TextInput
                  label="Plain Area (Metre)"
                  value={formData.surveyData?.plainArea || ""}
                  onChange={(e) => handleTextChange("surveyData.plainArea", e.target.value)}
                />
                <TextInput
                  label="River Crossing (Metre)"
                  value={formData.surveyData?.riverCrossing || ""}
                  onChange={(e) => handleTextChange("surveyData.riverCrossing", e.target.value)}
                />
                <TextInput
                  label="Culvert (Metre)"
                  value={formData.surveyData?.culvert || ""}
                  onChange={(e) => handleTextChange("surveyData.culvert", e.target.value)}
                />
                <TextInput
                  label="Level Crossing (Metre)"
                  value={formData.surveyData?.levelCrossing || ""}
                  onChange={(e) => handleTextChange("surveyData.levelCrossing", e.target.value)}
                />
                <TextInput
                  label="Road Cross (Metre)"
                  value={formData.surveyData?.roadCross || ""}
                  onChange={(e) => handleTextChange("surveyData.roadCross", e.target.value)}
                />
                <TextInput
                  label="Built up Area (Metre)"
                  value={formData.surveyData?.builtUpArea || ""}
                  onChange={(e) => handleTextChange("surveyData.builtUpArea", e.target.value)}
                />
              </div>
            </div>

            {/* Other Fields */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Other Details</h3>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <TextInput
                  label="Service Provider Cable"
                  value={formData.surveyData?.serviceProviderCable || ""}
                  onChange={(e) => handleTextChange("surveyData.serviceProviderCable", e.target.value)}
                />
                <TextInput
                  label="Sewage"
                  value={formData.surveyData?.sewage || ""}
                  onChange={(e) => handleTextChange("surveyData.sewage", e.target.value)}
                />
                <TextInput
                  label="Road Expansion"
                  value={formData.surveyData?.roadExpansion || ""}
                  onChange={(e) => handleTextChange("surveyData.roadExpansion", e.target.value)}
                />
                <TextInput
                  label="Water Pipe Laying"
                  value={formData.surveyData?.waterPipeLaying || ""}
                  onChange={(e) => handleTextChange("surveyData.waterPipeLaying", e.target.value)}
                />
                <TextInput
                  label="Drainage"
                  value={formData.surveyData?.drainage || ""}
                  onChange={(e) => handleTextChange("surveyData.drainage", e.target.value)}
                />
                <TextInput
                  label="Other"
                  value={formData.surveyData?.other || ""}
                  onChange={(e) => handleTextChange("surveyData.other", e.target.value)}
                />
              </div>
            </div>

            {/* Sign Off Toggles */}
            <div className="border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-base font-semibold mb-4">Sign Off</h3>
              <div className="grid gap-4 md:grid-cols-3">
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
