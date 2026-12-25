import { Router } from 'express';
import {
  listReminders,
  triggerDailyReminders,
} from '../controllers/remindersController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(listReminders));
router.post('/run', asyncHandler(triggerDailyReminders));

export default router;
