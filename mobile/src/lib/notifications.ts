import { io } from 'socket.io-client';
import { API_BASE_URL } from '@/lib/api';

export function connectVolunteerNotifications(
  token: string,
  onDonationsChanged: () => void
): () => void {
  const socket = io(API_BASE_URL, {
    auth: { token },
  });

  socket.on('connect', onDonationsChanged);
  socket.on('donation:new', onDonationsChanged);
  socket.on('connect_error', (error) => {
    console.warn('Volunteer notification connection failed:', error.message);
  });

  return () => socket.disconnect();
}
