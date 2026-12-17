import type { NextFunction, Request, Response } from 'express';

const mealCategories = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const;
type MealCategory = typeof mealCategories[number];
type QuantityUnit = 'g' | 'ml' | 'pcs';
type RecipeType = 'indian' | 'international' | 'quick_easy';
type DietaryPreference = 'vegetarian' | 'non_vegetarian';
type InventoryItem = { id: string; name: string; category: string; quantity_amount: number; quantity_unit: QuantityUnit; expiry_date: string };
type RecipeIngredient = { product_id: string; quantity_amount: number; quantity_unit: QuantityUnit };
type Recipe = {
  recipe_type: RecipeType;
  name: string;
  description: string;
  cuisine: string;
  prep_minutes: number;
  cook_minutes: number;
  ingredients: Array<RecipeIngredient & { name: string; category: string }>;
  instructions: string[];
};

const recipeSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    availability_note: { type: 'string' },
    recipes: {
      type: 'array', maxItems: 3,
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          recipe_type: { type: 'string', enum: ['indian', 'international', 'quick_easy'] },
          name: { type: 'string' }, description: { type: 'string' }, cuisine: { type: 'string' },
          prep_minutes: { type: 'integer', minimum: 0, maximum: 1440 },
          cook_minutes: { type: 'integer', minimum: 0, maximum: 1440 },
          ingredients: {
            type: 'array', minItems: 1,
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                product_id: { type: 'string' },
                quantity_amount: { type: 'number', minimum: 0 },
                quantity_unit: { type: 'string', enum: ['g', 'ml', 'pcs'] },
              }, required: ['product_id', 'quantity_amount', 'quantity_unit'],
            },
          },
          instructions: { type: 'array', minItems: 1, items: { type: 'string' } },
        },
        required: ['recipe_type', 'name', 'description', 'cuisine', 'prep_minutes', 'cook_minutes', 'ingredients', 'instructions'],
      },
    },
  }, required: ['availability_note', 'recipes'],
};

function badRequest(response: Response, message: string) {
  return response.status(400).json({ error: { code: 'INVALID_REQUEST', message } });
}

function localDateInZone(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

async function getAvailableInventory(request: Request): Promise<{ inventory: InventoryItem[]; today: string }> {
  const preferences = await request.userSupabase!
    .from('user_notification_preferences').select('timezone').maybeSingle();
  const preferredZone = preferences.data?.timezone ?? 'Asia/Kolkata';
  let today: string;
  try { today = localDateInZone(preferredZone); }
  catch { today = localDateInZone('Asia/Kolkata'); }
  const { data, error } = await request.userSupabase!
    .from('products')
    .select('id,name,category,quantity_amount,quantity_unit,expiry_date')
    .eq('status', 'active').gt('quantity_amount', 0).gte('expiry_date', today)
    .order('expiry_date', { ascending: true });
  if (error) throw error;
  return {
    today,
    inventory: (data ?? []).map(item => ({ ...item, quantity_amount: Number(item.quantity_amount) })),
  };
}

function isNonVegetarianItem(item: InventoryItem) {
  if (/^(meat & poultry|seafood)$/i.test(item.category.trim())) return true;
  return /\b(egg|eggs|chicken|beef|pork|lamb|mutton|goat|fish|seafood|shrimp|prawn|crab|lobster|oyster|clam|mussel|turkey|duck|bacon|ham|sausage|anchovy|gelatin)\b/i.test(item.name);
}

function extractResponseText(payload: any): string | null {
  for (const output of payload?.output ?? []) {
    for (const content of output?.content ?? []) {
      if (content.type === 'refusal') throw new Error('The recipe request could not be completed. Try a different meal category.');
      if (content.type === 'output_text' && typeof content.text === 'string') return content.text;
    }
  }
  return null;
}

function verifyRecipe(raw: any, inventoryById: Map<string, InventoryItem>): Recipe | null {
  if (!raw || !['indian', 'international', 'quick_easy'].includes(raw.recipe_type) ||
      typeof raw.name !== 'string' || typeof raw.description !== 'string' ||
      typeof raw.cuisine !== 'string' || !Number.isInteger(raw.prep_minutes) || !Number.isInteger(raw.cook_minutes) ||
      !Array.isArray(raw.ingredients) || raw.ingredients.length === 0 ||
      !Array.isArray(raw.instructions) || raw.instructions.length === 0) return null;

  const used = new Set<string>();
  const ingredients: Recipe['ingredients'] = [];
  for (const ingredient of raw.ingredients) {
    if (typeof ingredient.product_id !== 'string' || used.has(ingredient.product_id)) return null;
    const product = inventoryById.get(ingredient.product_id);
    const quantity = Number(ingredient.quantity_amount);
    if (!product || ingredient.quantity_unit !== product.quantity_unit || !Number.isFinite(quantity) || quantity <= 0 || quantity > product.quantity_amount) return null;
    if (typeof ingredient.quantity_amount !== 'number') return null;
    used.add(product.id);
    ingredients.push({ product_id: product.id, name: product.name, category: product.category, quantity_amount: quantity, quantity_unit: product.quantity_unit });
  }
  if (raw.instructions.some((step: unknown) => typeof step !== 'string' || step.trim().length === 0 || step.length > 1000)) return null;
  if (raw.name.length > 120 || raw.description.length > 1000 || raw.cuisine.length > 80) return null;
  return {
    recipe_type: raw.recipe_type,
    name: raw.name.trim(), description: raw.description.trim(), cuisine: raw.cuisine.trim(),
    prep_minutes: raw.prep_minutes, cook_minutes: raw.cook_minutes, ingredients,
    instructions: raw.instructions.map((step: string) => step.trim()),
  };
}

export async function suggestRecipes(request: Request, response: Response, next: NextFunction) {
  try {
    const mealCategory = request.body?.meal_category;
    if (!mealCategories.includes(mealCategory)) return badRequest(response, 'Choose Breakfast, Lunch, Dinner, or Snacks.');
    const servings = request.body?.servings;
    if (![1, 2, 3, 4].includes(servings)) return badRequest(response, 'Choose 1, 2, 3, or 4 servings.');
    const dietaryPreference = request.body?.dietary_preference;
    if (!['vegetarian', 'non_vegetarian'].includes(dietaryPreference)) return badRequest(response, 'Choose Vegetarian or Non-vegetarian.');
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return response.status(503).json({ error: { code: 'AI_NOT_CONFIGURED', message: 'Recipe suggestions are not configured yet. Add OPENAI_API_KEY to the server environment.' } });
    }

    const { inventory: availableInventory, today } = await getAvailableInventory(request);
    if (availableInventory.length === 0) {
      return response.status(200).json({ data: { meal_category: mealCategory, servings, dietary_preference: dietaryPreference, recipes: [], availability_note: 'There are no active, non-expired pantry items available to cook with.' } });
    }
    const inventory = dietaryPreference === 'vegetarian'
      ? availableInventory.filter(item => !isNonVegetarianItem(item))
      : availableInventory;
    if (inventory.length === 0) {
      return response.status(200).json({ data: { meal_category: mealCategory, servings, dietary_preference: dietaryPreference, recipes: [], availability_note: 'There are no active, non-expired vegetarian ingredients in your pantry for these suggestions.' } });
    }

    const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
    const openAiRequestBody = {
        model, store: false, max_output_tokens: 4500,
        instructions: [
          `Generate three distinct, practical recipes for the requested meal category using only the supplied inventory. Each recipe must serve exactly ${servings} adult${servings === 1 ? '' : 's'}; scale ingredient quantities for that total serving count.`,
          dietaryPreference === 'vegetarian'
            ? 'Every recipe must be vegetarian: do not use meat, poultry, seafood, fish, or eggs. Dairy ingredients are acceptable if present in inventory.'
            : 'Recipes may be vegetarian or non-vegetarian, but may only use supplied inventory items.',
          'Aim to provide one recipe of each recipe_type: indian (traditional or Indian-inspired), international (non-Indian cuisine such as Italian, Continental, Mexican, or Chinese), and quick_easy (minimal effort, few ingredients, preferably under 15 minutes total).',
          'Make the recipes meaningfully different in dish, flavor profile, and preparation. Prioritize taste, practicality, and realistic ingredient combinations. Write clear, beginner-friendly steps.',
          'Evaluate each recipe independently against the full supplied inventory because the user will choose only one. Do not reserve or subtract ingredients for other suggestions.',
          'If one requested recipe type is not feasible, substitute another practical and meaningfully different recipe that fits the inventory, label it with its truthful recipe_type, and explain the missing category/substitution in availability_note.',
          'Return fewer than three recipes only when the inventory genuinely cannot support three practical, meaningfully different options; briefly explain the limiting ingredients in availability_note.',
          'Every ingredient must be selected from the inventory by its exact product_id. Do not add salt, oil, water, garnishes, seasonings, or any other assumed pantry staple unless listed.',
          'Use each item’s exact tracked unit (g, ml, or pcs). Never convert between units or estimate a different unit. Each required quantity must be greater than zero and no greater than that item’s available quantity.',
          'Prioritize items with the earliest expiry date, while still proposing sensible meals. Do not use expired items.',
          'Instructions must not require ingredients absent from each recipe ingredient list. Avoid adding quantities or ingredient names to instructions that contradict the ingredient list.',
          `Today in the account timezone is ${today}. Requested meal category: ${mealCategory}.`,
        ].join(' '),
        input: JSON.stringify({ meal_category: mealCategory, servings, dietary_preference: dietaryPreference, inventory }),
        text: { format: { type: 'json_schema', name: 'pantry_recipe_suggestions', strict: true, schema: recipeSchema } },
    };
    // Inventory can contain private household data, so only show the outbound
    // payload in local development. The API key and Authorization header are never logged.
    if (process.env.NODE_ENV !== 'production') {
      console.log('[OpenAI] Outbound recipe request body (credentials excluded):', JSON.stringify(openAiRequestBody, null, 2));
    }
    const aiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(openAiRequestBody),
      signal: AbortSignal.timeout(30_000),
    });
    if (!aiResponse.ok) {
      const detail = await aiResponse.json().catch(() => ({})) as any;
      const status = aiResponse.status === 429 ? 503 : 502;
      return response.status(status).json({ error: { code: aiResponse.status === 429 ? 'AI_RATE_LIMITED' : 'AI_PROVIDER_ERROR', message: detail.error?.message || 'Recipe suggestions are temporarily unavailable.' } });
    }
    const payload = await aiResponse.json() as any;
    if (payload.status === 'incomplete') {
      return response.status(502).json({ error: { code: 'AI_INCOMPLETE', message: 'The recipe response was incomplete. Please try again.' } });
    }
    const text = extractResponseText(payload);
    if (!text) return response.status(502).json({ error: { code: 'AI_INVALID_RESPONSE', message: 'The recipe service returned no suggestions. Please try again.' } });
    let generated: any;
    try { generated = JSON.parse(text); }
    catch { return response.status(502).json({ error: { code: 'AI_INVALID_RESPONSE', message: 'The recipe service returned an unreadable response. Please try again.' } }); }

    const inventoryById = new Map(inventory.map(item => [item.id, item]));
    const candidates = Array.isArray(generated.recipes) ? generated.recipes.slice(0, 3) : [];
    const recipes = candidates.map((item: unknown) => verifyRecipe(item, inventoryById)).filter((item: Recipe | null): item is Recipe => item !== null);
    const discarded = candidates.length - recipes.length;
    let availabilityNote = typeof generated.availability_note === 'string' ? generated.availability_note.trim().slice(0, 500) : '';
    if (discarded > 0) availabilityNote = [availabilityNote, 'Some suggestions were omitted because their ingredients or quantities did not match your available inventory.'].filter(Boolean).join(' ');
    if (candidates.length > 0 && recipes.length === 0 && !availabilityNote) availabilityNote = 'No safe suggestions could be verified against your current inventory. Please try again.';
    const result = { meal_category: mealCategory, servings, dietary_preference: dietaryPreference, recipes, availability_note: availabilityNote };
    if (process.env.NODE_ENV !== 'production') {
      return response.status(200).json({ data: result, debug: { openai_request_body: openAiRequestBody } });
    }
    return response.status(200).json({ data: result });
  } catch (error) { next(error); }
}

function validateRecipePayload(body: any): { mealCategory: MealCategory; recipe: any; rating: number | null; feedback: string | null; modifications: string | null } | null {
  if (!body || typeof body !== 'object' || !mealCategories.includes(body.meal_category) || !body.recipe || typeof body.recipe !== 'object') return null;
  const recipe = body.recipe;
  if (!['indian', 'international', 'quick_easy'].includes(recipe.recipe_type) ||
      typeof recipe.name !== 'string' || !recipe.name.trim() || recipe.name.length > 120 ||
      typeof recipe.description !== 'string' || recipe.description.length > 1000 ||
      typeof recipe.cuisine !== 'string' || !recipe.cuisine.trim() || recipe.cuisine.length > 80 ||
      !Number.isInteger(recipe.prep_minutes) || recipe.prep_minutes < 0 || recipe.prep_minutes > 1440 ||
      !Number.isInteger(recipe.cook_minutes) || recipe.cook_minutes < 0 || recipe.cook_minutes > 1440 ||
      !Array.isArray(recipe.ingredients) || recipe.ingredients.length < 1 || recipe.ingredients.length > 40 ||
      !Array.isArray(recipe.instructions) || recipe.instructions.length < 1 || recipe.instructions.length > 30 ||
      recipe.instructions.some((step: unknown) => typeof step !== 'string' || !step.trim() || step.length > 1000)) return null;

  const rating = body.rating === undefined || body.rating === null || body.rating === '' ? null : Number(body.rating);
  if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) return null;
  const feedback = body.feedback === undefined || body.feedback === '' ? null : body.feedback;
  const modifications = body.modifications === undefined || body.modifications === '' ? null : body.modifications;
  if ((feedback !== null && (typeof feedback !== 'string' || feedback.length > 1000)) ||
      (modifications !== null && (typeof modifications !== 'string' || modifications.length > 1000))) return null;

  const seen = new Set<string>();
  for (const ingredient of recipe.ingredients) {
    if (!ingredient || typeof ingredient.product_id !== 'string' || seen.has(ingredient.product_id) ||
        typeof ingredient.name !== 'string' || !ingredient.name.trim() || ingredient.name.length > 120 ||
        typeof ingredient.category !== 'string' || !ingredient.category.trim() || ingredient.category.length > 60 ||
        typeof ingredient.quantity_amount !== 'number' || !Number.isFinite(ingredient.quantity_amount) || ingredient.quantity_amount <= 0 ||
        !['g', 'ml', 'pcs'].includes(ingredient.quantity_unit)) return null;
    seen.add(ingredient.product_id);
  }
  return { mealCategory: body.meal_category, recipe, rating, feedback, modifications };
}

export async function saveCookedRecipe(request: Request, response: Response, next: NextFunction) {
  try {
    const validated = validateRecipePayload(request.body);
    if (!validated) return badRequest(response, 'The recipe details or optional feedback are invalid.');

    const ids = validated.recipe.ingredients.map((item: RecipeIngredient) => item.product_id);
    const { data: products, error: productsError } = await request.userSupabase!
      .from('products').select('id,name,category,quantity_amount,quantity_unit,status,expiry_date').in('id', ids);
    if (productsError) return next(productsError);
    const ownedProducts = new Map((products ?? []).map(item => [item.id, item]));
    if (ids.some((id: string) => !ownedProducts.has(id))) return badRequest(response, 'This recipe includes an item outside your pantry. Generate it again from your current inventory.');

    const { inventory: availableInventory } = await getAvailableInventory(request);
    const availableById = new Map(availableInventory.map(item => [item.id, item]));
    if (validated.recipe.ingredients.some((item: RecipeIngredient) => {
      const available = availableById.get(item.product_id);
      return !available || item.quantity_unit !== available.quantity_unit || item.quantity_amount > available.quantity_amount;
    })) return badRequest(response, 'The pantry quantity changed. Generate the recipe again before saving it.');

    const recipe = validated.recipe;
    const { data, error } = await request.userSupabase!
      .from('cooked_recipes')
      .insert({
        user_id: request.user!.id,
        recipe_name: recipe.name.trim(),
        description: recipe.description.trim(),
        cuisine: recipe.cuisine.trim(),
        meal_category: validated.mealCategory.toLowerCase(),
        prep_minutes: recipe.prep_minutes,
        cook_minutes: recipe.cook_minutes,
        ingredients: recipe.ingredients.map((item: RecipeIngredient) => {
          const product = ownedProducts.get(item.product_id)!;
          return { product_id: product.id, ingredient_name: product.name, category: product.category, quantity_amount: item.quantity_amount, quantity_unit: item.quantity_unit };
        }),
        instructions: recipe.instructions.map((step: string) => step.trim()),
        rating: validated.rating,
        feedback: validated.feedback,
        modifications: validated.modifications,
      })
      .select('*').single();
    if (error) return next(error);
    return response.status(201).json({ data });
  } catch (error) { next(error); }
}

export async function getCookedRecipes(request: Request, response: Response, next: NextFunction) {
  try {
    const { data, error } = await request.userSupabase!
      .from('cooked_recipes').select('*').order('cooked_at', { ascending: false }).limit(100);
    if (error) return next(error);
    return response.status(200).json({ data: data ?? [] });
  } catch (error) { next(error); }
}
