/**
 * Coach mapping module
 *
 * Manages the mapping between Stripe connected account IDs and QuickBooks vendor IDs.
 * Uses a simple JSON file for storage that can be manually edited.
 */

import fs from 'fs';
import path from 'path';
import { CoachMapping } from './types';

const COACHES_FILE = path.join(process.cwd(), 'coaches.json');

/**
 * Loads all coach mappings from the JSON file
 */
export function loadCoachMappings(): CoachMapping[] {
  try {
    if (!fs.existsSync(COACHES_FILE)) {
      console.warn(`⚠️  coaches.json not found. Creating empty file at ${COACHES_FILE}`);
      fs.writeFileSync(COACHES_FILE, JSON.stringify([], null, 2));
      return [];
    }

    const fileContent = fs.readFileSync(COACHES_FILE, 'utf-8');
    const mappings = JSON.parse(fileContent) as CoachMapping[];

    console.log(`✓ Loaded ${mappings.length} coach mapping(s)`);
    return mappings;
  } catch (error) {
    console.error('❌ Error loading coach mappings:', error);
    throw new Error('Failed to load coach mappings from coaches.json');
  }
}

/**
 * Finds a coach's QuickBooks Vendor ID by their Stripe connected account ID
 *
 * @param stripeAccountId - The Stripe connected account ID (e.g., acct_xxxxx)
 * @returns The QuickBooks Vendor ID, or null if not found
 */
export function getQuickBooksVendorId(stripeAccountId: string): string | null {
  const mappings = loadCoachMappings();
  const coach = mappings.find(
    (mapping) => mapping.stripeConnectedAccountId === stripeAccountId
  );

  if (!coach) {
    console.warn(`⚠️  No QuickBooks vendor mapping found for Stripe account: ${stripeAccountId}`);
    return null;
  }

  console.log(`✓ Found coach: ${coach.coachName} → QBO Vendor ID: ${coach.quickbooksVendorId}`);
  return coach.quickbooksVendorId;
}

/**
 * Validates that the coaches.json file is properly formatted
 * This is useful to call on startup to catch configuration errors early
 */
export function validateCoachMappings(): boolean {
  try {
    const mappings = loadCoachMappings();

    if (mappings.length === 0) {
      console.warn('⚠️  No coach mappings configured in coaches.json');
      return true; // Empty is valid, just a warning
    }

    for (const mapping of mappings) {
      if (!mapping.stripeConnectedAccountId?.startsWith('acct_')) {
        console.error(`❌ Invalid Stripe account ID for ${mapping.coachName}: ${mapping.stripeConnectedAccountId}`);
        return false;
      }

      if (!mapping.quickbooksVendorId || mapping.quickbooksVendorId.trim() === '') {
        console.error(`❌ Missing QuickBooks vendor ID for ${mapping.coachName}`);
        return false;
      }

      if (!mapping.coachName || mapping.coachName.trim() === '') {
        console.error(`❌ Missing coach name for mapping: ${JSON.stringify(mapping)}`);
        return false;
      }
    }

    console.log('✓ All coach mappings are valid');
    return true;
  } catch (error) {
    console.error('❌ Coach mapping validation failed:', error);
    return false;
  }
}
