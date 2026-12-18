export interface ProviderState {
  connected: boolean;
  statefulEvaluation: boolean;
  providerName: string;
  providerGenerators: string[] | undefined;
  features: string[];
}

/**
 * Create a new provider state.
 */
export const newProviderState = (): ProviderState => {
  return {
    connected: false,
    statefulEvaluation: false,
    providerName: 'unknown provider',
    providerGenerators: undefined,
    features: []
  };
};
