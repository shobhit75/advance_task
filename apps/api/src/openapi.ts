export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "WorkSphere Platform API",
    version: "1.0.0",
    description: "Versioned business APIs for organisations, work, workflow, and audit.",
  },
  servers: [{ url: "/v1" }, { url: "http://localhost/api/v1" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "access_token" },
    },
  },
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
  paths: {
    "/auth/login": {
      post: {
        security: [],
        summary: "Login",
        requestBody: {
          content: {
            "application/json": {
              example: { email: "owner@acme.local", password: "Password123!" },
            },
          },
        },
        responses: { "200": { description: "Tokens and user" } },
      },
    },
    "/auth/refresh": { post: { security: [], summary: "Rotate refresh token", responses: { "200": { description: "New tokens" } } } },
    "/auth/logout": { post: { summary: "Revoke refresh family", responses: { "204": { description: "Logged out" } } } },
    "/me": { get: { summary: "Current user", responses: { "200": { description: "Profile" } } } },
    "/organisations": {
      get: { summary: "List organisations", responses: { "200": { description: "Org list" } } },
      post: { summary: "Create organisation (platform admin)", responses: { "201": { description: "Created" } } },
    },
    "/teams": { get: { summary: "List teams" }, post: { summary: "Create team" } },
    "/invitations": { get: { summary: "List invitations" }, post: { summary: "Invite user" } },
    "/projects": { get: { summary: "List projects" }, post: { summary: "Create project" } },
    "/projects/{id}/milestones": { post: { summary: "Create milestone" } },
    "/tasks": { get: { summary: "List tasks" }, post: { summary: "Create task" } },
    "/tasks/{id}": { patch: { summary: "Update task" } },
    "/tasks/{id}/subtasks": { post: { summary: "Create subtask" } },
    "/tasks/{id}/comments": { get: { summary: "List comments" }, post: { summary: "Add comment" } },
    "/tasks/{id}/attachments": { post: { summary: "Upload attachment" } },
    "/activity": { get: { summary: "Activity timeline" } },
    "/workflow-rules": { get: { summary: "List rules" }, post: { summary: "Create rule" } },
    "/notifications": { get: { summary: "List notifications" } },
    "/audit-logs": { get: { summary: "Search audit logs" } },
    "/webhooks": { get: { summary: "List webhook endpoints" }, post: { summary: "Register webhook" } },
    "/billing/checkout": { post: { summary: "Stripe sandbox checkout stub" } },
  },
};
