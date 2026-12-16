import { User, formatPublicUser } from '../models/User.js';
import { escapeRegex } from '../utils/regex.js';

/**
 * Create user query service (developer directory for admin assignment).
 */
export function createUserService({ UserModel = User } = {}) {
  async function listDevelopers({ query }) {
    const { page, limit, search } = query;
    const skip = (page - 1) * limit;

    const filter = { role: 'developer' };
    if (search) {
      const escaped = escapeRegex(search);
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [developers, totalItems] = await Promise.all([
      UserModel.find(filter)
        .select('name email role')
        .sort({ name: 1, _id: 1 })
        .skip(skip)
        .limit(limit),
      UserModel.countDocuments(filter),
    ]);

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return {
      developers: developers.map(formatPublicUser),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPreviousPage: totalPages > 0 && page > 1,
      },
    };
  }

  return {
    listDevelopers,
  };
}
