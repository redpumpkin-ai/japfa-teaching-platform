import { Router } from 'express'
import { notImplemented } from '../utils/http-error.js'

export const itemsRouter = Router()
/** TODO-D2-BE-01 | Express Router
 * Register GET /, GET /:id, POST /, PATCH /:id, DELETE /:id using the exported
 * controllers in ../controllers/items.controller.ts. Input: HTTP request; output: controller response.
 * This placeholder keeps API mode explicit and safe until the routes are implemented.
 * Verify: npm run test:workshop -w backend -- items-routes
 */

// Pseudocode:
// 1. Import all five item controllers from items.controller.ts.
// 2. Register GET / to retrieve the item list.
// 3. Register GET /:id to retrieve an item detail.
// 4. Register POST / to create a new item.
// 5. Register PATCH /:id to partially update an item.
// 6. Register DELETE /:id to deactivate or delete an item.
// 7. Remove the placeholder below after all routes are registered.
itemsRouter.use((_req, _res, next) => next(notImplemented('TODO-D2-BE-01')))
