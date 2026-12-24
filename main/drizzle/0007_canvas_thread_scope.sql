ALTER TABLE "canvases" ADD COLUMN "thread_id" uuid;--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "canvases_workspace_thread_idx" ON "canvases" USING btree ("workspace_id","thread_id");