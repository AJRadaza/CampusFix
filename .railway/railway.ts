import { defineRailway, project, service } from 'railway/iac';
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = 'campusfix-api';
export default defineRailway(() => {
  const campusfixApi = service('campusfix-api', {
    build: { buildEnvironment: 'V3', builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    start: 'node server/src/index.js',
    healthcheck: '/api/health',
    healthcheckTimeout: 120,
    replicas: { iad: 1 },
  });

  return project('CampusFix', {
    variables: { managed: false },
    resources: [campusfixApi],
  });
});
