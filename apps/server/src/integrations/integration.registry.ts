import { Injectable } from "@nestjs/common";
import { ServiceIntegration } from "@trenching/integrations";

@Injectable()
export class IntegrationRegistry {
  private readonly integrations = new Map<string, ServiceIntegration<unknown, unknown>>();

  register<TInput, TOutput>(integration: ServiceIntegration<TInput, TOutput>) {
    this.integrations.set(integration.name, integration);
  }

  get<TInput, TOutput>(name: string) {
    return this.integrations.get(name) as
      | ServiceIntegration<TInput, TOutput>
      | undefined;
  }
}

