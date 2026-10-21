module.exports = function (api) {
  api.cache(true);
  // npm workspaces may install Expo Router below the hoisted preset.
  // Register the router transform explicitly when the preset cannot resolve it.
  let hoistedRouter = false;
  try {
    require.resolve("expo-router", {
      paths: [
        require("node:path").dirname(require.resolve("babel-preset-expo")),
      ],
    });
    hoistedRouter = true;
  } catch {}
  return {
    presets: ["babel-preset-expo"],
    plugins: hoistedRouter
      ? []
      : [
          require("babel-preset-expo/build/expo-router-plugin")
            .expoRouterBabelPlugin,
        ],
  };
};
