import { ApiResponse } from '../utils/ApiResponse.js';

/**
 * Create HTTP handlers for issue CRUD, assignment, and workflow transitions.
 */
export function createIssueController({ issueService }) {
  async function createIssue(req, res) {
    const issue = await issueService.createIssue({
      ...req.body,
      actor: req.user,
    });
    const response = new ApiResponse(201, { issue }, 'Issue created successfully');
    return res.status(201).json(response.toJSON());
  }

  async function listIssues(req, res) {
    const result = await issueService.listIssues({
      query: req.query,
      actor: req.user,
    });
    const response = new ApiResponse(200, result, 'Issues retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  async function getIssueById(req, res) {
    const issue = await issueService.getIssueById({ id: req.params.id });
    const response = new ApiResponse(200, { issue }, 'Issue retrieved successfully');
    return res.status(200).json(response.toJSON());
  }

  async function updateIssue(req, res) {
    const issue = await issueService.updateIssue({
      id: req.params.id,
      updates: req.body,
      actor: req.user,
    });
    const response = new ApiResponse(200, { issue }, 'Issue updated successfully');
    return res.status(200).json(response.toJSON());
  }

  async function assignIssue(req, res) {
    const issue = await issueService.assignIssue({
      id: req.params.id,
      assigneeId: req.body.assigneeId,
      actor: req.user,
    });
    const response = new ApiResponse(200, { issue }, 'Issue assignment updated successfully');
    return res.status(200).json(response.toJSON());
  }

  async function updateIssueStatus(req, res) {
    const issue = await issueService.updateIssueStatus({
      id: req.params.id,
      status: req.body.status,
      actor: req.user,
    });
    const response = new ApiResponse(200, { issue }, 'Issue status updated successfully');
    return res.status(200).json(response.toJSON());
  }

  async function deleteIssue(req, res) {
    const result = await issueService.deleteIssue({
      id: req.params.id,
      actor: req.user,
    });
    const response = new ApiResponse(200, result, 'Issue deleted successfully');
    return res.status(200).json(response.toJSON());
  }

  return {
    createIssue,
    listIssues,
    getIssueById,
    updateIssue,
    assignIssue,
    updateIssueStatus,
    deleteIssue,
  };
}
