import type { ItemInput } from '../types/items.js'
import type { ItemRow } from '../queries/items.queries.js'
import { notImplemented } from '../utils/http-error.js'

export type ItemStatus = 'healthy' | 'low' | 'out'
export type InventoryItem = {
  id: number
  sku: string
  name: string
  category: string
  unit: string
  openingStock: number
  minimumStock: number
  currentStock: number
  isActive: boolean
  status: ItemStatus
  createdAt: string
  updatedAt: string
}

/** TODO-D2-BE-03 | Map a database row into the service response shape. */
const mapItemRow = (_row: ItemRow): InventoryItem => {
  // Pseudocode:
  // 1. Determine the item status from currentStock and minimumStock.
  // 2. Use out when currentStock <= 0.
  // 3. Otherwise, use low when currentStock <= minimumStock.
  // 4. Use healthy for all remaining stock levels.
  // 5. Return an InventoryItem with isActive converted from SQLite's 0/1 to boolean.
  throw notImplemented('TODO-D2-BE-03')
}

/** TODO-D2-BE-03 | SQLite CRUD service
 * Use the database helpers in ../queries/items.queries.ts, then map rows and apply
 * filters, CRUD errors, not-found errors, and soft-delete rules in this service.
 * Verify: npm run test:workshop -w backend -- items-service
 */
export async function listItems(
  _filters: { search?: string; status?: string } = {},
): Promise<InventoryItem[]> {
  // Pseudocode:
  // 1. Retrieve database rows through getItemsFromDatabase(_filters.search).
  // 2. Map each ItemRow into an InventoryItem through mapItemRow().
  // 3. If a valid status filter is provided, keep only items with that status.
  // 4. Return the item list.
  throw notImplemented('TODO-D2-BE-03')
}
export async function findItemById(_id: number): Promise<InventoryItem> {
  // Pseudocode:
  // 1. Retrieve one row through getItemByIdFromDatabase(_id).
  // 2. If the row is not found, throw an HttpError 404.
  // 3. Map the row into an InventoryItem using the same status rules as listItems().
  // 4. Return the item.
  throw notImplemented('TODO-D2-BE-03')
}
export async function createItem(_input: ItemInput): Promise<InventoryItem> {
  // Pseudocode:
  // 1. Insert the input through insertItemIntoDatabase().
  // 2. Retrieve the item using the inserted id so the output shape remains consistent.
  // 3. If the SKU violates the unique constraint, convert it into an HttpError 409.
  // 4. Rethrow other errors so the error middleware can handle them.
  throw notImplemented('TODO-D2-BE-03')
}
export async function updateItem(_id: number, _input: Partial<ItemInput>): Promise<InventoryItem> {
  // Pseudocode:
  // 1. Ensure the item exists using findItemById().
  // 2. Update the provided fields through updateItemInDatabase().
  // 3. If no fields were updated, throw an HttpError 400.
  // 4. Retrieve and return the item after the update.
  // 5. Convert an SKU unique-constraint error into an HttpError 409.
  throw notImplemented('TODO-D2-BE-03')
}
export async function deactivateItem(_id: number): Promise<void> {
  // Pseudocode:
  // 1. Ensure the item exists using findItemById(); that function handles the 404 case.
  // 2. Count its movement history through countItemMovementsInDatabase().
  // 3. If movements exist, soft-delete it through deactivateItemInDatabase().
  // 4. If no movements exist, hard-delete it through deleteItemFromDatabase().
  throw notImplemented('TODO-D2-BE-03')
}
