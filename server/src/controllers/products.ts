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
    const { name, category, purchase_date, expiry_date, notes } = request.body;
    const quantityAmount = request.body.quantity_amount ?? request.body.quantity_grams;
    const quantityUnit = request.body.quantity_unit ?? 'g';
    const { data, error } = await request.userSupabase!
      .from('products')
      .insert({ name: name.trim(), category: category.trim(), quantity_amount: quantityAmount, quantity_unit: quantityUnit, quantity_grams: quantityUnit === 'g' ? quantityAmount : null, purchase_date, expiry_date, notes: notes ?? null, user_id: request.user!.id })
      .select('*').single();
    if (error) return next(error);
    response.status(201).json({ data });
  } catch (error) { next(error); }
}

export async function updateProduct(request: Request, response: Response, next: NextFunction) {
  try {
    const { name, category, purchase_date, expiry_date, notes, status } = request.body;
    const updates = Object.fromEntries(Object.entries({ name, category, purchase_date, expiry_date, notes, status }).filter(([, value]) => value !== undefined)) as Record<string, unknown>;
    if (request.body.quantity_amount !== undefined) {
      updates.quantity_amount = request.body.quantity_amount;
      updates.quantity_unit = request.body.quantity_unit;
      updates.quantity_grams = request.body.quantity_unit === 'g' ? request.body.quantity_amount : null;
    } else if (request.body.quantity_grams !== undefined) {
      updates.quantity_amount = request.body.quantity_grams;
      updates.quantity_unit = 'g';
      updates.quantity_grams = request.body.quantity_grams;
    }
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
