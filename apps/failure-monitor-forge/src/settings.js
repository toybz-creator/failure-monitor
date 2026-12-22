const Resolver = require('@forge/resolver').default;
const {settings} = require('./connections');
const resolver = new Resolver();
resolver.define('connections',settings);
exports.handler = resolver.getDefinitions();
