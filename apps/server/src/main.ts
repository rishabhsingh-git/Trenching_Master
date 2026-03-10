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
  
  // Configure CORS BEFORE app.init() to ensure it's applied to all requests including preflight
  const corsOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173,http://localhost:8080")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    exposedHeaders: ['Content-Type', 'Authorization'],
    preflightContinue: false,
    optionsSuccessStatus: 204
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

      const passwordHash = await bcrypt.hash(password, 10);
      
      // Check for existing users including soft-deleted ones (to handle unique constraint)
      // Check by username first (username is always unique), then by email if provided
      let existing = await userRepository
        .createQueryBuilder("user")
        .withDeleted() // Include soft-deleted users
        .where("LOWER(user.username) = LOWER(:username)", { username })
        .getOne();
      
      // If not found by username and email is provided, check by email
      if (!existing && email) {
        existing = await userRepository
          .createQueryBuilder("user")
          .withDeleted() // Include soft-deleted users
          .where("user.email IS NOT NULL AND LOWER(user.email) = LOWER(:email)", { email })
          .getOne();
      }
      
      // If user exists (including soft-deleted), restore and update it
      if (existing) {
        if (existing.deletedAt) {
          // Restore soft-deleted user
          existing.deletedAt = null;
        }
        existing.passwordHash = passwordHash;
        existing.isActive = true;
        existing.firstName = firstName;
        existing.lastName = lastName;
        if (email) existing.email = email;
        if (phone) existing.phone = phone;
        // Ensure SuperUser is always approved
        if (roleName === RoleName.SuperUser) {
          existing.isApproved = true;
          existing.approvedAt = new Date();
        }
        if (!existing.roleId) {
          existing.roleId = role.id;
        }
        if (params.stateId && !existing.stateId) {
          existing.stateId = params.stateId;
        }
        await userRepository.save(existing);
        console.log(`Updated ${label}: ${username}`);
      } else {
        // Create new user - use try-catch to handle any duplicate key errors
        try {
          const newUser = userRepository.create({
            username,
            firstName,
            lastName,
            email,
            phone: phone ?? null,
            passwordHash,
            roleId: role.id,
            isActive: true,
            isApproved: roleName === RoleName.SuperUser ? true : false, // SuperUser is always approved
            approvedAt: roleName === RoleName.SuperUser ? new Date() : undefined,
            stateId: params.stateId ?? null
          });
          
          await userRepository.save(newUser);
          console.log(`Seeded ${label}: ${username}`);
        } catch (error: any) {
          // Handle duplicate key errors gracefully (race condition or missed existing user)
          if (error?.code === "23505" || error?.message?.includes("duplicate key")) {
            console.log(`User ${label} (${username}) already exists (duplicate key), attempting to find and update...`);
            
            // Try to find the existing user one more time (might have been created between checks)
            const existingUser = await userRepository
              .createQueryBuilder("user")
              .withDeleted()
              .where("LOWER(user.username) = LOWER(:username)", { username })
              .getOne();
            
            if (existingUser) {
              // Restore if soft-deleted
              if (existingUser.deletedAt) {
                existingUser.deletedAt = null;
              }
              // Update user
              existingUser.passwordHash = passwordHash;
              existingUser.isActive = true;
              existingUser.firstName = firstName;
              existingUser.lastName = lastName;
              if (email) existingUser.email = email;
              if (phone) existingUser.phone = phone;
              if (roleName === RoleName.SuperUser) {
                existingUser.isApproved = true;
                existingUser.approvedAt = new Date();
              }
              if (!existingUser.roleId) {
                existingUser.roleId = role.id;
              }
              if (params.stateId && !existingUser.stateId) {
                existingUser.stateId = params.stateId;
              }
              await userRepository.save(existingUser);
              console.log(`Updated ${label}: ${username}`);
            } else {
              // User exists in DB but query can't find it - log and continue
              console.log(`Warning: User ${label} (${username}) exists in database but could not be retrieved. Skipping.`);
            }
          } else {
            // Log non-duplicate-key errors but don't crash the app
            console.error(`Error creating user ${label} (${username}):`, error?.message || error);
            // Don't re-throw - allow app to continue starting
          }
        }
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

    // Project Head seed removed - only SuperAdmin is seeded automatically
    // Project Head and other users should be created manually through the UI
  }

  const port = process.env.PORT ? Number(process.env.PORT) : 8080;
  await app.listen(port);
  console.log(`Server listening on port ${port}`);
}

bootstrap();

