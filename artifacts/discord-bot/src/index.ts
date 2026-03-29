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
import { db, sobsTable, sobReactionsTable } from "@workspace/db";
import { eq, desc, sql, and } from "drizzle-orm";

const SOB_EMOJI = "😭";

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
 * Records a sob reaction. Returns false if already recorded (duplicate), true if newly added.
 */
async function recordReactionAdd(
  messageId: string,
  reactorUserId: string,
  targetUserId: string,
  targetUsername: string,
  targetDisplayName: string
): Promise<boolean> {
  // Try to insert the reaction record — if it already exists, skip
  const inserted = await db
    .insert(sobReactionsTable)
    .values({ messageId, reactorUserId, targetUserId })
    .onConflictDoNothing()
    .returning();

  if (inserted.length === 0) {
    // Already counted, ignore
    return false;
  }

  // New reaction — increment sob count
  await ensureUser(targetUserId, targetUsername, targetDisplayName);
  await db
    .update(sobsTable)
    .set({
      sobCount: sql`${sobsTable.sobCount} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(sobsTable.userId, targetUserId));

  return true;
}

/**
 * Removes a sob reaction. Returns true if a record existed and was removed.
 */
async function recordReactionRemove(
  messageId: string,
  reactorUserId: string,
  targetUserId: string
): Promise<boolean> {
  const deleted = await db
    .delete(sobReactionsTable)
    .where(
      and(
        eq(sobReactionsTable.messageId, messageId),
        eq(sobReactionsTable.reactorUserId, reactorUserId)
      )
    )
    .returning();

  if (deleted.length === 0) {
    return false;
  }

  // Decrement sob count (floor at 0)
  await db
    .update(sobsTable)
    .set({
      sobCount: sql`GREATEST(${sobsTable.sobCount} - 1, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(sobsTable.userId, targetUserId));

  return true;
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Sob bot ready! Logged in as ${readyClient.user.tag}`);
  readyClient.user.setActivity("/trippystan");
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const content = message.content.trim();

  if (content.toLowerCase() === "x") {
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

  if (command === "help") {
    const embed = new EmbedBuilder()
      .setTitle("😭 Sob Bot Help")
      .setColor(Colors.Blurple)
      .addFields(
        { name: "`.sobs`", value: "Check your own sob count", inline: false },
        { name: "`.sobs @user`", value: "Check someone else's sob count", inline: false },
        { name: "`.leaderboard` / `.lb`", value: "See the top 10 most sobbed members", inline: false },
      )
      .setFooter({ text: "React 😭 to any message to add a sob • Type x to trigger a sob react" });

    await message.reply({ embeds: [embed] });
  }
});

client.on(
  Events.MessageReactionAdd,
  async (
    reaction: MessageReaction | PartialMessageReaction,
    _user: User | PartialUser
  ) => {
    if (reaction.emoji.name !== SOB_EMOJI) return;

    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();

      const messageAuthor = reaction.message.author;
      if (!messageAuthor || messageAuthor.bot) return;

      // Fetch ALL users who have reacted with 😭 on this message
      // This catches any reactions that were added before the bot was tracking
      let after: string | undefined = undefined;
      let totalAdded = 0;
      while (true) {
        const users = await reaction.users.fetch({ limit: 100, after });
        if (users.size === 0) break;

        for (const [reactorId, reactor] of users) {
          if (reactor.bot) continue;
          if (reactorId === messageAuthor.id) continue; // no self-sobs

          const added = await recordReactionAdd(
            reaction.message.id,
            reactorId,
            messageAuthor.id,
            messageAuthor.username,
            messageAuthor.displayName ?? messageAuthor.username
          );
          if (added) totalAdded++;
        }

        if (users.size < 100) break;
        after = users.lastKey();
      }

      if (totalAdded > 0) {
        console.log(`+${totalAdded} sob(s) for ${messageAuthor.username} on message ${reaction.message.id}`);
      }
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

      const removed = await recordReactionRemove(
        reaction.message.id,
        user.id,
        messageAuthor.id
      );

      if (removed) {
        console.log(`-1 sob for ${messageAuthor.username}`);
      }
    } catch (err) {
      console.error("Error handling reaction remove:", err);
    }
  }
);

const token = process.env.DISCORD_BOT_TOKEN;
if (!token) {
  throw new Error("DISCORD_BOT_TOKEN environment variable is required");
}

client.login(token);
