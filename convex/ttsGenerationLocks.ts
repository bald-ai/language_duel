import { internalMutation } from "./_generated/server";
import { ConvexError, v } from "convex/values";

const TTS_GENERATION_LOCK_MS = 10 * 60 * 1000;

export const acquireTtsGenerationLock = internalMutation({
  args: {
    userId: v.id("users"),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new ConvexError({ code: "NOT_FOUND", message: "User not found" });
    }

    const now = Date.now();
    const currentToken = user.ttsGenerationLockToken;
    const currentExpiresAt = user.ttsGenerationLockExpiresAt ?? 0;

    if (currentToken && currentExpiresAt > now && currentToken !== args.token) {
      throw new ConvexError({ code: "INVALID_STATE", message: "TTS generation is already running for this user" });
    }

    const expiresAt = now + TTS_GENERATION_LOCK_MS;

    await ctx.db.patch(args.userId, {
      ttsGenerationLockToken: args.token,
      ttsGenerationLockExpiresAt: expiresAt,
    });

    return { expiresAt };
  },
});

export const releaseTtsGenerationLock = internalMutation({
  args: {
    userId: v.id("users"),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      return { released: false };
    }

    if (user.ttsGenerationLockToken !== args.token) {
      return { released: false };
    }

    await ctx.db.patch(args.userId, {
      ttsGenerationLockToken: undefined,
      ttsGenerationLockExpiresAt: undefined,
    });

    return { released: true };
  },
});
