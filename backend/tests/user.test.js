import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { User, formatPublicUser } from '../src/models/User.js';
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from '../src/utils/password.js';

describe('User model schema and serialization safeguards', () => {
  it('validates a complete user, trims/lowercases email, and defaults role to developer', async () => {
    const user = new User({
      name: '  Demo Developer  ',
      email: '  DEV@Example.COM  ',
      password: '$2a$12$hashedpasswordplaceholdervaluexxxxxxxxxxxxxxxxxxxxx',
    });

    await user.validate();

    assert.equal(user.name, 'Demo Developer');
    assert.equal(user.email, 'dev@example.com');
    assert.equal(user.role, 'developer');
  });

  it('requires name, email, and password fields', async () => {
    const emptyUser = new User({});
    await assert.rejects(() => emptyUser.validate(), (err) => {
      assert.equal(err.name, 'ValidationError');
      assert.ok(err.errors.name);
      assert.ok(err.errors.email);
      assert.ok(err.errors.password);
      return true;
    });
  });

  it('rejects invalid roles and out-of-range names', async () => {
    const badRole = new User({
      name: 'Valid Name',
      email: 'user@example.com',
      password: 'hashed_password_placeholder',
      role: 'superadmin',
    });
    await assert.rejects(() => badRole.validate(), (err) => {
      assert.ok(err.errors.role);
      return true;
    });

    const shortName = new User({
      name: 'A',
      email: 'user@example.com',
      password: 'hashed_password_placeholder',
    });
    await assert.rejects(() => shortName.validate(), (err) => {
      assert.ok(err.errors.name);
      return true;
    });
  });

  it('excludes password by default in schema selection and from toJSON/toObject serialization', () => {
    assert.equal(User.schema.path('password').options.select, false);

    const user = new User({
      name: 'Alice Dev',
      email: 'alice@example.com',
      password: '$2a$12$secretbcryptvalue',
      role: 'developer',
    });

    const json = user.toJSON();
    const obj = user.toObject();
    const formatted = formatPublicUser(user);

    assert.equal('password' in json, false);
    assert.equal('__v' in json, false);
    assert.equal('password' in obj, false);
    assert.equal('password' in formatted, false);
    assert.deepEqual(Object.keys(formatted).sort(), ['email', 'id', 'name', 'role']);
  });
});

describe('Password utilities (bcryptjs)', () => {
  it('hashes and verifies a valid password without trimming', async () => {
    const rawPassword = ' ExamplePass123! ';
    const hash = await hashPassword(rawPassword, 4);

    assert.notEqual(hash, rawPassword);
    assert.equal(hash.startsWith('$2'), true);
    assert.equal(await verifyPassword(rawPassword, hash), true);
    assert.equal(await verifyPassword('ExamplePass123!', hash), false);
    assert.equal(await verifyPassword('WrongPass123!', hash), false);
  });

  it('rejects short passwords and passwords exceeding 72 UTF-8 bytes', async () => {
    assert.throws(
      () => validatePasswordStrength('1234567'),
      new RegExp(`at least ${MIN_PASSWORD_LENGTH}`),
    );

    const exact72Ascii = 'A'.repeat(72);
    validatePasswordStrength(exact72Ascii);

    const over72Ascii = 'A'.repeat(73);
    await assert.rejects(
      () => hashPassword(over72Ascii, 4),
      new RegExp(`not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`),
    );

    // 19 4-byte emojis = 76 UTF-8 bytes even though .length is 38 UTF-16 code units.
    const multiByteOver72 = '🔐'.repeat(19);
    assert.throws(
      () => validatePasswordStrength(multiByteOver72),
      new RegExp(`not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`),
    );
  });
});
