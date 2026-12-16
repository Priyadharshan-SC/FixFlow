import { User, formatPublicUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken } from '../utils/jwt.js';
import {
  getDummyPasswordHash,
  hashPassword,
  verifyPassword,
} from '../utils/password.js';
import { adminSeedSchema } from '../validators/auth.validator.js';

function isDuplicateKeyError(err) {
  return (
    err?.code === 11000 ||
    err?.cause?.code === 11000 ||
    err?.errorResponse?.code === 11000
  );
}

/**
 * Create the authentication service with injectable dependencies for deterministic testing.
 */
export function createAuthService({
  env,
  UserModel = User,
  hashFn = hashPassword,
  verifyFn = verifyPassword,
  getDummyHashFn = getDummyPasswordHash,
  signTokenFn = signAccessToken,
} = {}) {
  async function registerUser({ name, email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    const existing = await UserModel.findOne({ email: normalizedEmail });
    if (existing) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    const hashedPassword = await hashFn(password);

    let createdUser;
    try {
      // Explicitly lock role to 'developer' regardless of upstream payloads.
      createdUser = await UserModel.create({
        name: trimmedName,
        email: normalizedEmail,
        password: hashedPassword,
        role: 'developer',
      });
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ApiError(409, 'An account with this email already exists');
      }
      throw err;
    }

    const token = signTokenFn({
      userId: createdUser._id,
      secret: env.JWT_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
    });

    return {
      user: formatPublicUser(createdUser),
      token,
    };
  }

  async function loginUser({ email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await UserModel.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      // Execute a dummy bcrypt check so unknown-email requests match real verification work.
      await verifyFn(password, await getDummyHashFn());
      throw new ApiError(401, 'Invalid email or password');
    }

    const isPasswordValid = await verifyFn(password, user.password);
    if (!isPasswordValid) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const token = signTokenFn({
      userId: user._id,
      secret: env.JWT_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
    });

    return {
      user: formatPublicUser(user),
      token,
    };
  }

  async function createAdminAccount({ name, email, password }) {
    const parsed = adminSeedSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw new ApiError(400, `Invalid administrator details: ${details}`);
    }

    const existing = await UserModel.findOne({ email: parsed.data.email });
    if (existing) {
      if (existing.role === 'admin') {
        return {
          created: false,
          user: formatPublicUser(existing),
        };
      }
      throw new ApiError(
        409,
        'An account with this email already exists with a non-admin role and will not be promoted',
      );
    }

    const hashedPassword = await hashFn(parsed.data.password);

    let createdAdmin;
    try {
      createdAdmin = await UserModel.create({
        name: parsed.data.name,
        email: parsed.data.email,
        password: hashedPassword,
        role: 'admin',
      });
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ApiError(409, 'An account with this email already exists');
      }
      throw err;
    }

    return {
      created: true,
      user: formatPublicUser(createdAdmin),
    };
  }

  return {
    registerUser,
    loginUser,
    createAdminAccount,
  };
}
