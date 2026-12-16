import mongoose from 'mongoose';
import { User, formatPublicUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/jwt.js';

function isValidObjectIdString(id) {
  return (
    typeof id === 'string' &&
    mongoose.Types.ObjectId.isValid(id) &&
    String(new mongoose.Types.ObjectId(id)) === id
  );
}

/**
 * Create JWT authentication middleware that reloads the current user from MongoDB.
 */
export function createAuthenticate({
  env,
  UserModel = User,
  verifyTokenFn = verifyAccessToken,
  isValidSubjectId = isValidObjectIdString,
}) {
  return asyncHandler(async (req, _res, next) => {
    const authHeader = req.headers?.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      throw new ApiError(401, 'Authentication token is required');
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      throw new ApiError(401, 'Invalid authorization header format');
    }

    const decoded = verifyTokenFn({
      token: parts[1],
      secret: env.JWT_SECRET,
    });

    if (!isValidSubjectId(decoded.sub)) {
      throw new ApiError(401, 'Invalid authentication token subject');
    }

    // Do not catch unexpected database errors here; asyncHandler forwards them to errorHandler (500).
    const user = await UserModel.findById(decoded.sub).select('-password');
    if (!user) {
      throw new ApiError(401, 'Authentication failed: user no longer exists');
    }

    req.user = formatPublicUser(user);
    next();
  });
}
