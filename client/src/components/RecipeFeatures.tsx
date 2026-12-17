import { useEffect, useState } from 'react';

export type MealCategory = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
type RecipeType = 'indian' | 'international' | 'quick_easy';
type DietaryPreference = 'vegetarian' | 'non_vegetarian';
export type RecipeIngredient = { product_id: string; name: string; category: string; quantity_amount: number; quantity_unit: 'g' | 'ml' | 'pcs' };
export type Recipe = {
  recipe_type: RecipeType;
  name: string;
  description: string;
  cuisine: string;
  prep_minutes: number;
  cook_minutes: number;
  ingredients: RecipeIngredient[];
  instructions: string[];
};
type SuggestionResponse = { meal_category: MealCategory; servings: number; dietary_preference: DietaryPreference; recipes: Recipe[]; availability_note: string };
type CookedRecipe = {
  id: string;
  recipe_name: string;
  meal_category: Lowercase<MealCategory>;
  cooked_at: string;
  rating: number | null;
  feedback: string | null;
  modifications: string | null;
  ingredients: Array<{ product_id: string; ingredient_name: string; category: string; quantity_amount?: number; quantity_unit?: 'g' | 'ml' | 'pcs'; quantity_grams?: number }>;
  instructions: string[];
  prep_minutes: number;
  cook_minutes: number;
  description: string;
  cuisine: string;
};

const mealCategories: MealCategory[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const recipeTypeLabels: Record<RecipeType, string> = {
  indian: 'Indian',
  international: 'International',
  quick_easy: 'Quick & Easy',
};

async function apiRequest<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1/recipes${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, ...init.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? 'Could not complete the recipe request.');
  if (body?.debug?.openai_request_body) {
    console.log('[OpenAI] Outbound request payload (local development):', body.debug.openai_request_body);
  }
  return body.data as T;
}

export function SuggestFoodModal({ open, accessToken, onClose }: { open: boolean; accessToken: string; onClose: () => void }) {
  const [mealCategory, setMealCategory] = useState<MealCategory>('Breakfast');
  const [servings, setServings] = useState(1);
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>('vegetarian');
  const [suggesting, setSuggesting] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResponse | null>(null);
  const [error, setError] = useState('');
  const [ratings, setRatings] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [modifications, setModifications] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (open) return;
    setResult(null); setError(''); setRatings({}); setFeedback({}); setModifications({}); setSaved({});
  }, [open]);

  if (!open) return null;

  async function suggest() {
    setSuggesting(true); setError(''); setResult(null); setSaved({}); setRatings({}); setFeedback({}); setModifications({});
    try {
      setResult(await apiRequest<SuggestionResponse>('/suggest', accessToken, { method: 'POST', body: JSON.stringify({ meal_category: mealCategory, servings, dietary_preference: dietaryPreference }) }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not suggest recipes.'); }
    finally { setSuggesting(false); }
  }

  async function markCooked(recipe: Recipe, index: number) {
    setSavingId(String(index)); setError('');
    try {
      await apiRequest<CookedRecipe>('/history', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          meal_category: mealCategory,
          recipe,
          rating: ratings[index] || null,
          feedback: feedback[index]?.trim() || null,
          modifications: modifications[index]?.trim() || null,
        }),
      });
      setSaved(previous => ({ ...previous, [index]: true }));
      window.dispatchEvent(new Event('pantrykeeper:recipe-saved'));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this cooked recipe.'); }
    finally { setSavingId(null); }
  }

  return <div className="modal-backdrop recipe-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !suggesting && !savingId) onClose(); }}>
    <section className="modal recipe-modal" role="dialog" aria-modal="true" aria-labelledby="suggest-food-title">
      <div className="modal-heading"><div><p className="eyebrow">FROM YOUR PANTRY</p><h2 id="suggest-food-title">Suggest Food</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div>
      {!result && <>
        <p className="intro">Choose a meal and get ideas using food you have on hand.</p>
        <div className="meal-options" role="group" aria-label="Meal category">{mealCategories.map(category => <button key={category} type="button" aria-pressed={mealCategory === category} className={mealCategory === category ? 'selected' : ''} onClick={() => setMealCategory(category)}>{category}</button>)}</div>
        <div className="recipe-preferences">
          <label>Servings<select value={servings} onChange={event => setServings(Number(event.target.value))}><option value={1}>1 person</option><option value={2}>2 people</option><option value={3}>3 people</option><option value={4}>4 people</option></select></label>
          <fieldset className="diet-options"><legend>Preference</legend><label><input type="radio" name="dietary-preference" value="vegetarian" checked={dietaryPreference === 'vegetarian'} onChange={() => setDietaryPreference('vegetarian')} /> Vegetarian</label><label><input type="radio" name="dietary-preference" value="non_vegetarian" checked={dietaryPreference === 'non_vegetarian'} onChange={() => setDietaryPreference('non_vegetarian')} /> Non-vegetarian</label></fieldset>
        </div>
        <button type="button" className="suggest-submit" disabled={suggesting} onClick={suggest}>{suggesting && <span className="loading-spinner" aria-hidden="true" />}{suggesting ? 'Finding recipes…' : 'Suggest Meal'}</button>
      </>}
      {error && <p className="recipe-error" role="alert">{error}</p>}
      {result && <div className="recipe-results">
        <div className="section-title"><div><p className="eyebrow">{result.meal_category.toUpperCase()}</p><h3>Recipe ideas</h3></div><button type="button" className="text-button" disabled={suggesting} onClick={suggest}>{suggesting ? 'Refreshing…' : 'Try again'}</button></div>
        {result.availability_note && <p className="recipe-note">{result.availability_note}</p>}
        {result.recipes.length === 0 && <div className="empty"><strong>No recipes this time</strong><p>Add a few active ingredients to your pantry and try again.</p></div>}
        {result.recipes.map((recipe, index) => <article className="recipe-card" key={`${recipe.name}-${index}`}>
          <div className="recipe-title"><div><p className="eyebrow"><span className="recipe-type-label">{recipeTypeLabels[recipe.recipe_type]}</span> {recipe.cuisine} · {recipe.prep_minutes + recipe.cook_minutes} min · serves {result.servings} · {result.dietary_preference === 'vegetarian' ? 'Vegetarian' : 'Non-vegetarian'}</p><h3>{recipe.name}</h3></div></div>
          <p className="recipe-description">{recipe.description}</p>
          <p className="recipe-times">Prep {recipe.prep_minutes} min <span>·</span> Cook {recipe.cook_minutes} min</p>
          <h4>Ingredients</h4><ul className="recipe-ingredients">{recipe.ingredients.map(item => <li key={item.product_id}><span>{item.name}</span><strong>{item.quantity_amount} {item.quantity_unit}</strong></li>)}</ul>
          <h4>Method</h4><ol className="recipe-steps">{recipe.instructions.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol>
          <div className="cooked-feedback">
            <label>Rating (optional)<select value={ratings[index] ?? ''} onChange={event => setRatings(current => ({ ...current, [index]: event.target.value }))}><option value="">Skip for now</option>{[1, 2, 3, 4, 5].map(rating => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label>
            <label>Feedback (optional)<textarea rows={2} maxLength={1000} value={feedback[index] ?? ''} onChange={event => setFeedback(current => ({ ...current, [index]: event.target.value }))} placeholder="How did it taste?" /></label>
            <label>Changes you made (optional)<textarea rows={2} maxLength={1000} value={modifications[index] ?? ''} onChange={event => setModifications(current => ({ ...current, [index]: event.target.value }))} placeholder="Any substitutions or adjustments?" /></label>
          </div>
          <button type="button" className="cooked-button" disabled={Boolean(savingId) || saved[index]} onClick={() => markCooked(recipe, index)}>{savingId === String(index) && <span className="loading-spinner" aria-hidden="true" />}{saved[index] ? 'Saved to cooked recipes' : savingId === String(index) ? 'Saving…' : 'I Cooked This'}</button>
        </article>)}
        <button type="button" className="secondary recipe-back" onClick={() => { setResult(null); setError(''); }}>Choose another meal</button>
      </div>}
    </section>
  </div>;
}

export function CookedRecipeHistory({ accessToken, onSuggest }: { accessToken: string; onSuggest: () => void }) {
  const [recipes, setRecipes] = useState<CookedRecipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true); setError('');
      apiRequest<CookedRecipe[]>('/history', accessToken)
        .then(data => { if (active) setRecipes(data); })
        .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load cooked recipes.'); })
        .finally(() => { if (active) setLoading(false); });
    };
    load();
    window.addEventListener('pantrykeeper:recipe-saved', load);
    return () => { active = false; window.removeEventListener('pantrykeeper:recipe-saved', load); };
  }, [accessToken]);

  return <section className="section cooked-history">
    <div className="welcome"><div><p className="eyebrow">YOUR KITCHEN NOTES</p><h1>Cooked recipes</h1></div><button type="button" className="add-button" onClick={onSuggest}>Suggest Food</button></div>
    {loading ? <p className="hint">Loading your recipes…</p> : error ? <div className="empty" role="alert"><strong>Couldn’t load recipe history</strong><p>{error}</p></div> : recipes.length === 0 ? <div className="empty"><strong>No cooked recipes yet</strong><p>When you make a suggestion, choose “I Cooked This” to save it here.</p></div> : <div className="history-list">
      {recipes.map(recipe => <details className="history-card" key={recipe.id}>
        <summary><span><strong>{recipe.recipe_name}</strong><small>{recipe.cuisine} · {recipe.meal_category} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(recipe.cooked_at))}</small></span><span className="history-rating">{recipe.rating ? `${recipe.rating}/5` : ''}</span></summary>
        <div className="history-body"><p>{recipe.description}</p><p className="recipe-times">Prep {recipe.prep_minutes} min · Cook {recipe.cook_minutes} min</p><h4>Ingredients</h4><ul className="recipe-ingredients">{recipe.ingredients.map((item, index) => <li key={`${item.product_id}-${index}`}><span>{item.ingredient_name}</span><strong>{item.quantity_amount ?? item.quantity_grams} {item.quantity_unit ?? 'g'}</strong></li>)}</ul><h4>Method</h4><ol className="recipe-steps">{recipe.instructions.map((step, index) => <li key={index}>{step}</li>)}</ol>{recipe.feedback && <p><strong>Feedback:</strong> {recipe.feedback}</p>}{recipe.modifications && <p><strong>Changes:</strong> {recipe.modifications}</p>}</div>
      </details>)}
    </div>}
  </section>;
}
