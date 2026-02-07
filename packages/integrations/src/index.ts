export type IntegrationResult<T> = {
  ok: boolean;
  data?: T;
  error?: string;
};

export interface ServiceIntegration<TInput, TOutput> {
  name: string;
  execute(input: TInput): Promise<IntegrationResult<TOutput>>;
}

