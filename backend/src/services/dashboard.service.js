import { ACTIVITY_ACTIONS } from '../constants/activity.constants.js';
import { ActivityLog, formatDashboardActivity } from '../models/ActivityLog.js';
import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';
import { toObjectIdIfValid } from '../utils/transaction.js';
import { resolveAssigneeSummaries } from './activity.service.js';

/**
 * Create the team & personal dashboard aggregation service.
 */
export function createDashboardService({
  IssueModel = Issue,
  ActivityLogModel = ActivityLog,
  UserModel = User,
} = {}) {
  async function getStats({ actor }) {
    const userObjectId = toObjectIdIfValid(actor.id);

    const pipeline = [
      {
        $group: {
          _id: null,
          totalIssues: { $sum: 1 },
          openIssues: {
            $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] },
          },
          inProgressIssues: {
            $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] },
          },
          resolvedIssues: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
          unassignedIssues: {
            $sum: { $cond: [{ $eq: ['$assignee', null] }, 1, 0] },
          },
          low: {
            $sum: { $cond: [{ $eq: ['$priority', 'low'] }, 1, 0] },
          },
          medium: {
            $sum: { $cond: [{ $eq: ['$priority', 'medium'] }, 1, 0] },
          },
          high: {
            $sum: { $cond: [{ $eq: ['$priority', 'high'] }, 1, 0] },
          },
          critical: {
            $sum: { $cond: [{ $eq: ['$priority', 'critical'] }, 1, 0] },
          },
          reportedByMe: {
            $sum: { $cond: [{ $eq: ['$reporter', userObjectId] }, 1, 0] },
          },
          assignedToMe: {
            $sum: { $cond: [{ $eq: ['$assignee', userObjectId] }, 1, 0] },
          },
          activeAssignedToMe: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$assignee', userObjectId] },
                    { $in: ['$status', ['open', 'in_progress']] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          resolvedAssignedToMe: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$assignee', userObjectId] },
                    { $eq: ['$status', 'resolved'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ];

    const rows = await IssueModel.aggregate(pipeline);
    const summary = rows[0] ?? {};

    const totalIssues = summary.totalIssues ?? 0;
    const resolvedIssues = summary.resolvedIssues ?? 0;
    const resolutionRate =
      totalIssues === 0 ? 0 : Math.round((resolvedIssues / totalIssues) * 1000) / 10;

    return {
      overview: {
        totalIssues,
        openIssues: summary.openIssues ?? 0,
        inProgressIssues: summary.inProgressIssues ?? 0,
        resolvedIssues,
        unassignedIssues: summary.unassignedIssues ?? 0,
        resolutionRate,
      },
      priorityDistribution: {
        low: summary.low ?? 0,
        medium: summary.medium ?? 0,
        high: summary.high ?? 0,
        critical: summary.critical ?? 0,
      },
      personal: {
        reportedByMe: summary.reportedByMe ?? 0,
        assignedToMe: summary.assignedToMe ?? 0,
        activeAssignedToMe: summary.activeAssignedToMe ?? 0,
        resolvedAssignedToMe: summary.resolvedAssignedToMe ?? 0,
      },
    };
  }

  async function getRecentActivity({ query, actor }) {
    const { limit } = query;
    const issueCollectionName = IssueModel.collection?.name ?? 'issues';
    const userCollectionName = UserModel.collection?.name ?? 'users';

    const visibilityMatch =
      actor.role === 'admin'
        ? { $or: [{ issueDeleted: false }, { action: ACTIVITY_ACTIONS.ISSUE_DELETED }] }
        : { issueDeleted: false };

    const pipeline = [
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $lookup: {
          from: issueCollectionName,
          localField: 'issue',
          foreignField: '_id',
          pipeline: [{ $project: { _id: 1, title: 1 } }],
          as: 'issueDoc',
        },
      },
      {
        $addFields: {
          issueDeleted: { $eq: [{ $size: '$issueDoc' }, 0] },
          issueTitle: { $ifNull: [{ $arrayElemAt: ['$issueDoc.title', 0] }, null] },
        },
      },
      { $match: visibilityMatch },
      { $limit: limit },
      {
        $lookup: {
          from: userCollectionName,
          localField: 'actor',
          foreignField: '_id',
          pipeline: [{ $project: { _id: 1, name: 1, role: 1 } }],
          as: 'actorDoc',
        },
      },
      {
        $addFields: {
          actor: { $arrayElemAt: ['$actorDoc', 0] },
        },
      },
      {
        $project: {
          _id: 1,
          issue: 1,
          issueId: 1,
          issueTitle: 1,
          issueDeleted: 1,
          actor: 1,
          action: 1,
          changes: 1,
          createdAt: 1,
        },
      },
    ];

    const activities = await ActivityLogModel.aggregate(pipeline);
    const existingActivities = activities.filter((entry) => !entry.issueDeleted);
    const assigneeSummaries = await resolveAssigneeSummaries(UserModel, existingActivities);

    return {
      activities: activities.map((entry) => formatDashboardActivity(entry, assigneeSummaries)),
    };
  }

  return {
    getStats,
    getRecentActivity,
  };
}
