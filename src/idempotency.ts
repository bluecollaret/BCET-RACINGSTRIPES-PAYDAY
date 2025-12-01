/**
 * Idempotency module
 *
 * Tracks processed Stripe webhook events to prevent duplicate QuickBooks entries.
 * Uses a simple JSON file that stores event IDs with timestamps.
 */

import fs from 'fs';
import path from 'path';

const PROCESSED_EVENTS_FILE = path.join(process.cwd(), 'processed-events.json');

interface ProcessedEvent {
  eventId: string;
  processedAt: string; // ISO 8601 timestamp
  transferId: string; // For audit trail
}

/**
 * Loads all processed event IDs from the JSON file
 */
function loadProcessedEvents(): ProcessedEvent[] {
  try {
    if (!fs.existsSync(PROCESSED_EVENTS_FILE)) {
      console.log(`Creating processed-events.json at ${PROCESSED_EVENTS_FILE}`);
      fs.writeFileSync(PROCESSED_EVENTS_FILE, JSON.stringify([], null, 2));
      return [];
    }

    const fileContent = fs.readFileSync(PROCESSED_EVENTS_FILE, 'utf-8');
    return JSON.parse(fileContent) as ProcessedEvent[];
  } catch (error) {
    console.error('❌ Error loading processed events:', error);
    throw new Error('Failed to load processed events from processed-events.json');
  }
}

/**
 * Saves processed events back to the JSON file
 */
function saveProcessedEvents(events: ProcessedEvent[]): void {
  try {
    fs.writeFileSync(PROCESSED_EVENTS_FILE, JSON.stringify(events, null, 2));
  } catch (error) {
    console.error('❌ Error saving processed events:', error);
    throw new Error('Failed to save processed events to processed-events.json');
  }
}

/**
 * Checks if a Stripe event has already been processed
 *
 * @param eventId - The Stripe event ID (e.g., evt_xxxxx)
 * @returns true if the event was already processed, false otherwise
 */
export function isEventProcessed(eventId: string): boolean {
  const events = loadProcessedEvents();
  const found = events.some((event) => event.eventId === eventId);

  if (found) {
    console.log(`ℹ️  Event ${eventId} was already processed (idempotency check)`);
  }

  return found;
}

/**
 * Marks a Stripe event as processed
 *
 * @param eventId - The Stripe event ID
 * @param transferId - The Stripe transfer ID (for audit trail)
 */
export function markEventAsProcessed(eventId: string, transferId: string): void {
  const events = loadProcessedEvents();

  // Double-check it's not already there
  if (events.some((event) => event.eventId === eventId)) {
    console.warn(`⚠️  Event ${eventId} is already marked as processed`);
    return;
  }

  events.push({
    eventId,
    transferId,
    processedAt: new Date().toISOString(),
  });

  saveProcessedEvents(events);
  console.log(`✓ Marked event ${eventId} as processed`);
}

/**
 * Optional: Clean up old processed events (e.g., older than 90 days)
 * This prevents the file from growing indefinitely
 * You can call this periodically or manually
 */
export function cleanupOldEvents(daysToKeep: number = 90): number {
  const events = loadProcessedEvents();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

  const filteredEvents = events.filter((event) => {
    const processedDate = new Date(event.processedAt);
    return processedDate >= cutoffDate;
  });

  const removedCount = events.length - filteredEvents.length;

  if (removedCount > 0) {
    saveProcessedEvents(filteredEvents);
    console.log(`✓ Cleaned up ${removedCount} old event(s) (older than ${daysToKeep} days)`);
  }

  return removedCount;
}
