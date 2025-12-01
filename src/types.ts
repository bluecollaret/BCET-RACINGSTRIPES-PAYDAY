/**
 * Type definitions for the Stripe-QuickBooks integration
 */

/**
 * Represents a coach in our system with their Stripe and QuickBooks IDs
 */
export interface CoachMapping {
  /** The Stripe Connect account ID (starts with acct_) */
  stripeConnectedAccountId: string;
  /** The QuickBooks Vendor ID (numeric string) */
  quickbooksVendorId: string;
  /** Coach name for reference (not used in API calls, just for human readability) */
  coachName: string;
}

/**
 * Normalized transfer data extracted from Stripe webhook events
 */
export interface NormalizedTransfer {
  /** The Stripe connected account ID that received the transfer */
  coachStripeAccountId: string;
  /** Amount in cents (or smallest currency unit) */
  amount: number;
  /** ISO currency code (e.g., 'usd') */
  currency: string;
  /** The Stripe transfer ID (tr_xxxxx) for idempotency and audit trail */
  stripeTransferId: string;
  /** The Stripe event ID (evt_xxxxx) for idempotency tracking */
  stripeEventId: string;
  /** When the transfer was created (Unix timestamp) */
  occurredAt: number;
  /** Event type from Stripe (e.g., 'transfer.created') */
  eventType: string;
}

/**
 * QuickBooks Expense object structure
 */
export interface QuickBooksExpense {
  /** Amount of the expense */
  TotalAmt: number;
  /** Reference to the Vendor */
  EntityRef: {
    value: string; // Vendor ID
    type: 'Vendor';
  };
  /** Line items for the expense */
  Line: Array<{
    Amount: number;
    DetailType: 'AccountBasedExpenseLineDetail';
    AccountBasedExpenseLineDetail: {
      AccountRef: {
        value: string; // Account ID for "Contractors - Coaches"
      };
    };
    Description?: string;
  }>;
  /** Date of the expense in YYYY-MM-DD format */
  TxnDate: string;
  /** Memo field for additional info */
  PrivateNote?: string;
}

/**
 * QuickBooks OAuth token response
 */
export interface QuickBooksTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  x_refresh_token_expires_in: number;
}

/**
 * Environment variables with type safety
 */
export interface EnvConfig {
  PORT: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  QBO_CLIENT_ID: string;
  QBO_CLIENT_SECRET: string;
  QBO_REALM_ID: string;
  QBO_REFRESH_TOKEN: string;
  QBO_ENVIRONMENT: 'sandbox' | 'production';
  QBO_CONTRACTORS_ACCOUNT_ID: string;
}
