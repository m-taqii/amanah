import { io } from 'socket.io-client';
import { API_BASE_URL } from '@/lib/api';

export interface DonationUpdatedEvent {
  donationId: number;
  status?: string;
  isOtpVerified?: boolean;
  claimedBy?: number | null;
  updatedAt?: string;
}

export interface DonationDeletedEvent {
  donationId: number;
}

export interface DonationNotificationHandlers {
  onConnect?: () => void;
  onDonationNew?: (payload: { donationId: number }) => void;
  onDonationUpdated?: (payload: DonationUpdatedEvent) => void;
  onDonationDeleted?: (payload: DonationDeletedEvent) => void;
}

export function connectDonationNotifications(
  token: string,
  handlers: DonationNotificationHandlers | (() => void)
): () => void {
  const socket = io(API_BASE_URL, {
    auth: { token },
  });

  const normalized: DonationNotificationHandlers =
    typeof handlers === 'function'
      ? {
          onConnect: handlers,
          onDonationNew: handlers,
          onDonationUpdated: handlers,
          onDonationDeleted: handlers,
        }
      : handlers;

  if (normalized.onConnect) {
    socket.on('connect', normalized.onConnect);
  }
  if (normalized.onDonationNew) {
    socket.on('donation:new', normalized.onDonationNew);
  }
  if (normalized.onDonationUpdated) {
    socket.on('donation:updated', normalized.onDonationUpdated);
  }
  if (normalized.onDonationDeleted) {
    socket.on('donation:deleted', normalized.onDonationDeleted);
  }
  socket.on('connect_error', (error) => {
    console.warn('Notification socket connection failed:', error.message);
  });

  return () => {
    socket.removeAllListeners();
    socket.disconnect();
  };
}

export function connectVolunteerNotifications(
  token: string,
  onDonationsChanged: () => void
): () => void {
  return connectDonationNotifications(token, onDonationsChanged);
}
