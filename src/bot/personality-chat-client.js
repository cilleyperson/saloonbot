const personalityRepo = require('../database/repositories/personality-repo');
const { formatTemplate, sanitizeMessage } = require('../utils/template');
const { splitMessage } = require('../utils/message-splitter');
const { createChildLogger } = require('../utils/logger');

const logger = createChildLogger('personality-chat');

/**
 * Wrapper around Twurple ChatClient that applies personality templates.
 * Handlers call sayAs() for themed messages and say() for unthemed system messages.
 */
class PersonalityChatClient {
  constructor(chatClient) {
    this.chatClient = chatClient;
  }

  /**
   * Send a themed message. Looks up the command's or chat's personality pack,
   * finds a random template for the event type, and formats it with variables.
   * Falls back to the original message if no personality is set or no template exists.
   * Handles message splitting for long themed messages.
   *
   * @param {string} channelName - Channel name (without #)
   * @param {string} message - Original message (used as fallback)
   * @param {string} eventType - Event type (e.g., '8ball_response', 'raid_shoutout')
   * @param {Object} vars - Template variables
   * @param {{name: string, owners: Function}} [command] - See applyPersonality
   */
  async sayAs(channelName, message, eventType, vars = {}, command) {
    const themed = this.applyPersonality(channelName, message, eventType, vars, command);
    const sanitized = sanitizeMessage(themed);
    const parts = splitMessage(sanitized);
    for (let i = 0; i < parts.length; i++) {
      await this.chatClient.say(channelName, parts[i]);
      if (parts.length > 1 && i < parts.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
  }

  /**
   * Send an unthemed message directly. Use for system messages,
   * usage instructions, and anything that should not be personality-wrapped.
   *
   * @param {string} channelName - Channel name (without #)
   * @param {string} message - Message to send
   */
  async say(channelName, message) {
    await this.chatClient.say(channelName, message);
  }

  /**
   * Apply personality template to a message
   * @param {string} channelName - Channel name
   * @param {string} originalMessage - Fallback message
   * @param {string} eventType - Event type
   * @param {Object} vars - Template variables
   * @param {{name: string, owners: Function}} [command] - Built-in command that is
   *   replying, which may have its own theme. owners() returns the channels connected to
   *   the chat; it is called here so that a failed lookup still sends the original message.
   * @returns {string} Themed message or original
   */
  applyPersonality(channelName, originalMessage, eventType, vars, command) {
    try {
      const packId = personalityRepo.resolvePack(channelName, command?.name, command?.owners());
      if (!packId) return originalMessage;

      const template = personalityRepo.getRandomTemplate(packId, eventType);
      if (!template) return originalMessage;

      return formatTemplate(template, { ...vars, original: originalMessage });
    } catch (error) {
      logger.error('Failed to apply personality', { channelName, eventType, command: command?.name, error: error.message });
      return originalMessage;
    }
  }

  /**
   * Proxy commonly used ChatClient properties and methods
   */
  get currentNick() {
    return this.chatClient.currentNick;
  }

  get currentChannels() {
    return this.chatClient.currentChannels;
  }

  get isConnected() {
    return this.chatClient.isConnected;
  }

  onMessage(...args) {
    return this.chatClient.onMessage(...args);
  }

  onConnect(...args) {
    return this.chatClient.onConnect(...args);
  }

  onDisconnect(...args) {
    return this.chatClient.onDisconnect(...args);
  }

  onJoin(...args) {
    return this.chatClient.onJoin(...args);
  }

  onPart(...args) {
    return this.chatClient.onPart(...args);
  }

  onRaid(...args) {
    return this.chatClient.onRaid(...args);
  }

  onSub(...args) {
    return this.chatClient.onSub(...args);
  }

  onResub(...args) {
    return this.chatClient.onResub(...args);
  }

  onSubGift(...args) {
    return this.chatClient.onSubGift(...args);
  }

  onCommunitySub(...args) {
    return this.chatClient.onCommunitySub(...args);
  }

  onMessageFailed(...args) {
    return this.chatClient.onMessageFailed(...args);
  }

  onMessageRatelimit(...args) {
    return this.chatClient.onMessageRatelimit(...args);
  }

  onAuthenticationFailure(...args) {
    return this.chatClient.onAuthenticationFailure(...args);
  }

  async connect() {
    return this.chatClient.connect();
  }

  quit() {
    return this.chatClient.quit();
  }

  async join(channel) {
    return this.chatClient.join(channel);
  }

  async part(channel) {
    return this.chatClient.part(channel);
  }
}

module.exports = PersonalityChatClient;
