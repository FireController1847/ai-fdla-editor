import type { Configuration } from 'webpack';
import type { Configuration as DevServerConfiguration } from 'webpack-dev-server';
import { fileURLToPath } from 'node:url';
import webpack from 'webpack';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';

const root = fileURLToPath(new URL('.', import.meta.url));

export default (_env: unknown, argv: { mode?: Configuration['mode'] }): Configuration & { devServer: DevServerConfiguration } => {
  const production = argv.mode === 'production';

  return {
    context: root,
    entry: { app: './src/app/main.ts' },
    target: ['web', 'es2022'],
    output: {
      path: fileURLToPath(new URL('dist/', import.meta.url)),
      filename: 'assets/[name].[contenthash:8].js',
      publicPath: 'auto',
      clean: true
    },
    devtool: production ? false : 'source-map',
    resolve: {
      extensionAlias: {
        '.js': ['.ts', '.js'],
        '.mjs': ['.mts', '.mjs']
      }
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          exclude: /node_modules/,
          loader: 'ts-loader',
          options: {
            configFile: 'tsconfig.app.json',
            compilerOptions: {
              noEmit: false,
              rewriteRelativeImportExtensions: true
            }
          }
        },
        {
          test: /\.css$/i,
          use: [MiniCssExtractPlugin.loader, 'css-loader']
        }
      ]
    },
    plugins: [
      new webpack.DefinePlugin({
        __VUE_OPTIONS_API__: true,
        __VUE_PROD_DEVTOOLS__: false,
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false
      }),
      new HtmlWebpackPlugin({
        template: './src/html/index.html',
        favicon: './src/assets/favicon.ico',
        scriptLoading: 'defer'
      }),
      new MiniCssExtractPlugin({ filename: 'assets/[name].[contenthash:8].css' })
    ],
    devServer: {
      host: '127.0.0.1',
      port: 3000,
      static: false,
      hot: false,
      liveReload: true
    }
  };
};
