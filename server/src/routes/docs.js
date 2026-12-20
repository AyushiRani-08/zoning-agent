const { Router } = require('express');
const openapiSpec = require('../docs/openapi.json');

const router = Router();

router.get('/openapi.json', (req, res) => {
  res.json(openapiSpec);
});

router.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Zoning Feasibility Agent — API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({ url: '/api/docs/openapi.json', dom_id: '#swagger-ui' });
    };
  </script>
</body>
</html>`);
});

module.exports = router;
