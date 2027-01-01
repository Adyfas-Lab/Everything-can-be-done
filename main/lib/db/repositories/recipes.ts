import { and, desc, eq, sql } from "drizzle-orm";
import type { QuerySpec } from "@/lib/data/types";
import { toIso } from "@/lib/db/mappers";
import { recipes, type RecipeRow } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export type ThreadRecipeDto = {
  id: string;
  workspaceId: string;
  threadId: string;
  name: string;
  description: string;
  spec: QuerySpec;
  outputColumns: string[];
  version: number;
  createdBy: "agent" | "user";
  createdAt: string;
  updatedAt: string;
};

function mapRecipe(row: RecipeRow): ThreadRecipeDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    threadId: row.threadId,
    name: row.name,
    description: row.description,
    spec: row.spec as QuerySpec,
    outputColumns: (row.outputColumns as string[]) ?? [],
    version: row.version,
    createdBy: row.createdBy === "user" ? "user" : "agent",
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export async function saveThreadRecipe(
  db: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    name: string;
    description: string;
    spec: QuerySpec;
    outputColumns: string[];
    createdBy: "agent" | "user";
  },
): Promise<ThreadRecipeDto> {
  const safeName = input.name.trim().slice(0, 120);
  const [maxRow] = await db
    .select({
      maxVersion: sql<number>`coalesce(max(${recipes.version}), 0)`,
    })
    .from(recipes)
    .where(
      and(
        eq(recipes.threadId, input.threadId),
        sql`lower(${recipes.name}) = ${safeName.toLowerCase()}`,
      ),
    );

  const nextVersion = Number(maxRow?.maxVersion ?? 0) + 1;
  const now = new Date();
  const [inserted] = await db
    .insert(recipes)
    .values({
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      name: safeName,
      description: input.description.trim().slice(0, 500),
      spec: input.spec,
      outputColumns: input.outputColumns,
      version: nextVersion,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return mapRecipe(inserted);
}

export async function listThreadRecipes(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
): Promise<ThreadRecipeDto[]> {
  const rows = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.workspaceId, workspaceId), eq(recipes.threadId, threadId)))
    .orderBy(desc(recipes.updatedAt));

  return rows.map(mapRecipe);
}

export async function getThreadRecipeById(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  recipeId: string,
): Promise<ThreadRecipeDto | null> {
  const [row] = await db
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.workspaceId, workspaceId),
        eq(recipes.threadId, threadId),
        eq(recipes.id, recipeId),
      ),
    )
    .limit(1);

  return row ? mapRecipe(row) : null;
}

export async function getThreadRecipeByName(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  name: string,
): Promise<ThreadRecipeDto | null> {
  const [row] = await db
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.workspaceId, workspaceId),
        eq(recipes.threadId, threadId),
        sql`lower(${recipes.name}) = ${name.trim().toLowerCase()}`,
      ),
    )
    .orderBy(desc(recipes.version))
    .limit(1);

  return row ? mapRecipe(row) : null;
}
