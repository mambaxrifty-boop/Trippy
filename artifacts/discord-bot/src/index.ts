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
import { db, sobsTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";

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

async function incrementSobs(
  userId: string,
  username: string,
  displayName: string
): Promise<number> {
  await ensureUser(userId, username, displayName);
  const result = await db
    .update(sobsTable)
    .set({
      sobCount: sql`${sobsTable.sobCount} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(sobsTable.userId, userId))
    .returning({ sobCount: sobsTable.sobCount });
  return result[0]?.sobCount ?? 0;
}

async function decrementSobs(userId: string): Promise<number> {
  const result = await db
    .update(sobsTable)
    .set({
      sobCount: sql`GREATEST(${sobsTable.sobCount} - 1, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(sobsTable.userId, userId))
    .returning({ sobCount: sobsTable.sobCount });
  return result[0]?.sobCount ?? 0;
}

async function getLeaderboard(limit = 10): Promise<Array<typeof sobsTable.$inferSelect>> {
  return db
    .select()
    .from(sobsTable)
    .where(sql`${sobsTable.sobCount} > 0`)
    .orderBy(desc(sobsTable.sobCount))
    .limit(limit);
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Sob bot ready! Logged in as ${readyClient.user.tag}`);
});

client.on(Events.MessageCreate, async (message: Message) => {
  if (message.author.bot) return;

  const content = message.content.trim();

  // Auto-react with sob when someone types x (case-insensitive)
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
      await message.reply(
        `${who} received **${count}** sob${count === 1 ? "" : "s"} 😭`,
        { allowedMentions: { repliedUser: true, users: [] } } as any
      );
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

      await incrementSobs(
        messageAuthor.id,
        messageAuthor.username,
        messageAuthor.displayName ?? messageAuthor.username
      );
      console.log(`+1 sob for ${messageAuthor.username} (${messageAuthor.id})`);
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

      await decrementSobs(messageAuthor.id);
      console.log(`-1 sob for ${messageAuthor.username} (${messageAuthor.id})`);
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
