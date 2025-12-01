# Stripe → QuickBooks Online Integration

Automatically sync Stripe Connect coach payouts to QuickBooks Online as expenses.

## What This Does

When you pay a coach through Stripe Connect (by adding funds to their connected account), this service:

1. Receives a webhook from Stripe
2. Identifies which coach was paid and how much
3. Automatically creates an Expense in QuickBooks Online
4. Links the expense to the correct Vendor (coach)
5. Records it in your "Contractors - Coaches" expense account
6. Prevents duplicate entries if Stripe retries the webhook

## Prerequisites

Before you start, you'll need:

- **Node.js 18+** installed on your computer
- A **Stripe account** with Connect set up
- A **QuickBooks Online** account
- Access to create a **QuickBooks Developer App**
- A tool to expose your local server to the internet (like **ngrok** or **localtunnel**)

---

## Step-by-Step Setup Guide

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up QuickBooks Online

#### A. Create a QuickBooks Developer App

1. Go to https://developer.intuit.com/
2. Sign in with your Intuit account
3. Click **"My Apps"** → **"Create an app"**
4. Choose **"QuickBooks Online and Payments"**
5. Name your app (e.g., "Stripe Integration")
6. In the app settings:
   - **Redirect URIs**: Add `http://localhost:3000/callback` (you won't actually use this, but it's required)
   - **Scopes**: Select `com.intuit.quickbooks.accounting`
7. Copy your **Client ID** and **Client Secret** - you'll need these for the `.env` file

#### B. Get Your OAuth Tokens

QuickBooks uses OAuth2, which requires an initial authorization flow to get a refresh token.

**Option 1: Use the OAuth Playground (Easiest)**

1. Go to https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/oauth-2.0-playground
2. Select your app from the dropdown
3. Select scopes: `com.intuit.quickbooks.accounting`
4. Click **"Get authorization code"**
5. Sign in to QuickBooks and authorize the app
6. Click **"Get OAuth2 Token"**
7. Copy the **Refresh Token** - this is what you'll put in your `.env` file

**Option 2: Use a Library**

If you prefer, you can use the [intuit-oauth](https://www.npmjs.com/package/intuit-oauth) library to get tokens programmatically. But the playground is simpler for one-time setup.

#### C. Find Your Realm ID (Company ID)

1. Log in to QuickBooks Online
2. Look at the URL - it will be something like: `https://app.qbo.intuit.com/app/homepage?realmId=123456789`
3. The number after `realmId=` is your **Realm ID**

#### D. Create the "Contractors - Coaches" Expense Account

1. In QuickBooks Online, go to **Settings (gear icon)** → **Chart of Accounts**
2. Click **"New"**
3. Fill in:
   - **Account Type**: Expenses
   - **Detail Type**: Contract Labor
   - **Name**: `Contractors - Coaches`
4. Click **"Save and Close"**
5. Find the account you just created in the list and click on it
6. Look at the URL - it will contain something like `accountid=82`
7. The number is your **Account ID** - you'll need this for the `.env` file

#### E. Create Vendor Records for Each Coach

For each coach you pay:

1. Go to **Expenses** → **Vendors** → **New Vendor**
2. Fill in the coach's information:
   - **Company** or **Name**: Coach's name
   - **Email**: Coach's email (optional but recommended)
3. Click **"Save"**
4. Click on the vendor you just created
5. Look at the URL - it will contain something like `vendorid=123`
6. The number is the **Vendor ID** for this coach - write it down along with their Stripe connected account ID

### 3. Set Up Stripe

#### A. Get Your Stripe API Keys

1. Log in to your Stripe Dashboard
2. Go to **Developers** → **API Keys**
3. Copy your **Secret Key** (starts with `sk_test_` for test mode or `sk_live_` for live mode)

You'll configure the webhook in a later step after the server is running.

### 4. Configure Environment Variables

1. Copy the example environment file:

```bash
cp .env.example .env
```

2. Open `.env` in a text editor and fill in all the values:

```env
# Server
PORT=3000

# Stripe (from Step 3A)
STRIPE_SECRET_KEY=sk_test_your_actual_key_here
STRIPE_WEBHOOK_SECRET=whsec_xxx  # You'll get this in step 7

# QuickBooks (from Step 2)
QBO_CLIENT_ID=your_client_id_from_step_2A
QBO_CLIENT_SECRET=your_client_secret_from_step_2A
QBO_REALM_ID=your_realm_id_from_step_2C
QBO_REFRESH_TOKEN=your_refresh_token_from_step_2B
QBO_ENVIRONMENT=sandbox  # Use 'sandbox' for testing, 'production' for live

# QuickBooks Account ID (from Step 2D)
QBO_CONTRACTORS_ACCOUNT_ID=82  # Replace with your actual account ID
```

### 5. Configure Coach Mappings

1. Copy the example coaches file:

```bash
cp coaches.json.example coaches.json
```

2. Open `coaches.json` and replace with your actual coach data:

```json
[
  {
    "stripeConnectedAccountId": "acct_1234567890abcdef",
    "quickbooksVendorId": "123",
    "coachName": "Jane Doe"
  },
  {
    "stripeConnectedAccountId": "acct_abcdef1234567890",
    "quickbooksVendorId": "456",
    "coachName": "John Smith"
  }
]
```

**To find each coach's Stripe Connected Account ID:**

1. Go to your Stripe Dashboard
2. Click **Connect** → **Accounts**
3. Click on a connected account
4. Look at the URL - it will be something like `https://dashboard.stripe.com/connect/accounts/acct_1A2B3C4D5E6F7G8H`
5. The part after `/accounts/` is the **Connected Account ID**

### 6. Start the Server

For development with auto-reload:

```bash
npm run dev
```

For production:

```bash
npm run build
npm start
```

You should see output like:

```
✓ All required environment variables present
✓ Loaded 2 coach mapping(s)
✓ All coach mappings are valid
✓ QuickBooks client initialized (sandbox environment)
🔄 Refreshing QuickBooks access token...
✓ QuickBooks access token refreshed successfully
✓ QuickBooks connection successful! Company: Your Company Name

✅ Server started successfully!

📍 Server running on port 3000
   Health check: http://localhost:3000/
   Webhook URL: http://localhost:3000/webhook/stripe
```

### 7. Expose Your Server to the Internet

Stripe needs to be able to reach your server to send webhooks. If you're running locally, use a tunneling tool.

**Using ngrok (recommended):**

1. Install ngrok: https://ngrok.com/download
2. Run:
   ```bash
   ngrok http 3000
   ```
3. You'll see output like:
   ```
   Forwarding  https://abc123.ngrok.io -> http://localhost:3000
   ```
4. Copy the `https://` URL (e.g., `https://abc123.ngrok.io`)

**Using localtunnel:**

1. Install: `npm install -g localtunnel`
2. Run: `lt --port 3000`
3. Copy the URL provided

### 8. Configure Stripe Webhook

1. Go to your Stripe Dashboard → **Developers** → **Webhooks**
2. Click **"Add endpoint"**
3. Fill in:
   - **Endpoint URL**: Your ngrok URL + `/webhook/stripe`
     - Example: `https://abc123.ngrok.io/webhook/stripe`
   - **Description**: QuickBooks Integration
   - **Events to send**: Click **"Select events"**
     - Search for and select: **`transfer.created`**
   - Click **"Add endpoint"**
4. After creating, click on the webhook endpoint
5. Click **"Reveal"** next to **"Signing secret"**
6. Copy the signing secret (starts with `whsec_`)
7. Add it to your `.env` file as `STRIPE_WEBHOOK_SECRET`
8. Restart your server (Ctrl+C and run `npm run dev` again)

---

## Testing

### Manual Test

1. Go to your Stripe Dashboard
2. Navigate to **Connect** → **Accounts**
3. Click on one of your connected accounts
4. Click **"Add funds"** (or "Transfer funds")
5. Enter an amount and confirm

Within a few seconds, you should see:

- Log output in your server console showing the webhook was received
- A new Expense in QuickBooks Online under the correct Vendor

### Test the Webhook Endpoint

Visit `http://localhost:3000/` in your browser. You should see:

```json
{
  "status": "ok",
  "service": "Stripe-QuickBooks Integration",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

## How It Works

### Webhook Flow

```
1. You create a transfer in Stripe (Add funds to coach account)
   ↓
2. Stripe fires a transfer.created webhook to your server
   ↓
3. Server verifies the webhook signature
   ↓
4. Server checks if this event was already processed (idempotency)
   ↓
5. Server looks up the coach's QuickBooks Vendor ID
   ↓
6. Server creates an Expense in QuickBooks:
   - Vendor: The coach
   - Account: Contractors - Coaches
   - Amount: Transfer amount
   - Memo: Stripe transfer ID
   ↓
7. Server marks the event as processed
   ↓
8. Done! ✅
```

### Files and Storage

- **`coaches.json`**: Maps Stripe connected account IDs to QuickBooks vendor IDs
- **`processed-events.json`**: Stores Stripe event IDs to prevent duplicate processing
- Both files are created automatically if they don't exist
- Both files are in `.gitignore` to prevent committing sensitive data

### Idempotency

Stripe may send the same webhook multiple times if your server is slow to respond or has an error. The service tracks processed event IDs in `processed-events.json` to ensure each transfer only creates ONE QuickBooks expense, even if Stripe sends the webhook 10 times.

---

## Troubleshooting

### "QuickBooks connection failed"

**Cause**: Invalid refresh token, wrong realm ID, or expired credentials.

**Fix**:
1. Double-check `QBO_REALM_ID` matches your QuickBooks company
2. Generate a new refresh token using the OAuth playground (Step 2B)
3. Make sure `QBO_ENVIRONMENT` matches where you got the token (sandbox vs production)

### "No QuickBooks vendor mapping found"

**Cause**: A coach has a Stripe connected account but isn't in `coaches.json`.

**Fix**:
1. Add the coach to `coaches.json`:
   ```json
   {
     "stripeConnectedAccountId": "acct_xxxxx",
     "quickbooksVendorId": "789",
     "coachName": "New Coach"
   }
   ```
2. The next webhook will process successfully

### "QuickBooks validation error"

**Cause**: Invalid account ID or vendor ID.

**Fix**:
1. Verify `QBO_CONTRACTORS_ACCOUNT_ID` in `.env` matches your actual account ID
2. Verify vendor IDs in `coaches.json` are correct
3. Log in to QuickBooks and check the URLs when viewing accounts/vendors

### Webhook signature verification failed

**Cause**: Wrong webhook secret.

**Fix**:
1. Go to Stripe Dashboard → Webhooks → Your webhook
2. Click "Reveal" on the signing secret
3. Copy it exactly into `STRIPE_WEBHOOK_SECRET` in `.env`
4. Restart the server

### "New refresh token issued" warning

**Explanation**: QuickBooks issues a new refresh token every time you use the old one. This is normal.

**What to do**:
- Watch the server logs for messages like: `ℹ️  IMPORTANT: New refresh token issued. Update your .env with: AB11...`
- Copy the new token and update your `.env` file
- The old token will stop working after a while, so update it soon

---

## Deployment

Once you've tested locally and everything works, you can deploy to a hosting service.

### Recommended Services

- **Railway**: https://railway.app
- **Render**: https://render.com
- **Heroku**: https://heroku.com
- **Fly.io**: https://fly.io

### Deployment Checklist

1. Set all environment variables in your hosting service's dashboard
2. Upload or recreate `coaches.json` (you may need to use a database instead)
3. Deploy the app
4. Update your Stripe webhook endpoint URL to the production URL
5. Test with a real transfer

### Using a Database (Optional)

For production, you may want to use a database instead of JSON files:

- **Coach mappings**: Store in PostgreSQL, MongoDB, or even Airtable
- **Processed events**: Store in the same database

Update `src/coachMapping.ts` and `src/idempotency.ts` to read from your database instead of JSON files.

---

## Security Notes

- **Never commit `.env`** - it contains secrets
- **Never commit `coaches.json`** - it may contain PII
- The `.gitignore` file is configured to exclude these
- Rotate your Stripe webhook secret periodically
- Use environment variables for all credentials in production
- Consider using a secrets manager (AWS Secrets Manager, Vault, etc.) for production

---

## Support

### Common Questions

**Q: What if I want to track a different Stripe event?**

A: Edit `src/stripeWebhookHandler.ts` and change the event type check from `transfer.created` to your desired event. Then update the webhook configuration in Stripe Dashboard.

**Q: Can I use this with Stripe Payouts instead of Transfers?**

A: Yes! Modify the webhook handler to listen for `payout.paid` events instead. The logic will be similar but you'll extract data from the `Payout` object instead of `Transfer`.

**Q: What if I want to use Journal Entries instead of Expenses?**

A: Modify `src/quickbooksClient.ts` and change the `createExpense` method to create a Journal Entry instead. You'll need to understand debits/credits and construct the journal entry lines accordingly.

**Q: How do I handle refunds or reversals?**

A: You can listen for `transfer.reversed` events and create negative expenses or credit memos in QuickBooks. Add a new handler in `src/stripeWebhookHandler.ts`.

---

## File Structure

```
.
├── src/
│   ├── server.ts                 # Express server and startup logic
│   ├── stripeWebhookHandler.ts   # Stripe webhook processing
│   ├── quickbooksClient.ts       # QuickBooks API client
│   ├── coachMapping.ts           # Coach mapping logic
│   ├── idempotency.ts            # Event deduplication
│   └── types.ts                  # TypeScript type definitions
├── coaches.json                  # Coach mappings (you create this)
├── processed-events.json         # Processed event IDs (auto-generated)
├── .env                          # Environment variables (you create this)
├── .env.example                  # Environment template
├── coaches.json.example          # Coach mapping template
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
└── README.md                     # This file
```

---

## License

MIT

---

## Credits

Built with ❤️ for coaching businesses using Stripe Connect and QuickBooks Online.
