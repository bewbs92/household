import type { Request, Response, NextFunction } from 'express';
import { createUserSupabaseClient } from '../lib/supabase.js';

export async function listProducts(request: Request, response: Response, next: NextFunction) {
  try {
    const { data, error } = await request.userSupabase!
      .from('products')
      .select('*')
      .order('expiry_date', { ascending: true });
    if (error) return next(error);
    response.status(200).json({ data });
  } catch (error) { next(error); }
}

export async function createProduct(request: Request, response: Response, next: NextFunction) {
  try {
    const { name, category, quantity_grams, purchase_date, expiry_date, notes } = request.body;
    const { data, error } = await request.userSupabase!
      .from('products')
      .insert({ name: name.trim(), category: category.trim(), quantity_grams, purchase_date, expiry_date, notes: notes ?? null, user_id: request.user!.id })
      .select('*').single();
    if (error) return next(error);
    response.status(201).json({ data });
  } catch (error) { next(error); }
}

export async function updateProduct(request: Request, response: Response, next: NextFunction) {
  try {
    const { name, category, quantity_grams, purchase_date, expiry_date, notes, status } = request.body;
    const updates = Object.fromEntries(Object.entries({ name, category, quantity_grams, purchase_date, expiry_date, notes, status }).filter(([, value]) => value !== undefined));
    if (typeof updates.name === 'string') updates.name = updates.name.trim();
    if (typeof updates.category === 'string') updates.category = updates.category.trim();
    const { data, error } = await request.userSupabase!
      .from('products').update(updates).eq('id', request.params.id).select('*').maybeSingle();
    if (error) return next(error);
    if (!data) return response.status(404).json({ error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' } });
    response.status(200).json({ data });
  } catch (error) { next(error); }
}

export async function deleteProduct(request: Request, response: Response, next: NextFunction) {
  try {
    const { data, error } = await request.userSupabase!
      .from('products').delete().eq('id', request.params.id).select('id').maybeSingle();
    if (error) return next(error);
    if (!data) return response.status(404).json({ error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' } });
    response.status(204).end();
  } catch (error) { next(error); }
}

export function authenticatedClientFromRequest(request: Request) {
  if (!request.accessToken) throw new Error('Authenticated user token is missing.');
  return createUserSupabaseClient(request.accessToken);
}
