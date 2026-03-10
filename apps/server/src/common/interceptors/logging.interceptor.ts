import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor
} from "@nestjs/common";
import { Observable, tap } from "rxjs";

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("HTTP");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const method = request.method;
    const url = request.url;
    const startedAt = Date.now();
    
    // Log PATCH requests for survey updates
    if (method === "PATCH" && url?.includes("/surveys/panchayat-pop/")) {
      console.log("[LoggingInterceptor] ========== PATCH REQUEST INTERCEPTED ==========");
      console.log("[LoggingInterceptor] URL:", url);
      console.log("[LoggingInterceptor] Method:", method);
      console.log("[LoggingInterceptor] Body:", JSON.stringify(request.body, null, 2));
      console.log("[LoggingInterceptor] User:", request.user ? { id: request.user.id, role: request.user.role } : "NO USER");
    }

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - startedAt;
        this.logger.log(`${method} ${url} ${duration}ms`);
        if (method === "PATCH" && url?.includes("/surveys/panchayat-pop/")) {
          console.log("[LoggingInterceptor] PATCH request completed in", duration, "ms");
        }
      }),
      tap({
        error: (error) => {
          if (request.method === "PATCH" && request.url?.includes("/surveys/panchayat-pop/")) {
            console.error("[LoggingInterceptor] ⚠️ ERROR in PATCH request:", error);
            console.error("[LoggingInterceptor] Error message:", error?.message);
            console.error("[LoggingInterceptor] Error stack:", error?.stack);
          }
        }
      })
    );
  }
}

