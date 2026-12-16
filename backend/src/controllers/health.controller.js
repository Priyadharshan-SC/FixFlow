import { getDatabaseStatus as defaultGetDatabaseStatus } from '../config/database.js';
import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create the health controller with injectable database status inspection for testing.
 */
export function createHealthController({ getDatabaseStatus = defaultGetDatabaseStatus } = {}) {
  async function getHealth(req, res) {
    // Note: Mongoose readyState is a connection-state indicator, not a live database query test.
    const { isConnected, state } = getDatabaseStatus();

    const healthData = {
      application: 'FixFlow',
      status: isConnected ? 'healthy' : 'unhealthy',
      database: state,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };

    if (isConnected) {
      const response = new ApiResponse(200, healthData, 'FixFlow API is healthy');
      return res.status(200).json(response.toJSON());
    }

    const response = new ApiResponse(503, healthData, 'FixFlow API is unhealthy');
    return res.status(503).json(response.toJSON());
  }

  return { getHealth };
}

export const { getHealth } = createHealthController();
