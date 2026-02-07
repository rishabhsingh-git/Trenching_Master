import "reflect-metadata";
import { AppDataSource } from "./data-source";
import { District } from "./districts/district.entity";
import { State } from "./states/state.entity";
import { getAllStatesWithDistricts } from "india-states-districts";

type StateDistrictEntry = {
  state: string;
  districts: string[];
};

async function seedDistricts() {
  const data: StateDistrictEntry[] = getAllStatesWithDistricts().map((entry: {
    name: string;
    districts: string[];
  }) => ({
    state: entry.name,
    districts: entry.districts
  }));
  if (data.length === 0) {
    console.error("No districts found in dataset.");
    process.exit(1);
  }

  await AppDataSource.initialize();
  const stateRepository = AppDataSource.getRepository(State);
  const districtRepository = AppDataSource.getRepository(District);

  const existingStates = await stateRepository.find();
  const stateByName = new Map(existingStates.map((state) => [state.name, state]));

  let totalCreated = 0;
  for (const entry of data) {
    if (entry.districts.length === 0) {
      continue;
    }
    const normalizedStateName = normalizeName(entry.state);
    let state = stateByName.get(normalizedStateName);
    if (!state) {
      const code = normalizedStateName.replace(/\s+/g, "").slice(0, 10);
      state = await stateRepository.save(
        stateRepository.create({ name: normalizedStateName, code })
      );
      stateByName.set(normalizedStateName, state);
    }

    const existing = await districtRepository.find({ where: { stateId: state.id } });
    const existingNames = new Set(existing.map((district) => district.name));
    const toCreate = entry.districts
      .map((district: string) => normalizeName(district))
      .filter(Boolean)
      .filter((name: string) => !existingNames.has(name));

    if (toCreate.length === 0) {
      continue;
    }

    await districtRepository.save(
      toCreate.map((name: string) =>
        districtRepository.create({
          name,
          stateId: state.id
        })
      )
    );
    totalCreated += toCreate.length;
  }

  console.log(`Added ${totalCreated} districts across ${data.length} states.`);
  await AppDataSource.destroy();
}

seedDistricts().catch((error) => {
  if (error?.code === "42501") {
    console.error(
      "Seed failed: insufficient database privileges. " +
        "Grant access to the districts table or run with SEED_DB_* credentials."
    );
  }
  console.error("Seed failed", error);
  process.exit(1);
});

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

