// Paynkolay API Client
// Docs: https://paynkolay.com.tr/entegrasyon/en/

const TEST_BASE_URL = 'https://paynkolaytest.nkolayislem.com.tr';
const PROD_BASE_URL = 'https://paynkolay.nkolayislem.com.tr';

// Test credentials from Paynkolay docs (replace with real ones from your panel)
const TEST_SX = process.env.PAYNKOLAY_SX || '118591467|bScbGDYCtPf7SS1N6PQ6/+58rFhW1WpsWINqvkJFaJlu6bMH2tgPKDQtjeA5vClpzJP24uA0vx7OX53cP3SgUspa4EvYix+1C3aXe++8glUvu9Oyyj3v300p5NP7ro/9K57Zcw==';

const BASE_URL = process.env.NODE_ENV === 'production' ? PROD_BASE_URL : TEST_BASE_URL;

export interface PaymentRequest {
  amount: number;           // In kuruş (100 = 1 TRY)
  clientRefCode: string;    // Your unique order ID
  successUrl: string;
  failUrl: string;
  cardHolderName: string;
  cardNumber: string;
  month: string;            // MM
  year: string;             // YY
  cvv: string;
  installmentNo: number;    // 1 = single payment
  use3D: boolean;
  currency?: string;        // Default: TRY
}

export interface PaymentResponse {
  success: boolean;
  transactionId?: string;
  errorCode?: string;
  errorMessage?: string;
  redirectHtml?: string;    // For 3D secure redirect
}

export interface InstallmentRequest {
  amount: number;
  cardNumber: string;       // First 8 digits (BIN) is enough
}

// Calculate hash for payment security
function calculateHash(params: Record<string, string>, secretKey: string): string {
  const crypto = require('crypto');
  const hashStr = Object.values(params).join('') + secretKey;
  return crypto.createHash('sha256').update(hashStr).digest('base64');
}

// Get installment options for a card
export async function getInstallments(req: InstallmentRequest) {
  const formData = new URLSearchParams();
  formData.append('sx', TEST_SX);
  formData.append('amount', req.amount.toString());
  formData.append('cardNumber', req.cardNumber);
  formData.append('hosturl', process.env.HOST_URL || 'https://yourdomain.com');
  formData.append('iscardvalid', 'false'); // BIN only check

  const response = await fetch(`${BASE_URL}/Vpos/Payment/PaymentInstallments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formData,
  });

  return await response.json();
}

// Process a payment
export async function processPayment(req: PaymentRequest): Promise<PaymentResponse> {
  try {
    const rnd = Math.random().toString(36).substring(2);

    const formData = new URLSearchParams();
    formData.append('sx', TEST_SX);
    formData.append('clientRefCode', req.clientRefCode);
    formData.append('successUrl', req.successUrl);
    formData.append('failUrl', req.failUrl);
    formData.append('amount', req.amount.toString());
    formData.append('installmentNo', req.installmentNo.toString());
    formData.append('cardHolderName', req.cardHolderName);
    formData.append('month', req.month);
    formData.append('year', req.year);
    formData.append('cvv', req.cvv);
    formData.append('cardNumber', req.cardNumber);
    formData.append('use3D', req.use3D.toString());
    formData.append('transactionType', 'Auth');
    formData.append('rnd', rnd);
    formData.append('environment', process.env.NODE_ENV === 'production' ? 'PROD' : 'TEST');
    formData.append('currencyNumber', '949'); // 949 = TRY

    const response = await fetch(`${BASE_URL}/Vpos/v1/Payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData,
    });

    const result = (await response.json()) as any;

    // 3D secure flow — returns HTML form to redirect user
    if (req.use3D && result.BANK_REQUEST_MESSAGE) {
      return {
        success: true,
        redirectHtml: result.BANK_REQUEST_MESSAGE,
      };
    }

    // Direct payment result
    if (result.RESULT === 'SUCCESS') {
      return {
        success: true,
        transactionId: result.TRANSACTION_ID,
      };
    }

    return {
      success: false,
      errorCode: result.ERROR_CODE,
      errorMessage: result.ERROR_MESSAGE,
    };

  } catch (error) {
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
