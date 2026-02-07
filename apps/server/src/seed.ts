import "reflect-metadata";
import * as bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { AppDataSource } from "./data-source";
import { Role } from "./roles/role.entity";
import { User } from "./users/user.entity";
import { RoleName } from "./common/enums/role.enum";
import { State } from "./states/state.entity";

async function seedSuperUser() {
  const username = (process.env.SEED_SUPER_USERNAME ?? "super.admin").trim();
  const password = process.env.SEED_SUPER_PASSWORD ?? "SuperAdmin123!";
  const firstName = process.env.SEED_SUPER_FIRST_NAME ?? "Super";
  const lastName = process.env.SEED_SUPER_LAST_NAME ?? "Admin";
  const email = process.env.SEED_SUPER_EMAIL ?? "super.admin@example.com";
  const phone = process.env.SEED_SUPER_PHONE ?? null;

  await AppDataSource.initialize();
  const roleRepository = AppDataSource.getRepository(Role);
  const userRepository = AppDataSource.getRepository(User);

  let role = await roleRepository.findOne({ where: { name: RoleName.SuperUser } });
  if (!role) {
    role = await roleRepository.save(
      roleRepository.create({
        name: RoleName.SuperUser,
        description: "System-level super admin with all access"
      })
    );
  }

  const existing = await userRepository
    .createQueryBuilder("user")
    .where("LOWER(user.username) = LOWER(:username)", { username })
    .getOne();
  if (existing) {
    console.log("Super admin already exists.");
    await AppDataSource.destroy();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await userRepository.save(
    userRepository.create({
      username,
      firstName,
      lastName,
      email,
      phone,
      passwordHash,
      roleId: role.id,
      isActive: true
    })
  );

  console.log("Super admin created.");
  await AppDataSource.destroy();
}

async function seedProjectHead() {
  const username = (process.env.SEED_USERNAME ?? "project.head").trim();
  const password = process.env.SEED_PASSWORD ?? "ChangeMe123!";
  const firstName = process.env.SEED_FIRST_NAME ?? "Project";
  const lastName = process.env.SEED_LAST_NAME ?? "Head";
  const email = process.env.SEED_EMAIL ?? "project.head@example.com";
  const phone = process.env.SEED_PHONE ?? null;
  const stateName = await promptStateName();

  await AppDataSource.initialize();
  const roleRepository = AppDataSource.getRepository(Role);
  const userRepository = AppDataSource.getRepository(User);
  const stateRepository = AppDataSource.getRepository(State);

  let role = await roleRepository.findOne({ where: { name: RoleName.ProjectHead } });
  if (!role) {
    role = await roleRepository.save(
      roleRepository.create({
        name: RoleName.ProjectHead,
        description: "State-level admin"
      })
    );
  }

  const existing = await userRepository.findOne({ where: { username } });
  if (existing) {
    console.log("Project Head already exists.");
    await AppDataSource.destroy();
    return;
  }

  const stateId = await resolveStateId(stateRepository, stateName);
  const passwordHash = await bcrypt.hash(password, 10);
  await userRepository.save(
    userRepository.create({
      username,
      firstName,
      lastName,
      email,
      phone,
      passwordHash,
      roleId: role.id,
      isActive: true,
      stateId
    })
  );

  console.log("Project Head created.");
  await AppDataSource.destroy();
}

seedSuperUser()
  .then(() => seedProjectHead())
  .catch((error) => {
  if (error?.code === "42501") {
    console.error(
      "Seed failed: insufficient database privileges. " +
        "Grant access to the roles/users tables or run with SEED_DB_* credentials."
    );
  }
  console.error("Seed failed", error);
  process.exit(1);
});

async function promptStateName(): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });
  try {
    while (true) {
      const answer = await rl.question("State name: ");
      const normalized = normalizeStateName(answer);
      if (normalized.length < 2) {
        console.log("State name must be at least 2 characters.");
        continue;
      }
      return normalized;
    }
  } finally {
    rl.close();
  }
}

function normalizeStateName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

async function resolveStateId(
  stateRepository: ReturnType<typeof AppDataSource.getRepository<State>>,
  stateName: string
): Promise<string | null> {
  const existing = await stateRepository.findOne({ where: { name: stateName } });
  if (existing) {
    return existing.id;
  }
  const code = stateName.replace(/\s+/g, "").slice(0, 10);
  if (code.length < 2) {
    throw new Error("State code is too short after normalization.");
  }
  const created = await stateRepository.save(
    stateRepository.create({ name: stateName, code })
  );
  return created.id;
}

