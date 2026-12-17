import { Router } from 'express';
import { getCookedRecipes, saveCookedRecipe, suggestRecipes } from '../controllers/recipes.js';
import { requireAuth } from '../middleware/require-auth.js';

export const recipesRouter = Router();

recipesRouter.use(requireAuth);
recipesRouter.get('/history', getCookedRecipes);
recipesRouter.post('/history', saveCookedRecipe);
recipesRouter.post('/suggest', suggestRecipes);
