import { Router } from 'express';
import { getApiInfo } from '../controllers/api-info.js';

export const apiRouter = Router();

apiRouter.get('/', getApiInfo);
