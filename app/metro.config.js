// Metro config for the store app, which bundles the game package from the parent folder.
//
// The parent folder has its own node_modules (react / react-native for type-checking) and the
// example app has another copy. Resolving either would bundle a second React Native and crash,
// so those folders are blocked; the game's imports resolve from this app's node_modules.
// Nested lookup stays on: npm may leave some of Expo's own modules under node_modules/expo/.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const gameRoot = path.resolve(projectRoot, '..');

const escapeRegExp = (s) => s.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
const under = (dir) => new RegExp(`^${escapeRegExp(dir)}[\\\\/].*$`);

const config = getDefaultConfig(projectRoot);

config.watchFolders = [gameRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  'faith-invaders': gameRoot,
};

const existingBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlockList) ? existingBlockList : existingBlockList ? [existingBlockList] : []),
  under(path.join(gameRoot, 'node_modules')),
  under(path.join(gameRoot, 'example')),
  under(path.join(gameRoot, 'dist')),
  under(path.join(gameRoot, 'store')),
  under(path.join(projectRoot, 'ios')),
  under(path.join(projectRoot, 'android')),
  under(path.join(projectRoot, 'build')),
  under(path.join(projectRoot, '.gradle-home')),
];

module.exports = config;
