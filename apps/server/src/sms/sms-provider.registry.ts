import { Injectable } from "@nestjs/common";
import { ISmsProvider } from "./interfaces/sms-provider.interface";
import { SmsProvider } from "./sms-provider.enum";

@Injectable()
export class SmsProviderRegistry {
  private readonly providers = new Map<SmsProvider, ISmsProvider>();

  register(provider: ISmsProvider) {
    this.providers.set(provider.name, provider);
  }

  getProvider(name: SmsProvider): ISmsProvider | undefined {
    return this.providers.get(name);
  }

  getDefaultProvider(): ISmsProvider | undefined {
    // Return 2Factor as default for now
    return this.providers.get(SmsProvider.TwoFactor);
  }
}







