import { and, asc, eq, sql } from "drizzle-orm";
import { toNumericString, toRupiahNumber } from "@/lib/db/mappers";
import { products, type ProductRow } from "@/lib/db/schema";
import type { DbOrTx, DbTx } from "./workspaces";

export async function listProductsByWorkspace(
  db: DbOrTx,
  workspaceId: string,
): Promise<ProductRow[]> {
  return db
    .select()
    .from(products)
    .where(eq(products.workspaceId, workspaceId))
    .orderBy(asc(products.name));
}

export async function findProductByName(
  db: DbOrTx,
  workspaceId: string,
  name: string,
): Promise<ProductRow | null> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.name, name)))
    .limit(1);
  return row ?? null;
}

const PRODUCT_UPSERT_BATCH_SIZE = 500;

export async function upsertProductsFromSalesRows(
  tx: DbTx,
  workspaceId: string,
  rows: Array<{ produk: string; hargaSatuan: number; isDuplicate: boolean }>,
): Promise<void> {
  if (rows.length === 0) return;

  const deduped = new Map<string, { salePrice: string; shouldUpdate: boolean }>();
  for (const row of rows) {
    const priceStr = toNumericString(row.hargaSatuan);
    const prev = deduped.get(row.produk);
    if (!prev) {
      deduped.set(row.produk, { salePrice: priceStr, shouldUpdate: !row.isDuplicate });
    } else if (!row.isDuplicate) {
      deduped.set(row.produk, { salePrice: priceStr, shouldUpdate: true });
    }
  }

  const now = new Date();
  const insertOnly: Array<typeof products.$inferInsert> = [];
  const upsertUpdate: Array<typeof products.$inferInsert> = [];

  for (const [name, entry] of deduped.entries()) {
    const payload: typeof products.$inferInsert = {
      workspaceId,
      name,
      hpp: null,
      salePrice: entry.salePrice,
      createdAt: now,
      updatedAt: now,
    };
    // Only non-duplicate rows update existing sale prices; HPP and previousPrice stay untouched.
    if (entry.shouldUpdate) {
      upsertUpdate.push(payload);
    } else {
      insertOnly.push(payload);
    }
  }

  for (let i = 0; i < insertOnly.length; i += PRODUCT_UPSERT_BATCH_SIZE) {
    await tx
      .insert(products)
      .values(insertOnly.slice(i, i + PRODUCT_UPSERT_BATCH_SIZE))
      .onConflictDoNothing({ target: [products.workspaceId, products.name] });
  }

  for (let i = 0; i < upsertUpdate.length; i += PRODUCT_UPSERT_BATCH_SIZE) {
    await tx
      .insert(products)
      .values(upsertUpdate.slice(i, i + PRODUCT_UPSERT_BATCH_SIZE))
      .onConflictDoUpdate({
        target: [products.workspaceId, products.name],
        set: {
          salePrice: sql`excluded.sale_price`,
          updatedAt: now,
        },
      });
  }
}

export async function saveProductHppRow(
  tx: DbTx,
  params: {
    workspaceId: string;
    name: string;
    hpp: number;
    fallbackSalePrice: number;
  },
): Promise<{
  product: ProductRow;
  beforeHpp: number | null;
  afterHpp: number;
}> {
  const now = new Date();
  const roundedHpp = Math.round(params.hpp);
  const hppStr = toNumericString(roundedHpp);
  const existing = await findProductByName(tx, params.workspaceId, params.name);

  if (existing) {
    const beforeHpp = existing.hpp !== null ? toRupiahNumber(existing.hpp) : null;
    const [updated] = await tx
      .update(products)
      .set({ hpp: hppStr, updatedAt: now })
      .where(eq(products.id, existing.id))
      .returning();
    return { product: updated, beforeHpp, afterHpp: roundedHpp };
  }

  const [inserted] = await tx
    .insert(products)
    .values({
      workspaceId: params.workspaceId,
      name: params.name,
      hpp: hppStr,
      salePrice: toNumericString(Math.round(params.fallbackSalePrice)),
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return { product: inserted, beforeHpp: null, afterHpp: roundedHpp };
}

export async function updateProductPrice(
  tx: DbTx,
  workspaceId: string,
  productId: string,
  newPrice: number,
): Promise<{ beforePrice: number; afterPrice: number; product: ProductRow }> {
  const [existing] = await tx
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.id, productId)))
    .limit(1);
  if (!existing) {
    throw new Error(`Produk "${productId}" tidak ditemukan.`);
  }
  const beforePrice = toRupiahNumber(existing.salePrice);
  const afterPrice = Math.round(newPrice);
  const [updated] = await tx
    .update(products)
    .set({
      previousPrice: existing.salePrice,
      salePrice: toNumericString(afterPrice),
      updatedAt: new Date(),
    })
    .where(eq(products.id, productId))
    .returning();

  return { beforePrice, afterPrice, product: updated };
}

export async function restoreProductPrice(
  tx: DbTx,
  workspaceId: string,
  productId: string,
  previousPrice: number,
): Promise<void> {
  await tx
    .update(products)
    .set({
      salePrice: toNumericString(Math.round(previousPrice)),
      updatedAt: new Date(),
    })
    .where(and(eq(products.workspaceId, workspaceId), eq(products.id, productId)));
}
