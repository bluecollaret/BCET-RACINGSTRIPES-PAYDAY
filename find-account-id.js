/**
 * Helper script to find the QuickBooks Account ID for "Contractors - Coaches"
 * Run this with: node find-account-id.js
 */

require('dotenv').config();
const axios = require('axios');

async function refreshAccessToken() {
  const authHeader = Buffer.from(`${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`).toString('base64');

  const response = await axios.post(
    'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer',
    new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: process.env.QBO_REFRESH_TOKEN,
    }).toString(),
    {
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${authHeader}`,
      },
    }
  );

  return response.data.access_token;
}

async function findAccountId() {
  try {
    console.log('🔄 Connecting to QuickBooks...\n');

    const accessToken = await refreshAccessToken();
    console.log('✓ Successfully authenticated with QuickBooks\n');

    const baseUrl = process.env.QBO_ENVIRONMENT === 'sandbox'
      ? 'https://sandbox-quickbooks.api.intuit.com'
      : 'https://quickbooks.api.intuit.com';

    const response = await axios.get(
      `${baseUrl}/v3/company/${process.env.QBO_REALM_ID}/query?query=SELECT * FROM Account WHERE AccountType='Expense'`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
        },
      }
    );

    const accounts = response.data.QueryResponse.Account || [];

    console.log('📋 All Expense Accounts in QuickBooks:\n');
    console.log('ID\tName');
    console.log('---\t----');

    accounts.forEach(account => {
      console.log(`${account.Id}\t${account.Name}`);
    });

    console.log('\n');

    const contractorsAccount = accounts.find(a =>
      a.Name.toLowerCase().includes('contractors') ||
      a.Name.toLowerCase().includes('coaches')
    );

    if (contractorsAccount) {
      console.log('✅ Found "Contractors - Coaches" account!');
      console.log(`   Account ID: ${contractorsAccount.Id}`);
      console.log(`   Full Name: ${contractorsAccount.Name}`);
      console.log('\n📝 Update your .env file with:');
      console.log(`   QBO_CONTRACTORS_ACCOUNT_ID=${contractorsAccount.Id}`);
    } else {
      console.log('⚠️  Could not find an account with "Contractors" or "Coaches" in the name.');
      console.log('   Look at the list above and find the account ID you want to use.');
    }

  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);

    if (error.response?.status === 401) {
      console.error('\n💡 This likely means your refresh token is for Sandbox, not Production.');
      console.error('   You may need to get a new refresh token for your production company.');
    }
  }
}

findAccountId();
