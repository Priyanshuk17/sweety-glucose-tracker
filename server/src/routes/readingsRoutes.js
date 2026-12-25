import { Router } from 'express';
import {
  createReading,
  deleteReading,
  getReadingById,
  listReadings,
  updateReading,
} from '../controllers/readingsController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(listReadings));
router.get('/:id', asyncHandler(getReadingById));
router.post('/', asyncHandler(createReading));
router.put('/:id', asyncHandler(updateReading));
router.delete('/:id', asyncHandler(deleteReading));

export default router;
