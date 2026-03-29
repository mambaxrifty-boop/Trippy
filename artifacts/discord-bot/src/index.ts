import {
  Client,
  GatewayIntentBits,
  Events,
  EmbedBuilder,
  Colors,
  type Message,
  type MessageReaction,
  type PartialMessageReaction,
  type User,
  type PartialUser,
} from "discord.js";
import { db, sobsTable, messageSobCountsTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";

const SOB_EMOJI = "😭";

const handledMessages = new Set<string>();

// In production, ping the deployed server every 30s to keep autoscale alive
if (process.env.NODE_ENV === "production") {
  const domain = process.env.REPLIT_DOMAINS?.split(",")[0];
  if (domain) {
    const keepAliveUrl = `https://${domain}/api/healthz`;
    console.log(`Keep-alive pinging ${keepAliveUrl} every 30s`);
    setInterval(async () => {
      try {
        await fetch(keepAliveUrl);
      } catch {
        // silently ignore - watchdog handles reconnection
      }
    }, 30_000);
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
  ],
  partials: ["MESSAGE", "CHANNEL", "REACTION"],
});

async function ensureUser(
  userId: string,
  username: string,
  displayName: string
): Promise<void> {
  await db
    .insert(sobsTable)
    .values({ userId, username, displayName, sobCount: 0 })
    .onConflictDoUpdate({
      target: sobsTable.userId,
      set: { username, displayName },
    });
}

async function getSobCount(userId: string): Promise<number> {
  const row = await db
    .select({ sobCount: sobsTable.sobCount })
    .from(sobsTable)
    .where(eq(sobsTable.userId, userId))
    .limit(1);
  return row[0]?.sobCount ?? 0;
}

async function getLeaderboard(limit = 10): Promise<Array<typeof sobsTable.$inferSelect>> {
  return db
    .select()
    .from(sobsTable)
    .where(sql`${sobsTable.sobCount} > 0`)
    .orderBy(desc(sobsTable.sobCount))
    .limit(limit);
}

/**
 * Updates the sob count for a message using the current reaction.count from Discord.
 * This is the source of truth — no per-user tracking needed.
 */
async function updateMessageSobCount(
  messageId: string,
  targetUserId: string,
  targetUsername: string,
  targetDisplayName: string,
  newCount: number
): Promise<void> {
  await ensureUser(targetUserId, targetUsername, targetDisplayName);

  // Get the old count for this message
  const existing = await db
    .select({ sobCount: messageSobCountsTable.sobCount })
    .from(messageSobCountsTable)
    .where(eq(messageSobCountsTable.messageId, messageId))
    .limit(1);

  const oldCount = existing[0]?.sobCount ?? 0;
  const diff = newCount - oldCount;

  if (diff === 0) return;

  // Upsert the per-message count
  await db
    .insert(messageSobCountsTable)
    .values({ messageId, targetUserId, sobCount: newCount })
    .onConflictDoUpdate({
      target: messageSobCountsTable.messageId,
      set: { sobCount: newCount, updatedAt: new Date() },
    });

  // Apply the diff to the user's total
  await db
    .update(sobsTable)
    .set({
      sobCount: sql`GREATEST(${sobsTable.sobCount} + ${sql.raw(String(diff))}, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(sobsTable.userId, targetUserId));

  console.log(`Message ${messageId}: ${oldCount} → ${newCount} sobs (diff ${diff > 0 ? "+" : ""}${diff}) for ${targetUsername}`);
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Sob bot ready! Logged in as ${readyClient.user.tag}`);
  readyClient.user.setActivity("/trippystan");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  if (handledMessages.has(message.id)) return;
  handledMessages.add(message.id);
  if (handledMessages.size > 1000) {
    const first = handledMessages.values().next().value;
    if (first) handledMessages.delete(first);
  }

  const content = message.content.trim();

  if (content.toLowerCase() === "x" || content.toLowerCase() === "sob") {
    try {
      await message.react(SOB_EMOJI);
    } catch (err) {
      console.error("Failed to react:", err);
    }
    return;
  }

  if (!content.startsWith(".")) return;

  const args = content.slice(1).trim().split(/\s+/);
  const command = args[0]?.toLowerCase();

  if (command === "sobs") {
    const targetUser = message.mentions.users.first() ?? message.author;
    try {
      await ensureUser(
        targetUser.id,
        targetUser.username,
        targetUser.displayName ?? targetUser.username
      );
      const count = await getSobCount(targetUser.id);
      const isSelf = targetUser.id === message.author.id;
      const who = isSelf ? "You have" : `<@${targetUser.id}> has`;
      await message.reply({
        content: `${who} received **${count}** sob${count === 1 ? "" : "s"} 😭`,
        allowedMentions: { repliedUser: true, users: [] },
      });
    } catch (err) {
      console.error("Error fetching sobs:", err);
      await message.reply("Something went wrong fetching sob count.");
    }
    return;
  }

  if (command === "leaderboard" || command === "lb") {
    try {
      const board = await getLeaderboard(10);
      if (board.length === 0) {
        await message.reply("No sobs have been recorded yet! React 😭 to someone's message to get started.");
        return;
      }

      const medals = ["🥇", "🥈", "🥉"];
      const description = board
        .map((entry, i) => {
          const rank = medals[i] ?? `**#${i + 1}**`;
          return `${rank} <@${entry.userId}> — **${entry.sobCount}** sob${entry.sobCount === 1 ? "" : "s"}`;
        })
        .join("\n");

      const embed = new EmbedBuilder()
        .setTitle("😭 Sob Leaderboard")
        .setDescription(description)
        .setColor(Colors.Blurple)
        .setFooter({ text: "React 😭 to messages to add sobs" })
        .setTimestamp();

      await message.reply({ embeds: [embed], allowedMentions: { users: [] } });
    } catch (err) {
      console.error("Error fetching leaderboard:", err);
      await message.reply("Something went wrong fetching the leaderboard.");
    }
    return;
  }

  if (command === "sobsreset") {
    const isAdmin = message.member?.permissions.has("Administrator") || message.member?.permissions.has("ManageGuild");
    const targetUser = message.mentions.users.first();

    if (targetUser && !isAdmin) {
      await message.reply("You need Administrator or Manage Server permission to reset someone else's sobs.");
      return;
    }

    const resetUser = targetUser ?? message.author;
    try {
      await db.delete(messageSobCountsTable).where(eq(messageSobCountsTable.targetUserId, resetUser.id));
      await db.update(sobsTable).set({ sobCount: 0, updatedAt: new Date() }).where(eq(sobsTable.userId, resetUser.id));
      const who = resetUser.id === message.author.id ? "Your" : `<@${resetUser.id}>'s`;
      await message.reply({ content: `${who} sob count has been reset to 0. 🧹`, allowedMentions: { users: [] } });
    } catch (err) {
      console.error("Error resetting sobs:", err);
      await message.reply("Something went wrong resetting the sob count.");
    }
    return;
  }

  if (command === "help") {
    const embed = new EmbedBuilder()
      .setTitle("😭 Sob Bot Help")
      .setColor(Colors.Blurple)
      .addFields(
        { name: "`.sobs`", value: "Check your own sob count", inline: false },
        { name: "`.sobs @user`", value: "Check someone else's sob count", inline: false },
        { name: "`.leaderboard` / `.lb`", value: "See the top 10 most sobbed members", inline: false },
        { name: "`.sobsreset`", value: "Reset your own sob count to 0", inline: false },
        { name: "`.sobsreset @user`", value: "Reset someone's sob count (Admin only)", inline: false },
      )
      .setFooter({ text: "React 😭 to any message to add a sob • Type x to trigger a sob react" });

    await message.reply({ embeds: [embed] });
  }
});

client.on(
  Events.MessageReactionAdd,
  async (
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser
  ) => {
    if (user.bot) return;
    if (reaction.emoji.name !== SOB_EMOJI) return;

    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();

      const messageAuthor = reaction.message.author;
      if (!messageAuthor || messageAuthor.bot) return;
      if (messageAuthor.id === user.id) return;

      // Use reaction.count — Discord tells us exactly how many sobs this message has
      const totalReactions = reaction.count ?? 1;

      await updateMessageSobCount(
        reaction.message.id,
        messageAuthor.id,
        messageAuthor.username,
        messageAuthor.displayName ?? messageAuthor.username,
        totalReactions
      );
    } catch (err) {
      console.error("Error handling reaction add:", err);
    }
  }
);

client.on(
  Events.MessageReactionRemove,
  async (
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser
  ) => {
    if (user.bot) return;
    if (reaction.emoji.name !== SOB_EMOJI) return;

    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();

      const messageAuthor = reaction.message.author;
      if (!messageAuthor || messageAuthor.bot) return;
      if (messageAuthor.id === user.id) return;

      const totalReactions = reaction.count ?? 0;

      await updateMessageSobCount(
        reaction.message.id,
        messageAuthor.id,
        messageAuthor.username,
        messageAuthor.displayName ?? messageAuthor.username,
        totalReactions
      );
    } catch (err) {
      console.error("Error handling reaction remove:", err);
    }
  }
);

client.on(Events.Error, (err) => {
  console.error("Discord client error:", err);
});

client.on(Events.ShardDisconnect, (event, shardId) => {
  console.warn(`Shard ${shardId} disconnected (code ${event.code}).`);
});

client.on(Events.ShardReconnecting, (shardId) => {
  console.log(`Shard ${shardId} reconnecting...`);
});

client.on(Events.ShardResume, (shardId, replayedEvents) => {
  console.log(`Shard ${shardId} resumed. Replayed ${replayedEvents} events.`);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
});

const token = process.env.DISCORD_BOT_TOKEN;
if (!token) {
  throw new Error("DISCORD_BOT_TOKEN environment variable is required");
}

async function login() {
  let retries = 0;
  while (true) {
    try {
      await client.login(token);
      return;
    } catch (err) {
      retries++;
      const delay = Math.min(5000 * retries, 60000);
      console.error(`Failed to log in (attempt ${retries}), retrying in ${delay / 1000}s:`, err);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
}

// Watchdog: check every 60s if the connection has gone zombie.
// A ping of -1 means the WebSocket is not connected/heartbeating.
const WATCHDOG_INTERVAL_MS = 60_000;
const ZOMBIE_PING_THRESHOLD = 30_000;

setInterval(async () => {
  const ping = client.ws.ping;
  const status = client.ws.status;

  // status 0 = READY, anything else means not fully connected
  if (status !== 0 || ping === -1 || ping > ZOMBIE_PING_THRESHOLD) {
    console.warn(`Watchdog: unhealthy connection detected (status=${status}, ping=${ping}ms). Reconnecting...`);
    try {
      client.destroy();
      await login();
      console.log("Watchdog: reconnected successfully.");
    } catch (err) {
      console.error("Watchdog: reconnect failed:", err);
    }
  } else {
    console.log(`Watchdog: connection healthy (status=${status}, ping=${ping}ms).`);
  }
}, WATCHDOG_INTERVAL_MS);

login();
