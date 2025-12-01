/**
 * Express Server
 *
 * Main server that exposes:
 * - Health check endpoint (GET /)
 * - Stripe webhook endpoint (POST /webhook/stripe)
 */

import express, { Request, Response } from 'express';
import Stripe from 'stripe';
import dotenv from 'dotenv';
import { QuickBooksClient } from './quickbooksClient';
import { handleStripeWebhook } from './stripeWebhookHandler';
import { validateCoachMappings } from './coachMapping';

// Load environment variables
dotenv.config();

// Validate required environment variables
function validateEnv(): void {
  const required = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'QBO_CLIENT_ID',
    'QBO_CLIENT_SECRET',
    'QBO_REALM_ID',
    'QBO_REFRESH_TOKEN',
    'QBO_ENVIRONMENT',
    'QBO_CONTRACTORS_ACCOUNT_ID',
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach((key) => console.error(`   - ${key}`));
    console.error('\nPlease check your .env file against .env.example');
    process.exit(1);
  }

  console.log('✓ All required environment variables present');
}

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-11-20.acacia', // Use latest API version
});

// Initialize QuickBooks client
const qboClient = new QuickBooksClient({
  clientId: process.env.QBO_CLIENT_ID!,
  clientSecret: process.env.QBO_CLIENT_SECRET!,
  realmId: process.env.QBO_REALM_ID!,
  refreshToken: process.env.QBO_REFRESH_TOKEN!,
  environment: process.env.QBO_ENVIRONMENT as 'sandbox' | 'production',
});

/**
 * Health check endpoint
 */
app.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Stripe-QuickBooks Integration',
    timestamp: new Date().toISOString(),
  });
});

/**
 * Stripe webhook endpoint
 *
 * IMPORTANT: This endpoint needs raw body for signature verification,
 * so we use express.raw() middleware specifically for this route.
 */
app.post(
  '/webhook/stripe',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response) => {
    const sig = req.headers['stripe-signature'];

    if (!sig) {
      console.error('❌ Missing Stripe signature header');
      return res.status(400).send('Missing Stripe signature');
    }

    let event: Stripe.Event;

    try {
      // Verify webhook signature
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET!
      );
    } catch (err: any) {
      console.error('❌ Webhook signature verification failed:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
      // Process the webhook event
      await handleStripeWebhook(
        event,
        qboClient,
        process.env.QBO_CONTRACTORS_ACCOUNT_ID!
      );

      // Return 200 OK to Stripe to acknowledge receipt
      res.json({ received: true });
    } catch (error: any) {
      console.error('❌ Error processing webhook:', error.message);

      // Still return 200 to Stripe to prevent retries for unrecoverable errors
      // (like missing coach mapping - retrying won't help)
      // For transient errors (network issues with QBO), you might want to return 500
      // to trigger Stripe's retry mechanism, but be careful about duplicate processing

      if (error.message.includes('No QuickBooks vendor found')) {
        // Configuration error - don't retry
        res.json({ received: true, error: 'Configuration error - coach not mapped' });
      } else {
        // Potential transient error - let Stripe retry
        res.status(500).json({ error: 'Processing failed - will retry' });
      }
    }
  }
);

/**
 * Startup function
 */
async function start() {
  console.log('\n╔════════════════════════════════════════════════════╗');
  console.log('║   Stripe → QuickBooks Integration Server         ║');
  console.log('╚════════════════════════════════════════════════════╝\n');

  // 1. Validate environment
  validateEnv();

  // 2. Validate coach mappings
  if (!validateCoachMappings()) {
    console.error('\n❌ Coach mapping validation failed. Fix coaches.json and restart.');
    process.exit(1);
  }

  // 3. Test QuickBooks connection
  const qboConnected = await qboClient.testConnection();
  if (!qboConnected) {
    console.error('\n❌ QuickBooks connection failed. Check your QBO credentials in .env');
    console.error('   Make sure you have a valid refresh token and the correct realm ID.');
    process.exit(1);
  }

  // 4. Start server
  app.listen(PORT, () => {
    console.log('\n✅ Server started successfully!');
    console.log(`\n📍 Server running on port ${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/`);
    console.log(`   Webhook URL: http://localhost:${PORT}/webhook/stripe`);
    console.log('\n💡 Next steps:');
    console.log('   1. Use a tool like ngrok to expose this server to the internet');
    console.log('   2. Configure the webhook URL in your Stripe Dashboard');
    console.log('   3. Subscribe to the "transfer.created" event');
    console.log('\n👀 Watching for Stripe webhooks...\n');
  });
}

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start the server
start().catch((error) => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});
