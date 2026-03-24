// Shopify Offsite Payment Extension
// Shopify redirects buyer here, we handle payment, redirect back

import { Router, Request, Response } from 'express';
import { processPayment } from '../paynkolay/client';
import { processWithFallback, isBankSideError } from '../fallback/engine';

export const shopifyRouter = Router();

// Step 1: Shopify sends buyer here to start payment
// Shopify POST docs: https://shopify.dev/docs/apps/payments/offsite-payment-apps
shopifyRouter.post('/payment/new', async (req: Request, res: Response) => {
  const {
    payment_id,
    gid,
    amount,
    currency,
    test,
    merchant_id,
    // Shopify also sends: customer info, billing address etc.
  } = req.body;

  // Store payment session in DB (TODO: replace with real DB)
  const session = {
    shopifyPaymentId: payment_id,
    shopifyGid: gid,
    amount: parseFloat(amount),
    currency,
    merchantId: merchant_id,
    test: test === 'true',
    createdAt: new Date(),
  };

  console.log('[Shopify] New payment session:', session);

  // Redirect buyer to our hosted payment page
  const paymentPageUrl = `${process.env.HOST_URL}/pay/${payment_id}`;
  res.redirect(303, paymentPageUrl);
});

// Step 2: Buyer submits card info on our hosted page
shopifyRouter.post('/payment/process/:paymentId', async (req: Request, res: Response) => {
  const { paymentId } = req.params;
  const { cardNumber, cardHolder, month, year, cvv, installment } = req.body;

  // TODO: fetch session from DB by paymentId
  const session = { amount: 1000, currency: 'TRY', merchantId: 'test' };

  const result = await processWithFallback(
    session.merchantId,
    async (provider) => {
      if (provider === 'paynkolay') {
        const payment = await processPayment({
          amount: session.amount * 100, // convert to kuruş
          clientRefCode: paymentId,
          successUrl: `${process.env.HOST_URL}/shopify/payment/success/${paymentId}`,
          failUrl: `${process.env.HOST_URL}/shopify/payment/fail/${paymentId}`,
          cardHolderName: cardHolder,
          cardNumber,
          month,
          year,
          cvv,
          installmentNo: parseInt(installment) || 1,
          use3D: true,
        });
        return { success: payment.success, transactionId: payment.transactionId, error: payment.errorMessage };
      }
      // TODO: add other bank handlers here as we integrate them
      return { success: false, error: 'Provider not yet integrated' };
    }
  );

  if (!result.success) {
    return res.redirect(`${process.env.HOST_URL}/pay/${paymentId}?error=${encodeURIComponent(result.errorMessage || 'Payment failed')}`);
  }

  res.redirect(`${process.env.HOST_URL}/shopify/payment/success/${paymentId}`);
});

// Step 3a: Payment success — notify Shopify
shopifyRouter.get('/payment/success/:paymentId', async (req: Request, res: Response) => {
  const { paymentId } = req.params;

  // Notify Shopify that payment succeeded
  await notifyShopify(paymentId, 'success');

  // Redirect buyer back to Shopify order confirmation
  // TODO: get shopify_redirect_url from session in DB
  res.redirect(`https://your-store.myshopify.com/thank-you`);
});

// Step 3b: Payment failed — notify Shopify
shopifyRouter.get('/payment/fail/:paymentId', async (req: Request, res: Response) => {
  const { paymentId } = req.params;
  await notifyShopify(paymentId, 'failure');
  res.redirect(`${process.env.HOST_URL}/pay/${paymentId}?error=Payment+failed`);
});

// Notify Shopify about payment outcome via their Payments Apps API
async function notifyShopify(paymentId: string, status: 'success' | 'failure') {
  // TODO: fetch shop domain and access token from DB
  const shopDomain = process.env.TEST_SHOP_DOMAIN;
  const accessToken = process.env.TEST_SHOP_TOKEN;

  const mutation = status === 'success'
    ? `mutation { paymentSessionResolve(id: "${paymentId}") { paymentSession { id state } } }`
    : `mutation { paymentSessionReject(id: "${paymentId}", reason: { code: PROCESSING_ERROR, merchantMessage: "Payment failed" }) { paymentSession { id state } } }`;

  await fetch(`https://${shopDomain}/admin/api/2024-01/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': accessToken!,
    },
    body: JSON.stringify({ query: mutation }),
  });
}
