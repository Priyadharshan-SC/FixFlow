import { formatPublicUser } from '../models/User.js';
import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create authentication route handlers bound to an auth service instance.
 */
export function createAuthController({ authService }) {
  async function register(req, res) {
    const result = await authService.registerUser(req.body);
    const response = new ApiResponse(201, result, 'Registration successful');
    return res.status(201).json(response.toJSON());
  }

  async function login(req, res) {
    const result = await authService.loginUser(req.body);
    const response = new ApiResponse(200, result, 'Login successful');
    return res.status(200).json(response.toJSON());
  }

  async function getMe(req, res) {
    const response = new ApiResponse(
      200,
      { user: formatPublicUser(req.user) },
      'User profile retrieved',
    );
    return res.status(200).json(response.toJSON());
  }

  return {
    register,
    login,
    getMe,
  };
}
