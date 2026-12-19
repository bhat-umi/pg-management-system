import { isDemoMode } from '@/lib/demo/mode';

import { demoRoomRepository } from '../repositories/demoRoomRepository';
import { firebaseRoomRepository } from '../repositories/firebaseRoomRepository';
import { RoomService } from './roomService';

export const roomService = new RoomService(
  isDemoMode() ? demoRoomRepository : firebaseRoomRepository,
);
