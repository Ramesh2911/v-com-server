const { ok, body, security } = require('../components');
const vendorPaths = require('./vendor');

const post = {
  tags: ['Vendor'],
  summary: 'Add services from master catalog to vendor profile',
  description:
    'Adds one or more active categories (from GET /services) to the logged-in vendor\'s services. ' +
    'IDs already linked are skipped (no duplicates) and excluded from `services`. ' +
    'Response keys match the app contract; values come from the DB.',
  security: security(),
  requestBody: body(
    {
      type: 'object',
      required: ['category_ids'],
      properties: {
        category_ids: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Active category IDs selected from GET /services',
          example: [31, 32, 53],
        },
      },
    },
    { category_ids: [31, 32, 53] }
  ),
  responses: {
    201: {
      description: 'Services added (added_count = newly linked; services = newly added only, in request order)',
      content: {
        'application/json': {
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessEnvelope' },
              {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      added_count: { type: 'integer', example: 3 },
                      services: { type: 'array', items: { $ref: '#/components/schemas/VendorAddedService' } },
                    },
                  },
                },
              },
            ],
          },
          example: {
            success: true,
            message: 'Services added successfully',
            data: {
              added_count: 3,
              services: [
                { id: 31, name: 'Fabrication and Welding', module_name: 'Home Improvement', module_code: 'home_improvement', is_active: true, base_price: 799, photo: 'https://v-com-server.onrender.com/uploads/categories/welding.jpg' },
                { id: 32, name: 'CCTV and Automation', module_name: 'Security', module_code: 'security', is_active: true, base_price: 999, photo: 'https://v-com-server.onrender.com/uploads/categories/cctv.jpg' },
                { id: 53, name: 'Plumbing Solutions', module_name: 'Repair', module_code: 'repair', is_active: true, base_price: 399, photo: 'https://v-com-server.onrender.com/uploads/categories/plumbing.jpg' },
              ],
            },
          },
        },
      },
    },
    400: {
      description: 'Empty or invalid category_ids',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/Error' },
          example: { success: false, message: 'Please select at least one valid service category' },
        },
      },
    },
    401: { $ref: '#/components/responses/Unauthorized' },
    403: { $ref: '#/components/responses/Forbidden' },
    404: {
      description: 'One or more category IDs do not exist or are inactive',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/Error' },
          example: { success: false, message: 'Invalid or inactive service category ID' },
        },
      },
    },
  },
};

// merged export: all existing vendor paths + the new POST on /vendor/services
module.exports = {
  ...vendorPaths,
  '/vendor/services': {
    ...vendorPaths['/vendor/services'],
    post,
  },
};
