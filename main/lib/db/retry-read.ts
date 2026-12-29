import { isDbConnectionError } from "@/lib/api-error";

// Only for idempotent reads outside transactions. Never replay a canceled mutation.
export async function retryDbRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isDbConnectionError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 250));
    return read();
  }
}
