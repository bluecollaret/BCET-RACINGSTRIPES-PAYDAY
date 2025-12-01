/**
 * Stripe Webhook Handler
 *
 * Processes Stripe webhook events, specifically transfer.created events
 * that represent money moving from the platform to coach connected accounts.
 */

import Stripe from 'stripe';
import { NormalizedTransfer } from './types';
import { QuickBooksClient } from './quickbooksClient';
import { getQuickBooksVendorId } from './coachMapping';
import { isEventProcessed, markEventAsProcessed } from './idempotency';

/**
 * Extracts normalized transfer data from a Stripe transfer.created event
 */
function extractTransferData(event: Stripe.Event): NormalizedTransfer | null {
  try {
    const transfer = event.data.object as Stripe.Transfer;

    // Ensure this is a transfer to a connected account (not a bank account or card)
    if (typeof transfer.destination !== 'string' || !transfer.destination.startsWith('acct_')) {
      console.warn(`⚠️  Transfer ${transfer.id} destination is not a connected account. Skipping.`);
      return null;
    }

    return {
      coachStripeAccountId: transfer.destination,
      amount: transfer.amount, // Amount in cents
      currency: transfer.currency,
      stripeTransferId: transfer.id,
      stripeEventId: event.id,
      occurredAt: transfer.created,
      eventType: event.type,
    };
  } catch (error) {
    console.error('❌ Error extracting transfer data:', error);
    return null;
  }
}

/**
 * Processes a normalized transfer by creating a QuickBooks expense
 */
async function processTransfer(
  transfer: NormalizedTransfer,
  qboClient: QuickBooksClient,
  contractorsAccountId: string
): Promise<void> {
  try {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`📦 Processing transfer: ${transfer.stripeTransferId}`);
    console.log(`   Stripe Account: ${transfer.coachStripeAccountId}`);
    console.log(`   Amount: $${(transfer.amount / 100).toFixed(2)} ${transfer.currency.toUpperCase()}`);

    // 1. Check idempotency - have we already processed this event?
    if (isEventProcessed(transfer.stripeEventId)) {
      console.log(`✓ Event already processed. Skipping.`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      return;
    }

    // 2. Look up the coach's QuickBooks Vendor ID
    const vendorId = getQuickBooksVendorId(transfer.coachStripeAccountId);
    if (!vendorId) {
      console.error(`❌ Cannot process transfer - no QuickBooks vendor mapping for ${transfer.coachStripeAccountId}`);
      console.error(`   Add this coach to coaches.json and try again.`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      throw new Error(`No QuickBooks vendor found for Stripe account ${transfer.coachStripeAccountId}`);
    }

    // 3. Convert amount from cents to dollars
    const amountInDollars = transfer.amount / 100;

    // 4. Format the transaction date (YYYY-MM-DD)
    const txnDate = new Date(transfer.occurredAt * 1000).toISOString().split('T')[0];

    // 5. Create memo with Stripe transfer ID for audit trail
    const memo = `Coach payment via Stripe - Transfer ID: ${transfer.stripeTransferId}`;

    // 6. Create the expense in QuickBooks
    await qboClient.createExpense(vendorId, amountInDollars, contractorsAccountId, txnDate, memo);

    // 7. Mark event as processed for idempotency
    markEventAsProcessed(transfer.stripeEventId, transfer.stripeTransferId);

    console.log(`✅ Successfully synced transfer to QuickBooks`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  } catch (error: any) {
    console.error(`❌ Failed to process transfer ${transfer.stripeTransferId}:`, error.message);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    throw error;
  }
}

/**
 * Main webhook handler function
 *
 * @param event - The verified Stripe webhook event
 * @param qboClient - QuickBooks client instance
 * @param contractorsAccountId - QuickBooks account ID for contractor expenses
 */
export async function handleStripeWebhook(
  event: Stripe.Event,
  qboClient: QuickBooksClient,
  contractorsAccountId: string
): Promise<void> {
  console.log(`\n📨 Received Stripe webhook: ${event.type} (${event.id})`);

  // We're only interested in transfer.created events
  if (event.type !== 'transfer.created') {
    console.log(`ℹ️  Ignoring event type: ${event.type}`);
    return;
  }

  // Extract and validate transfer data
  const transfer = extractTransferData(event);
  if (!transfer) {
    console.log(`⚠️  Could not extract valid transfer data from event`);
    return;
  }

  // Process the transfer
  await processTransfer(transfer, qboClient, contractorsAccountId);
}
