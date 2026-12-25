import { Router } from 'express';
import {
  assignPatientByEmail,
  getPatientReports,
  listAssignedPatients,
} from '../controllers/doctorController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(requireAuth, requireRole('doctor'));

router.get('/patients', asyncHandler(listAssignedPatients));
router.post('/patients', asyncHandler(assignPatientByEmail));
router.get('/patients/:patientId/reports', asyncHandler(getPatientReports));

export default router;
