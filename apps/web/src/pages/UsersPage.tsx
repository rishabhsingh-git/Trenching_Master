import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Seo } from "@/components/seo/Seo";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { IconPlus } from "@/components/ui/Icons";
import { listUsers, createUser, deleteUser, updateUser } from "@/api/users";
import { listStates } from "@/api/states";
import { listDistricts } from "@/api/districts";
import { listRoles } from "@/api/roles";
import { RoleName } from "@/types/roles";
import { CreateUserPayload, UserRecord } from "@/types/users";
import { useAuth } from "@/hooks/useAuth";

const CreateUserSchema = z
  .object({
    username: z.string().min(3, "Username is required"),
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    email: z.string().email("Email is invalid"),
    phone: z.string().optional(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    roleId: z.string().min(1, "Role is required"),
    stateId: z.string().optional(),
    districtId: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (!data.stateId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "State is required", path: ["stateId"] });
    }
  });

type CreateUserForm = z.infer<typeof CreateUserSchema>;

const formatRoleNameForDisplay = (name: string): string => {
  return name
    .split("_")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const toTitleCase = (value: string) =>
  value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [districtSearch, setDistrictSearch] = useState("");

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: listUsers
  });
  const statesQuery = useQuery({
    queryKey: ["states"],
    queryFn: listStates
  });
  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting }
  } = useForm<CreateUserForm>({
    resolver: zodResolver(CreateUserSchema),
    defaultValues: {
      username: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      password: "",
      roleId: "",
      stateId: "",
      districtId: ""
    }
  });

  const watchedStateId = watch("stateId");
  const watchedRoleId = watch("roleId");

  // Filter roles based on user permissions
  const availableRoles = useMemo(() => {
    if (!rolesQuery.data || !user?.role) return [];
    
    const allRoles = rolesQuery.data;
    
    // Filter based on actor's role
    switch (user.role) {
      case RoleName.SuperUser:
        // SuperUser can assign any role except SuperUser itself
        return allRoles.filter(r => r.name !== RoleName.SuperUser);
      case RoleName.ProjectHead:
        // ProjectHead can assign ProjectManager, DistrictManager, Supervisor
        return allRoles.filter(r => 
          [RoleName.ProjectManager, RoleName.DistrictManager, RoleName.Supervisor].includes(r.name as RoleName)
        );
      case RoleName.ProjectManager:
        // ProjectManager can assign DistrictManager, Supervisor
        return allRoles.filter(r => 
          [RoleName.DistrictManager, RoleName.Supervisor].includes(r.name as RoleName)
        );
      case RoleName.DistrictManager:
        // DistrictManager can assign Supervisor only
        return allRoles.filter(r => r.name === RoleName.Supervisor);
      default:
        return [];
    }
  }, [rolesQuery.data, user?.role]);

  useEffect(() => {
    if (availableRoles.length > 0 && (!watchedRoleId || !availableRoles.find(r => r.id === watchedRoleId))) {
      setValue("roleId", availableRoles[0].id);
    }
  }, [availableRoles, setValue, watchedRoleId]);

  useEffect(() => {
    if (user?.stateId) {
      setValue("stateId", user.stateId);
    }
    if (user?.districtId) {
      setValue("districtId", user.districtId);
    }
  }, [setValue, user?.districtId, user?.stateId]);

  useEffect(() => {
    if (!user?.districtId) {
      setValue("districtId", "");
      setDistrictSearch("");
    }
  }, [setValue, user?.districtId, watchedStateId]);

  const districtsQuery = useQuery({
    queryKey: ["districts", watchedStateId ?? "none"],
    queryFn: () => listDistricts(watchedStateId || undefined),
    enabled: Boolean(watchedStateId)
  });

  useEffect(() => {
    if (user?.districtId && districtsQuery.data) {
      const match = districtsQuery.data.find((district) => district.id === user.districtId);
      if (match) {
        setValue("districtId", match.id);
      }
    }
  }, [districtsQuery.data, setValue, user?.districtId]);

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => createUser(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      reset({
        username: "",
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        password: "",
        roleId: availableRoles[0]?.id ?? "",
        stateId: user?.stateId ?? "",
        districtId: user?.districtId ?? ""
      });
      setShowForm(false);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { isActive?: boolean } }) =>
      updateUser(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    }
  });

  const stateMap = useMemo(
    () => new Map(statesQuery.data?.map((state) => [state.id, state.name])),
    [statesQuery.data]
  );

  const districtMap = useMemo(
    () => new Map(districtsQuery.data?.map((district) => [district.id, district.name])),
    [districtsQuery.data]
  );

  const normalizeName = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

  const handleDistrictInput = (value: string) => {
    setDistrictSearch(value);
    const normalized = normalizeName(value);
    const match = districtsQuery.data?.find(
      (district) => normalizeName(district.name) === normalized
    );
    setValue("districtId", match?.id ?? "");
  };

  const onSubmit = async (data: CreateUserForm) => {
    const payload: CreateUserPayload = {
      username: data.username.trim(),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      email: data.email.trim(),
      phone: data.phone?.trim() || undefined,
      password: data.password,
      roleId: data.roleId,
      stateId: data.stateId,
      districtId: data.districtId
    };
    await createMutation.mutateAsync(payload);
  };

  const users = usersQuery.data ?? [];
  const activeCount = users.filter((item) => item.isActive).length;

  const canCreateUsers = roleOptions.length > 0;
  const isStateLocked = Boolean(user?.stateId) && user?.role !== RoleName.SuperUser;
  const isDistrictLocked = Boolean(user?.districtId);
  const districtDisabled = isDistrictLocked || !watchedStateId;

  const renderTableRow = (item: UserRecord) => {
    const stateLabel = item.state?.name ?? (item.stateId ? stateMap.get(item.stateId) : undefined) ?? "-";
    const districtLabel =
      item.district?.name ?? (item.districtId ? districtMap.get(item.districtId) : undefined) ?? "-";
    const roleName = item.role?.name ?? "Unknown";
    const roleLabel = roleName ? formatRoleNameForDisplay(roleName) : "Unknown";
    return (
      <tr key={item.id} className="border-t border-black/5 dark:border-white/10">
        <td className="px-4 py-3 text-sm font-medium">{item.firstName} {item.lastName}</td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">{item.username}</td>
        <td className="px-4 py-3 text-sm">{roleLabel}</td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
          {stateLabel === "-" ? "-" : toTitleCase(stateLabel)}
        </td>
        <td className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
          {districtLabel === "-" ? "-" : toTitleCase(districtLabel)}
        </td>
        <td className="px-4 py-3 text-sm">
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              item.isActive
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"
                : "bg-neutral-200 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-200"
            }`}
          >
            {item.isActive ? "Active" : "Inactive"}
          </span>
        </td>
        {user?.role === RoleName.SuperUser ? (
          <td className="px-4 py-3 text-sm">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  updateMutation.mutate({ id: item.id, payload: { isActive: !item.isActive } })
                }
              >
                {item.isActive ? "Deactivate" : "Activate"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (window.confirm(`Delete user ${item.username}?`)) {
                    deleteMutation.mutate(item.id);
                  }
                }}
              >
                Delete
              </Button>
            </div>
          </td>
        ) : null}
      </tr>
    );
  };

  return (
    <div className="space-y-6">
      <Seo title="Users" description="Manage Trenching Master users and access." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Users</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Create and manage Project Managers, District Managers, and Supervisors.
          </p>
          {!canCreateUsers ? (
            <p className="mt-1 text-xs text-neutral-500">
              You do not have permission to create users from this account.
            </p>
          ) : null}
        </div>
        <Button type="button" onClick={() => setShowForm((prev) => !prev)} disabled={!canCreateUsers}>
          <span className="inline-flex items-center gap-2">
            <IconPlus />
            {showForm ? "Close" : "Add user"}
          </span>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Total users</p>
          <p className="mt-2 text-3xl font-semibold">{users.length}</p>
        </div>
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Active</p>
          <p className="mt-2 text-3xl font-semibold">{activeCount}</p>
        </div>
        <div className="rounded-[24px] border border-black/10 bg-white p-5 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Scope</p>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
            {user?.role ? roleLabels[user.role] : "Unknown"} {user?.stateId ? "• State scoped" : "• All states"}
          </p>
        </div>
      </div>

      {showForm ? (
        <div className="rounded-[28px] border border-black/10 bg-white p-6 shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
          <h2 className="text-lg font-semibold">Add a new user</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Assign roles by state and district. Districts load after the state is selected.
          </p>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 grid gap-4 md:grid-cols-2">
            <TextInput label="Username" error={errors.username?.message} {...register("username")} />
            <TextInput label="Password" type="password" error={errors.password?.message} {...register("password")} />
            <TextInput label="First name" error={errors.firstName?.message} {...register("firstName")} />
            <TextInput label="Last name" error={errors.lastName?.message} {...register("lastName")} />
            <TextInput label="Email" type="email" error={errors.email?.message} {...register("email")} />
            <TextInput label="Phone (optional)" error={errors.phone?.message} {...register("phone")} />

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">Role</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white"
                {...register("roleId")}
              >
                <option value="">Select a role</option>
                {availableRoles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {formatRoleNameForDisplay(role.name)}
                  </option>
                ))}
              </select>
              {errors.roleId?.message ? (
                <p className="text-xs text-rose-500">{errors.roleId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">State</label>
              <select
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
                {...register("stateId")}
                disabled={isStateLocked}
              >
                <option value="">Select a state</option>
                {(isStateLocked
                  ? statesQuery.data?.filter((state) => state.id === user?.stateId)
                  : statesQuery.data
                )?.map((state) => (
                  <option key={state.id} value={state.id}>
                    {toTitleCase(state.name)}
                  </option>
                ))}
              </select>
              {errors.stateId?.message ? (
                <p className="text-xs text-rose-500">{errors.stateId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-black dark:text-white">District</label>
              <input
                list="districts-list"
                value={districtSearch}
                onChange={(event) => handleDistrictInput(event.target.value)}
                placeholder={districtDisabled ? "Select a state first" : "Search district"}
                disabled={districtDisabled}
                className="w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900"
              />
              <datalist id="districts-list">
                {districtsQuery.data?.map((district) => (
                  <option key={district.id} value={toTitleCase(district.name)} />
                ))}
              </datalist>
              <input type="hidden" {...register("districtId")} />
              {errors.districtId?.message ? (
                <p className="text-xs text-rose-500">{errors.districtId.message}</p>
              ) : null}
            </div>

            <div className="md:col-span-2 flex items-center justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Creating..." : "Create user"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="rounded-[28px] border border-black/10 bg-white shadow-[0_14px_30px_-26px_rgba(0,0,0,0.35)] dark:border-white/10 dark:bg-black/70">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold">Users table</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              {usersQuery.isLoading ? "Loading users..." : "Latest users in your scope"}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-t border-black/5 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500 dark:border-white/10 dark:bg-neutral-900/50 dark:text-neutral-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3">Status</th>
                {user?.role === RoleName.SuperUser ? <th className="px-4 py-3">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan={user?.role === RoleName.SuperUser ? 7 : 6}
                    className="px-4 py-6 text-center text-sm text-neutral-500"
                  >
                    No users found yet.
                  </td>
                </tr>
              ) : (
                users.map(renderTableRow)
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

