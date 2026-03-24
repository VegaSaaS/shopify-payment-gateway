// Fallback Engine
// This is our core differentiator — if one bank fails, we try the next one
// Just like Craftgate's main "feature" but we own it

export type BankProvider = 'paynkolay' | 'garanti' | 'halkbank' | 'isbank';

interface ProviderConfig {
  name: BankProvider;
  enabled: boolean;
  priority: number; // Lower = try first
}

// Merchant's active providers — stored in DB, this is the default
const DEFAULT_PROVIDERS: ProviderConfig[] = [
  { name: 'paynkolay', enabled: true, priority: 1 },
  { name: 'garanti',   enabled: false, priority: 2 }, // will enable when integrated
  { name: 'halkbank',  enabled: false, priority: 3 },
  { name: 'isbank',    enabled: false, priority: 4 },
];

export interface FallbackResult {
  success: boolean;
  provider: BankProvider;
  transactionId?: string;
  errorMessage?: string;
  attemptCount: number;
  fallbackUsed: boolean;
}

type PaymentHandler = (provider: BankProvider) => Promise<{ success: boolean; transactionId?: string; error?: string }>;

// Core fallback logic — try providers in priority order
export async function processWithFallback(
  merchantId: string,
  paymentHandler: PaymentHandler,
  providers: ProviderConfig[] = DEFAULT_PROVIDERS
): Promise<FallbackResult> {

  const activeProviders = providers
    .filter(p => p.enabled)
    .sort((a, b) => a.priority - b.priority);

  if (activeProviders.length === 0) {
    return { success: false, provider: 'paynkolay', errorMessage: 'No active providers', attemptCount: 0, fallbackUsed: false };
  }

  let attemptCount = 0;
  let lastError = '';

  for (const provider of activeProviders) {
    attemptCount++;
    console.log(`[Fallback] Attempting payment via ${provider.name} (attempt ${attemptCount})`);

    try {
      const result = await paymentHandler(provider.name);

      if (result.success) {
        const fallbackUsed = attemptCount > 1;
        if (fallbackUsed) {
          console.log(`[Fallback] SUCCESS via ${provider.name} after ${attemptCount} attempts`);
          // TODO: Log fallback event to DB for merchant dashboard stats
        }
        return {
          success: true,
          provider: provider.name,
          transactionId: result.transactionId,
          attemptCount,
          fallbackUsed,
        };
      }

      lastError = result.error || 'Unknown error';
      console.log(`[Fallback] ${provider.name} failed: ${lastError}, trying next...`);

    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Exception';
      console.error(`[Fallback] ${provider.name} threw exception:`, lastError);
    }
  }

  // All providers failed
  return {
    success: false,
    provider: activeProviders[activeProviders.length - 1].name,
    errorMessage: `All providers failed. Last error: ${lastError}`,
    attemptCount,
    fallbackUsed: attemptCount > 1,
  };
}

// Future: detect bank-side errors vs card errors
// Bank error = try fallback | Card error = don't retry (insufficient funds etc.)
export function isBankSideError(errorCode: string): boolean {
  const bankErrors = ['TIMEOUT', 'CONNECTION_ERROR', 'BANK_UNAVAILABLE', 'NETWORK_ERROR'];
  const cardErrors = ['INSUFFICIENT_FUNDS', 'INVALID_CARD', 'EXPIRED_CARD', 'WRONG_CVV'];
  if (cardErrors.includes(errorCode)) return false;
  if (bankErrors.includes(errorCode)) return true;
  return true; // Default: assume bank error and try fallback
}
