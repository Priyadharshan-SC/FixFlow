import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadEnv, validateEnv } from '../src/config/env.js';

const VALID_TEST_SECRET = 'TestOnlySecretKeyForFixFlowPhase3_123456!';

describe('Environment validation (validateEnv)', () => {
  it('applies sensible development defaults when optional variables are omitted', () => {
    const env = validateEnv({
      MONGO_URI: 'mongodb://localhost:27017/fixflow',
      JWT_SECRET: VALID_TEST_SECRET,
    });

    assert.equal(env.NODE_ENV, 'development');
    assert.equal(env.PORT, 5000);
    assert.equal(env.MONGO_URI, 'mongodb://localhost:27017/fixflow');
    assert.equal(env.CLIENT_URL, 'http://localhost:5173');
    assert.deepEqual(env.clientUrls, ['http://localhost:5173']);
    assert.equal(env.JWT_SECRET, VALID_TEST_SECRET);
    assert.equal(env.JWT_EXPIRES_IN, '1h');
  });

  it('accepts valid Atlas SRV URI, multiple CLIENT_URL origins, explicit PORT, and JWT_EXPIRES_IN', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      MONGO_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/fixflow?retryWrites=true',
      CLIENT_URL: 'https://app.fixflow.dev/, https://admin.fixflow.dev/login',
      JWT_SECRET: VALID_TEST_SECRET,
      JWT_EXPIRES_IN: '15m',
    });

    assert.equal(env.NODE_ENV, 'production');
    assert.equal(env.PORT, 8080);
    assert.deepEqual(env.clientUrls, ['https://app.fixflow.dev', 'https://admin.fixflow.dev']);
    assert.equal(env.CLIENT_URL, 'https://app.fixflow.dev,https://admin.fixflow.dev');
    assert.equal(env.JWT_SECRET, VALID_TEST_SECRET);
    assert.equal(env.JWT_EXPIRES_IN, '15m');
  });

  it('rejects missing, short, weak, or placeholder JWT_SECRET without echoing secret values', () => {
    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
        }),
      /JWT_SECRET is required/,
    );

    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: 'short_secret_123456',
        }),
      (err) => {
        assert.match(err.message, /at least 32 bytes/);
        assert.equal(err.message.includes('short_secret_123456'), false);
        return true;
      },
    );

    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: 'REPLACE_WITH_SECURE_RANDOM_SECRET',
        }),
      /non-placeholder secret/,
    );

    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: 'a'.repeat(48),
        }),
      /non-placeholder secret/,
    );
  });

  it('rejects invalid or unreasonable JWT_EXPIRES_IN values', () => {
    for (const badExpiry of ['0s', '10s', 'forever', '-1h', '9999d', '1y']) {
      assert.throws(
        () =>
          validateEnv({
            MONGO_URI: 'mongodb://localhost:27017/fixflow',
            JWT_SECRET: VALID_TEST_SECRET,
            JWT_EXPIRES_IN: badExpiry,
          }),
        /JWT_EXPIRES_IN/,
      );
    }
  });

  it('rejects missing MONGO_URI with a clear validation error', () => {
    assert.throws(
      () => validateEnv({ NODE_ENV: 'development', PORT: '5000', JWT_SECRET: VALID_TEST_SECRET }),
      /Environment validation failed:[\s\S]*MONGO_URI/,
    );
  });

  it('rejects malformed MONGO_URI without echoing credentials', () => {
    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'http://secretuser:secretpass@localhost:27017/fixflow',
          JWT_SECRET: VALID_TEST_SECRET,
        }),
      (err) => {
        assert.match(err.message, /MONGO_URI must be a valid mongodb:\/\/ or mongodb\+srv:\/\//);
        assert.equal(err.message.includes('secretpass'), false);
        return true;
      },
    );
  });

  it('rejects invalid PORT and NODE_ENV values', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'staging',
          PORT: 'not-a-port',
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: VALID_TEST_SECRET,
        }),
      (err) => {
        assert.match(err.message, /NODE_ENV/);
        assert.match(err.message, /PORT/);
        return true;
      },
    );

    assert.throws(
      () =>
        validateEnv({
          PORT: '70000',
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: VALID_TEST_SECRET,
        }),
      /PORT/,
    );
  });

  it('rejects invalid CLIENT_URL and missing CLIENT_URL in production', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          JWT_SECRET: VALID_TEST_SECRET,
        }),
      /CLIENT_URL is required when NODE_ENV is production/,
    );

    assert.throws(
      () =>
        validateEnv({
          MONGO_URI: 'mongodb://localhost:27017/fixflow',
          CLIENT_URL: 'ftp://invalid.local',
          JWT_SECRET: VALID_TEST_SECRET,
        }),
      /CLIENT_URL/,
    );
  });

  it('loads variables from a .env file path via loadEnv without overwriting restored process.env', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixflow-env-'));
    const tempEnvPath = path.join(tempDir, '.env');
    const prevMongo = process.env.MONGO_URI;
    const prevClient = process.env.CLIENT_URL;
    const prevPort = process.env.PORT;
    const prevSecret = process.env.JWT_SECRET;
    const prevExpires = process.env.JWT_EXPIRES_IN;

    try {
      delete process.env.MONGO_URI;
      delete process.env.CLIENT_URL;
      delete process.env.PORT;
      delete process.env.JWT_SECRET;
      delete process.env.JWT_EXPIRES_IN;

      fs.writeFileSync(
        tempEnvPath,
        `PORT=5055\nMONGO_URI=mongodb://localhost:27017/fixflow_dotenv\nCLIENT_URL=http://localhost:5173\nJWT_SECRET=${VALID_TEST_SECRET}\nJWT_EXPIRES_IN=2h\n`,
        'utf8',
      );

      const loaded = loadEnv({ envPath: tempEnvPath });
      assert.equal(loaded.PORT, 5055);
      assert.equal(loaded.MONGO_URI, 'mongodb://localhost:27017/fixflow_dotenv');
      assert.equal(loaded.CLIENT_URL, 'http://localhost:5173');
      assert.equal(loaded.JWT_SECRET, VALID_TEST_SECRET);
      assert.equal(loaded.JWT_EXPIRES_IN, '2h');
    } finally {
      if (prevMongo === undefined) delete process.env.MONGO_URI;
      else process.env.MONGO_URI = prevMongo;
      if (prevClient === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = prevClient;
      if (prevPort === undefined) delete process.env.PORT;
      else process.env.PORT = prevPort;
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
      if (prevExpires === undefined) delete process.env.JWT_EXPIRES_IN;
      else process.env.JWT_EXPIRES_IN = prevExpires;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
