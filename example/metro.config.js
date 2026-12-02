// Metro config for developing against the local game package in the parent folder.
//
// The parent folder has its own node_modules (with react / react-native for type-checking).
// Resolving those from here would bundle a second copy of React / React Native and crash,
// so all modules are resolved exclusively from this example's node_modules.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const gameRoot = path.resolve(projectRoot, '..');

const escapeRegExp = (s) => s.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [gameRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  'faith-invaders': gameRoot,
};

const existingBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlockList) ? existingBlockList : existingBlockList ? [existingBlockList] : []),
  new RegExp(`^${escapeRegExp(path.join(gameRoot, 'node_modules'))}[\\\\/].*$`),
  new RegExp(`^${escapeRegExp(path.join(gameRoot, 'app'))}[\\\\/].*$`),
];

module.exports = config;
