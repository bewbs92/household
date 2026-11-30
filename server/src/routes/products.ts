import { Router } from 'express';
import { createProduct, deleteProduct, listProducts, updateProduct } from '../controllers/products.js';
import { requireAuth } from '../middleware/require-auth.js';
import { validateProductBody } from '../middleware/validate-product.js';

export const productsRouter = Router();

productsRouter.use(requireAuth);
productsRouter.get('/', listProducts);
productsRouter.post('/', validateProductBody(), createProduct);
productsRouter.patch('/:id', validateProductBody(true), updateProduct);
productsRouter.delete('/:id', deleteProduct);
