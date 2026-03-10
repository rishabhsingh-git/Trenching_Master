import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { RequestUser } from "../common/types/request-user";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET ?? "trenching-secret"
    });
  }

  validate(payload: any) {
    console.log("[JwtStrategy] Validating JWT payload:", {
      id: payload.id,
      username: payload.username,
      role: payload.role,
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
      allKeys: Object.keys(payload)
    });
    
    // Return payload with all fields including firstName, lastName, phone
    return {
      id: payload.id,
      username: payload.username,
      role: payload.role,
      stateId: payload.stateId ?? null,
      districtId: payload.districtId ?? null,
      firstName: payload.firstName ?? null,
      lastName: payload.lastName ?? null,
      phone: payload.phone ?? null,
    } as RequestUser;
  }
}

