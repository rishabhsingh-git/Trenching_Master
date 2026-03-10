import "reflect-metadata";
import * as bcrypt from "bcryptjs";
import { AppDataSource } from "./data-source";
import { Role } from "./roles/role.entity";
import { User } from "./users/user.entity";
import { RoleName } from "./common/enums/role.enum";

async function seedSuperAdmin() {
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
    .leftJoinAndSelect("user.role", "role")
    .where("LOWER(user.username) = LOWER(:username)", { username })
    .getOne();
  if (existing) {
    // Update existing SuperAdmin to ensure it's approved and active
    if (existing.role?.name === RoleName.SuperUser) {
      existing.isActive = true;
      existing.isApproved = true;
      existing.approvedAt = new Date();
      await userRepository.save(existing);
      console.log("Super admin updated - set to approved and active.");
    } else {
      console.log("User with this username exists but is not SuperAdmin.");
    }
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
      isActive: true,
      isApproved: true, // SuperAdmin is always approved
      approvedAt: new Date()
    })
  );

  console.log("Super admin created.");
  await AppDataSource.destroy();
}

seedSuperAdmin().catch((error) => {
  if (error?.code === "42501") {
    console.error(
      "Seed failed: insufficient database privileges. " +
        "Grant access to the roles/users tables or run with SEED_DB_* credentials."
    );
  }
  console.error("Seed failed", error);
  process.exit(1);
});

