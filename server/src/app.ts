import express from 'express';
import cors from 'cors';
import { apiRouter } from './routes/api.js';
import { productsRouter } from './routes/products.js';
import { pushSubscriptionsRouter } from './routes/push-subscriptions.js';
import { healthRouter } from './routes/health.js';
import { notificationPreferencesRouter } from './routes/notification-preferences.js';
import { internalRemindersRouter } from './routes/internal-reminders.js';
import { recipesRouter } from './routes/recipes.js';
import { notFoundHandler } from './middleware/not-found.js';
import { errorHandler } from './middleware/error-handler.js';

export const app = express();

app.use(cors({
  origin: 'http://localhost:5173',
  methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'X-Time-Zone'],
}));
app.use(express.json());
app.use('/health', healthRouter);
app.use('/api/v1', apiRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/push/subscriptions', pushSubscriptionsRouter);
app.use('/api/v1/notification-preferences', notificationPreferencesRouter);
app.use('/api/v1/recipes', recipesRouter);
app.use('/api/internal', internalRemindersRouter);
app.use(notFoundHandler);
app.use(errorHandler);
