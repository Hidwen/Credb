import { prisma } from "../db.js";

// Helper to keep TypeScript compiling even before prisma schema changes are reflected in generated client.
// At runtime, Prisma will expose the model once prisma generate has been executed.
export const prismaSafe = prisma as any;

