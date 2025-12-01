/**
 * QuickBooks Online API Client
 *
 * Handles OAuth token refresh and expense creation in QuickBooks Online.
 * Uses the QuickBooks Online REST API v3.
 */

import axios, { AxiosInstance } from 'axios';
import { QuickBooksExpense, QuickBooksTokenResponse } from './types';

export class QuickBooksClient {
  private accessToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly realmId: string;
  private refreshToken: string;
  private readonly environment: 'sandbox' | 'production';
  private readonly baseUrl: string;
  private readonly authUrl: string = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';

  constructor(config: {
    clientId: string;
    clientSecret: string;
    realmId: string;
    refreshToken: string;
    environment: 'sandbox' | 'production';
  }) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.realmId = config.realmId;
    this.refreshToken = config.refreshToken;
    this.environment = config.environment;

    // Set the base URL based on environment
    this.baseUrl =
      config.environment === 'sandbox'
        ? 'https://sandbox-quickbooks.api.intuit.com'
        : 'https://quickbooks.api.intuit.com';

    console.log(`✓ QuickBooks client initialized (${config.environment} environment)`);
  }

  /**
   * Refreshes the OAuth access token using the refresh token
   */
  private async refreshAccessToken(): Promise<void> {
    try {
      console.log('🔄 Refreshing QuickBooks access token...');

      const authHeader = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');

      const response = await axios.post<QuickBooksTokenResponse>(
        this.authUrl,
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: this.refreshToken,
        }).toString(),
        {
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': `Basic ${authHeader}`,
          },
        }
      );

      this.accessToken = response.data.access_token;
      this.refreshToken = response.data.refresh_token; // QuickBooks issues a new refresh token each time
      this.tokenExpiresAt = Date.now() + response.data.expires_in * 1000;

      console.log('✓ QuickBooks access token refreshed successfully');
      console.log(`ℹ️  IMPORTANT: New refresh token issued. Update your .env with: ${this.refreshToken}`);
      console.log(`ℹ️  Token expires in ${response.data.expires_in} seconds`);
    } catch (error: any) {
      console.error('❌ Failed to refresh QuickBooks access token:', error.response?.data || error.message);
      throw new Error('QuickBooks token refresh failed. Check your QBO credentials in .env');
    }
  }

  /**
   * Ensures we have a valid access token, refreshing if necessary
   */
  private async ensureValidToken(): Promise<void> {
    // If token doesn't exist or is expired (with 5 minute buffer)
    if (!this.accessToken || Date.now() >= this.tokenExpiresAt - 300000) {
      await this.refreshAccessToken();
    }
  }

  /**
   * Creates an authenticated axios instance for QuickBooks API calls
   */
  private async getApiClient(): Promise<AxiosInstance> {
    await this.ensureValidToken();

    return axios.create({
      baseURL: `${this.baseUrl}/v3/company/${this.realmId}`,
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Creates an Expense in QuickBooks Online
   *
   * @param vendorId - QuickBooks Vendor ID
   * @param amount - Amount in dollars (will be converted from cents)
   * @param accountId - QuickBooks Account ID for the expense (e.g., "Contractors - Coaches")
   * @param txnDate - Transaction date in YYYY-MM-DD format
   * @param memo - Memo/description for the expense
   * @returns The created expense object from QuickBooks
   */
  async createExpense(
    vendorId: string,
    amount: number,
    accountId: string,
    txnDate: string,
    memo: string
  ): Promise<any> {
    try {
      console.log(`📝 Creating QuickBooks expense for vendor ${vendorId}: $${amount.toFixed(2)}`);

      const client = await this.getApiClient();

      const expense: QuickBooksExpense = {
        TotalAmt: amount,
        EntityRef: {
          value: vendorId,
          type: 'Vendor',
        },
        Line: [
          {
            Amount: amount,
            DetailType: 'AccountBasedExpenseLineDetail',
            AccountBasedExpenseLineDetail: {
              AccountRef: {
                value: accountId,
              },
            },
            Description: memo,
          },
        ],
        TxnDate: txnDate,
        PrivateNote: memo,
      };

      const response = await client.post('/purchase', expense);

      console.log(`✓ QuickBooks expense created successfully (ID: ${response.data.Purchase.Id})`);
      return response.data.Purchase;
    } catch (error: any) {
      console.error('❌ Failed to create QuickBooks expense:', error.response?.data || error.message);

      // Provide helpful error messages for common issues
      if (error.response?.status === 401) {
        throw new Error('QuickBooks authentication failed. Token may be invalid.');
      } else if (error.response?.status === 400) {
        const qboError = error.response.data?.Fault?.Error?.[0];
        if (qboError) {
          throw new Error(`QuickBooks validation error: ${qboError.Message} (Code: ${qboError.code})`);
        }
      }

      throw new Error(`Failed to create QuickBooks expense: ${error.message}`);
    }
  }

  /**
   * Test connection to QuickBooks by fetching company info
   * Useful for validating credentials on startup
   */
  async testConnection(): Promise<boolean> {
    try {
      console.log('🧪 Testing QuickBooks connection...');
      const client = await this.getApiClient();
      const response = await client.get('/companyinfo/' + this.realmId);

      const companyName = response.data.CompanyInfo.CompanyName;
      console.log(`✓ QuickBooks connection successful! Company: ${companyName}`);
      return true;
    } catch (error: any) {
      console.error('❌ QuickBooks connection test failed:', error.response?.data || error.message);
      return false;
    }
  }

  /**
   * Get the current refresh token (in case it was updated)
   */
  getCurrentRefreshToken(): string {
    return this.refreshToken;
  }
}
