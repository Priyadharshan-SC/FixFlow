import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create HTTP handlers for dashboard statistics and recent activity feed.
 */
export function createDashboardController({ dashboardService }) {
  async function getStats(req, res) {
    const stats = await dashboardService.getStats({ actor: req.user });
    const response = new ApiResponse(200, stats, 'Dashboard statistics retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  async function getRecentActivity(req, res) {
    const feed = await dashboardService.getRecentActivity({
      query: req.query,
      actor: req.user,
    });
    const response = new ApiResponse(200, feed, 'Recent activity retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  return {
    getStats,
    getRecentActivity,
  };
}
