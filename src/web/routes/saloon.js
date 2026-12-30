const express = require('express');
const router = express.Router();
const channelRepo = require('../../database/repositories/channel-repo');
const chatMembershipRepo = require('../../database/repositories/chat-membership-repo');
const commandRepo = require('../../database/repositories/command-repo');
const gameRepo = require('../../database/repositories/game-repo');
const personalityRepo = require('../../database/repositories/personality-repo');
const { levelForXp, CLASSES } = require('../../game/rules');
const botCore = require('../../bot');
const { createChildLogger } = require('../../utils/logger');

const logger = createChildLogger('saloon-routes');

/** The channel's own chat plus every chat it has an active membership in. */
function chatsFor(channel) {
  return [channel.twitch_username, ...chatMembershipRepo.findByChannel(channel.id, true).map((m) => m.target_channel)];
}

/** Load the channel, or send the admin back to the channel list. */
router.use('/:id/saloon', (req, res, next) => {
  const channel = channelRepo.findById(parseInt(req.params.id, 10));
  if (!channel) {
    req.flash('error', 'Channel not found');
    return res.redirect('/channels');
  }
  req.channel = channel;
  next();
});

/** !saloon's theme in every chat. Must come before the chat routes, which would read it as a chat name. */
router.post('/:id/saloon/command-theme', (req, res, next) => {
  req.chatUrl = `/channels/${req.channel.id}/saloon`;
  next();
}, action('Theme for !saloon updated.', (req) => {
  const packId = personalityRepo.parseCommandTheme('saloon', req.body.theme);
  personalityRepo.setCommandTheme(req.channel.id, 'saloon', packId);
}));

/** Load the chat, only if this channel is connected to it. */
router.use('/:id/saloon/:chat', (req, res, next) => {
  const chatName = req.params.chat.toLowerCase();
  if (!chatsFor(req.channel).includes(chatName)) {
    req.flash('error', 'That chat is not connected to this channel');
    return res.redirect(`/channels/${req.channel.id}/saloon`);
  }
  req.chatName = chatName;
  req.game = gameRepo.getChatByName(chatName);
  req.chatUrl = `/channels/${req.channel.id}/saloon/${chatName}`;
  next();
});

/** Run a change to a chat's game, report the outcome, and return to its page. */
function action(success, change) {
  return async (req, res) => {
    try {
      await change(req);
      req.flash('success', success);
    } catch (error) {
      logger.warn('Saloon change failed', { chat: req.chatName, error: error.message });
      req.flash('error', error.message);
    }
    res.redirect(req.chatUrl);
  };
}

/** The same, for changes that need the game to have been set up. */
function gameAction(success, change) {
  return action(success, (req) => {
    if (!req.game) throw new Error('The game has not been set up for this chat');
    return change(req);
  });
}

router.get('/:id/saloon', (req, res) => {
  const { channel } = req;
  res.render('saloon/index', {
    title: `Saloon RPG - ${channel.display_name || channel.twitch_username}`,
    channel,
    chats: chatsFor(channel).map((name) => {
      const game = gameRepo.getChatByName(name);
      return { name, game, players: game ? gameRepo.countPlayers(game.room_id) : 0 };
    }),
    packs: personalityRepo.getAllPacks(),
    commandTheme: personalityRepo.getCommandThemes(channel.id).get('saloon')
  });
});

router.get('/:id/saloon/:chat', (req, res) => {
  const { channel, chatName, game } = req;
  res.render('saloon/chat', {
    title: `Saloon RPG - ${chatName}`,
    channel,
    chatName,
    game,
    commandClash: Boolean(commandRepo.findByName(channel.id, 'saloon')),
    packs: personalityRepo.getAllPacks(),
    activePackId: personalityRepo.getActivePackForChat(chatName),
    themesMuted: personalityRepo.isMuted(chatName),
    maxBudget: gameRepo.MAX_BUDGET,
    minBudget: gameRepo.MIN_BUDGET,
    playerCount: game ? gameRepo.countPlayers(game.room_id) : 0,
    daily: game ? gameRepo.getDaily(game.room_id) : [],
    players: game ? gameRepo.getLeaderboard(game.room_id, 50).map((p) => ({
      ...p, level: levelForXp(p.xp), className: CLASSES[p.class]?.name || '-'
    })) : []
  });
});

router.post('/:id/saloon/:chat/agree', action('Agreement recorded. The game is on.', async (req) => {
  if (req.body.agreed !== 'yes') throw new Error('Tick the box to confirm that the streamer has agreed');

  // A registered channel's Twitch ID is already known; look up any other chat.
  let roomId = channelRepo.findByUsername(req.chatName)?.twitch_id;
  if (!roomId) {
    if (!botCore.apiClient) throw new Error('The bot must be running to look up this channel on Twitch');
    const user = await botCore.apiClient.users.getUserByName(req.chatName).catch((error) => {
      logger.error('Twitch ID lookup failed', { chat: req.chatName, error: error.message });
      throw new Error('Could not look up this channel on Twitch. Try again later.');
    });
    if (!user) throw new Error('Twitch has no channel with that name');
    roomId = user.id;
  }
  gameRepo.recordAgreement(roomId, req.chatName, req.session.adminUser.username);
  logger.info('Streamer agreement recorded', { chat: req.chatName, roomId });
}));

router.post('/:id/saloon/:chat/withdraw', gameAction('Agreement withdrawn. The game is off.', (req) => {
  gameRepo.withdrawAgreement(req.game.room_id);
  botCore.game?.cancelRoom(req.game.room_id);
}));

router.post('/:id/saloon/:chat/toggle', gameAction('Game updated.', (req) => {
  const enable = !req.game.is_enabled;
  if (!gameRepo.setEnabled(req.game.room_id, enable)) {
    throw new Error('Confirm that the streamer has agreed first');
  }
  if (!enable) botCore.game?.cancelRoom(req.game.room_id);
}));

router.post('/:id/saloon/:chat/budget', gameAction('Message budget updated.', (req) => {
  gameRepo.setBudget(req.game.room_id, Number(req.body.messages_per_minute));
}));

router.post('/:id/saloon/:chat/theme', action('Theme updated.', (req) => {
  const packId = req.body.pack_id ? parseInt(req.body.pack_id, 10) : null;
  if (packId !== null && !personalityRepo.getPackById(packId)) throw new Error('Theme not found');
  personalityRepo.setActivePackForChat(req.chatName, packId);
}));

router.post('/:id/saloon/:chat/mute-themes', action('Themes updated.', (req) => {
  if (!['yes', 'no'].includes(req.body.muted)) throw new Error('Choose whether to turn themes off');
  personalityRepo.setMuted(req.chatName, req.body.muted === 'yes');
}));

router.post('/:id/saloon/:chat/players/:userId/reset', gameAction('Player reset.', (req) => {
  if (!gameRepo.resetPlayer(req.game.room_id, req.params.userId)) throw new Error('Player not found in this chat');
}));

router.post('/:id/saloon/:chat/players/:userId/delete', gameAction('Player deleted.', (req) => {
  if (!gameRepo.deletePlayer(req.game.room_id, req.params.userId)) throw new Error('Player not found in this chat');
}));

module.exports = router;
