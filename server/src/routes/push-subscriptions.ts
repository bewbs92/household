import { Router } from 'express';
import { removePushSubscription, savePushSubscription } from '../controllers/push-subscriptions.js';
import { requireAuth } from '../middleware/require-auth.js';

export const pushSubscriptionsRouter = Router();
pushSubscriptionsRouter.use(requireAuth);
pushSubscriptionsRouter.post('/', savePushSubscription);
pushSubscriptionsRouter.delete('/', removePushSubscription);
