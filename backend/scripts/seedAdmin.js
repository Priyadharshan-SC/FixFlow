import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  connectDatabase,
  disconnectDatabase,
  sanitizeDatabaseMessage,
} from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { createAuthService } from '../src/services/auth.service.js';

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    const entryPath = fs.realpathSync(path.resolve(process.argv[1]));
    const modulePath = fs.realpathSync(fileURLToPath(import.meta.url));
    if (process.platform === 'win32') {
      return entryPath.toLowerCase() === modulePath.toLowerCase();
    }
    return entryPath === modulePath;
  } catch {
    return false;
  }
}

async function readMaskedPassword(promptText) {
  if (!input.isTTY) {
    throw new Error(
      'Interactive masked input requires a TTY. Supply ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD via temporary environment variables.',
    );
  }

  return new Promise((resolve, reject) => {
    const chars = [];
    const wasRaw = input.isRaw;

    output.write(promptText);
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');

    const cleanup = () => {
      input.removeListener('data', onData);
      input.setRawMode(Boolean(wasRaw));
      input.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          output.write('\n');
          cleanup();
          resolve(chars.join(''));
          return;
        }
        if (ch === '\u0003') {
          output.write('\n');
          cleanup();
          reject(new Error('Administrator seed cancelled by user'));
          return;
        }
        if (ch === '\u0008' || ch === '\u007f') {
          if (chars.length > 0) {
            chars.pop();
            output.write('\b \b');
          }
          continue;
        }
        chars.push(ch);
        output.write('*');
      }
    };

    input.on('data', onData);
  });
}

async function resolveAdminInputs(providedInputs) {
  if (providedInputs) {
    return providedInputs;
  }

  if (process.argv.slice(2).length > 0) {
    throw new Error(
      'Command-line arguments are not accepted by seed:admin. Use interactive prompts or temporary ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD environment variables.',
    );
  }

  const envName = process.env.ADMIN_NAME;
  const envEmail = process.env.ADMIN_EMAIL;
  const envPassword = process.env.ADMIN_PASSWORD;

  if (envName !== undefined || envEmail !== undefined || envPassword !== undefined) {
    return {
      name: envName ?? '',
      email: envEmail ?? '',
      password: envPassword ?? '',
    };
  }

  if (!input.isTTY) {
    throw new Error(
      'Interactive terminal not available. Provide ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD as temporary environment variables.',
    );
  }

  const rl = readline.createInterface({ input, output });
  try {
    const name = await rl.question('Admin full name (2-80 chars): ');
    const email = await rl.question('Admin email: ');
    rl.close();
    const password = await readMaskedPassword('Admin password (min 8 chars, max 72 UTF-8 bytes): ');
    return { name, email, password };
  } catch (err) {
    rl.close();
    throw err;
  }
}

/**
 * Seed a single administrator account securely using shared service validation and hashing.
 */
export async function runSeedAdmin({
  env,
  UserModel = User,
  connectDb = connectDatabase,
  disconnectDb = disconnectDatabase,
  inputs,
  logger = console,
} = {}) {
  const resolvedInputs = await resolveAdminInputs(inputs);
  const resolvedEnv = env ?? loadEnv();
  const authService = createAuthService({ env: resolvedEnv, UserModel });

  let connected = false;
  try {
    await connectDb(resolvedEnv.MONGO_URI, { logger });
    connected = true;
    if (typeof UserModel.init === 'function') {
      await UserModel.init();
    }

    const result = await authService.createAdminAccount(resolvedInputs);
    if (result.created) {
      logger.info(`[seed:admin] Created admin account for ${result.user.email} (id: ${result.user.id})`);
    } else {
      logger.info(
        `[seed:admin] Admin account already exists for ${result.user.email}; no duplicate created`,
      );
    }
    return result;
  } finally {
    if (connected) {
      await disconnectDb();
    }
  }
}

if (isExecutedDirectly()) {
  runSeedAdmin()
    .then(() => {
      process.exitCode = 0;
    })
    .catch((err) => {
      console.error(`[seed:admin] Failed: ${sanitizeDatabaseMessage(err?.message)}`);
      process.exitCode = 1;
    });
}
