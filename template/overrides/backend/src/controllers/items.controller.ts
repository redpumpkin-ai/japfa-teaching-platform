import type { RequestHandler } from 'express'
import { notImplemented } from '../utils/http-error.js'

/** TODO-D2-BE-02 | Express controllers
 * Read req.query/params/body, call items.service functions, and return {data,message}
 * with 200/201/204 status codes. Forward errors with next(error).
 * Verify: npm run test:workshop -w backend -- items-controller
 */

export const listItemsController: RequestHandler = (_req, _res, next) => {
  // Pseudocode:
  // 1. Read the search and status query parameters from the request.
  // 2. Call listItems() in the service with both filters.
  // 3. Return status 200 with { data, message }.
  // 4. If an error occurs, forward it to the error handler with next(error).
  next(notImplemented('TODO-D2-BE-02'))
}

export const getItemController: RequestHandler = (_req, _res, next) => {
  // Pseudocode:
  // 1. Convert req.params.id into a number.
  // 2. Ensure the id is a positive integer; otherwise, create an HttpError 400.
  // 3. Call findItemById() in the service.
  // 4. Return status 200 with { data, message }.
  // 5. If an error occurs, forward it to the error handler with next(error).
  next(notImplemented('TODO-D2-BE-02'))
}

export const createItemController: RequestHandler = (_req, _res, next) => {
  // Pseudocode:
  // 1. Validate req.body using validateItemInput().
  // 2. If it is invalid, create an HttpError 400 containing the validation messages.
  // 3. Call createItem() with the validated value.
  // 4. Return status 201 with { data, message }.
  // 5. If an error occurs, forward it to the error handler with next(error).
  next(notImplemented('TODO-D2-BE-02'))
}

export const updateItemController: RequestHandler = (_req, _res, next) => {
  // Pseudocode:
  // 1. Parse and validate req.params.id as in the detail controller.
  // 2. Validate req.body using validatePartialItemInput().
  // 3. Reject an empty body or invalid fields with an HttpError 400.
  // 4. Call updateItem() with the id and validated value.
  // 5. Return status 200 with { data, message }.
  // 6. If an error occurs, forward it to the error handler with next(error).
  next(notImplemented('TODO-D2-BE-02'))
}

export const deleteItemController: RequestHandler = (_req, _res, next) => {
  // Pseudocode:
  // 1. Parse and validate req.params.id.
  // 2. Call deactivateItem() in the service.
  // 3. End the response with status 204 and no response body.
  // 4. If an error occurs, forward it to the error handler with next(error).
  next(notImplemented('TODO-D2-BE-02'))
}
