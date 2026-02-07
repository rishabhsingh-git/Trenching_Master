import "reflect-metadata";
import { AppDataSource } from "./data-source";
import { State } from "./states/state.entity";

const DEFAULT_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry"
];

async function seedStates() {
  await AppDataSource.initialize();
  const stateRepository = AppDataSource.getRepository(State);
  const existing = await stateRepository.find();
  const existingNames = new Set(existing.map((state) => state.name));

  const toCreate = DEFAULT_STATES.map((name) => normalizeName(name)).filter(
    (name) => !existingNames.has(name)
  );

  if (toCreate.length === 0) {
    console.log("No new states to add.");
    await AppDataSource.destroy();
    return;
  }

  await stateRepository.save(
    toCreate.map((name) =>
      stateRepository.create({
        name,
        code: name.replace(/\s+/g, "").slice(0, 10)
      })
    )
  );

  console.log(`Added ${toCreate.length} states.`);
  await AppDataSource.destroy();
}

seedStates().catch((error) => {
  if (error?.code === "42501") {
    console.error(
      "Seed failed: insufficient database privileges. " +
        "Grant access to the states table or run with SEED_DB_* credentials."
    );
  }
  console.error("Seed failed", error);
  process.exit(1);
});

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

