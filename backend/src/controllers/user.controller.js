import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create HTTP handlers for developer directory lookup.
 */
export function createUserController({ userService }) {
  async function listDevelopers(req, res) {
    const result = await userService.listDevelopers({ query: req.query });
    const response = new ApiResponse(200, result, 'Developers retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  return {
    listDevelopers,
  };
}
