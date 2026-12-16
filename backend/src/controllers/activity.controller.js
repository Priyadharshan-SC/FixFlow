import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create HTTP handlers for per-issue activity history retrieval.
 */
export function createActivityController({ activityService }) {
  async function getIssueActivity(req, res) {
    const result = await activityService.getIssueActivity({
      id: req.params.id,
      query: req.query,
    });
    const response = new ApiResponse(200, result, 'Issue activity retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  return {
    getIssueActivity,
  };
}
