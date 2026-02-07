import "reflect-metadata";
import { NestFactory, Reflector } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { json, urlencoded } from "express";
import { DataSource } from "typeorm";
import * as bcrypt from "bcryptjs";
import { Role } from "./roles/role.entity";
import { User } from "./users/user.entity";
import { State } from "./states/state.entity";
import { RoleName } from "./common/enums/role.enum";
import { AppModule } from "./app.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(json({ limit: "50mb" }));
  app.use(urlencoded({ extended: true, limit: "50mb" }));
  const reflector = app.get(Reflector);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      forbidNonWhitelisted: true
    })
  );
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());
  app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
  const corsOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173,http://localhost:8080")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true
  });
  await app.init();

  const dataSource = app.get(DataSource);
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }
  const ensureRightOfWayExtrasColumn = async () => {
    const result = await dataSource.query(
      `select 1
       from information_schema.columns
       where table_name = 'right_of_way_masters'
         and column_name = 'extras'
       limit 1`
    );
    if (result.length === 0) {
      await dataSource.query(
        `alter table "right_of_way_masters"
         add column "extras" jsonb`
      );
      console.log('Added missing column right_of_way_masters.extras');
    }
  };
  try {
    await ensureRightOfWayExtrasColumn();
  } catch (error) {
    console.warn("Unable to verify right_of_way_masters.extras column", error);
  }
  const dbOptions = dataSource.options as {
    host?: string;
    port?: number;
    database?: string;
    username?: string;
  };
  console.log(
    `DB connected: ${dbOptions.host ?? "localhost"}:${dbOptions.port ?? 5432}/${
      dbOptions.database ?? "trenching_master"
    } as ${dbOptions.username ?? "postgres"}`
  );

  if (process.env.NODE_ENV !== "production") {
    const roleRepository = dataSource.getRepository(Role);
    const userRepository = dataSource.getRepository(User);
    const stateRepository = dataSource.getRepository(State);

    const ensureSeedUser = async (params: {
      roleName: RoleName;
      username: string;
      password: string;
      firstName: string;
      lastName: string;
      email: string;
      phone?: string | null;
      stateId?: string | null;
      description: string;
      label: string;
    }) => {
      const {
        roleName,
        username,
        password,
        firstName,
        lastName,
        email,
        phone,
        description,
        label
      } = params;
      let role = await roleRepository.findOne({ where: { name: roleName } });
      if (!role) {
        role = await roleRepository.save(
          roleRepository.create({
            name: roleName,
            description
          })
        );
      }

      const existing = await userRepository
        .createQueryBuilder("user")
        .where("LOWER(user.username) = LOWER(:username)", { username })
        .getOne();

      const passwordHash = await bcrypt.hash(password, 10);
      if (!existing) {
        await userRepository.save(
          userRepository.create({
            username,
            firstName,
            lastName,
            email,
          phone: phone ?? null,
            passwordHash,
            roleId: role.id,
          isActive: true,
          stateId: params.stateId ?? null
          })
        );
        console.log(`Seeded ${label}: ${username}`);
      } else if (process.env.SEED_FORCE_PASSWORD !== "false") {
        existing.passwordHash = passwordHash;
        existing.isActive = true;
        if (!existing.roleId) {
          existing.roleId = role.id;
        }
        await userRepository.save(existing);
        console.log(`Updated ${label} password: ${username}`);
      }
    };

    await ensureSeedUser({
      roleName: RoleName.SuperUser,
      username: (process.env.SEED_SUPER_USERNAME ?? "super.user").trim(),
      password: process.env.SEED_SUPER_PASSWORD ?? "SuperUser123!",
      firstName: process.env.SEED_SUPER_FIRST_NAME ?? "Super",
      lastName: process.env.SEED_SUPER_LAST_NAME ?? "User",
      email: process.env.SEED_SUPER_EMAIL ?? "super.user@example.com",
      phone: process.env.SEED_SUPER_PHONE ?? null,
      description: "System-level super admin with all access",
      label: "super admin"
    });

    const seedStateName = process.env.SEED_STATE_NAME?.trim();
    let seedStateId: string | null = null;
    if (seedStateName) {
      const normalized = seedStateName.trim().toLowerCase().replace(/\s+/g, " ");
      let state = await stateRepository.findOne({ where: { name: normalized } });
      if (!state) {
        const code = normalized.replace(/\s+/g, "").slice(0, 10);
        state = await stateRepository.save(stateRepository.create({ name: normalized, code }));
      }
      seedStateId = state.id;
    }

    await ensureSeedUser({
      roleName: RoleName.ProjectHead,
      username: (process.env.SEED_USERNAME ?? "Rishabh").trim(),
      password: process.env.SEED_PASSWORD ?? "RishabhHead",
      firstName: process.env.SEED_FIRST_NAME ?? "Rishabh",
      lastName: process.env.SEED_LAST_NAME ?? "Head",
      email: process.env.SEED_EMAIL ?? "rishabh@example.com",
      phone: process.env.SEED_PHONE ?? null,
      stateId: seedStateId,
      description: "State-level admin",
      label: "project head"
    });
  }

  const port = process.env.PORT ? Number(process.env.PORT) : 8080;
  await app.listen(port);
  console.log(`Server listening on port ${port}`);
}

bootstrap();

