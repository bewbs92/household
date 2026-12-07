import { Router } from 'express';
import { getNotificationPreferences, updateNotificationPreferences } from '../controllers/notification-preferences.js';
import { requireAuth } from '../middleware/require-auth.js';

export const notificationPreferencesRouter = Router();
notificationPreferencesRouter.use(requireAuth);
notificationPreferencesRouter.get('/', getNotificationPreferences);
notificationPreferencesRouter.patch('/', updateNotificationPreferences);
