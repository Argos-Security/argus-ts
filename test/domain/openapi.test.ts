import { describe, expect, it } from 'vitest';
import { OpenApiSpec } from '../../src/domain/validation/openapi-spec';
import { OpenApiValidator } from '../../src/domain/validation/openapi-validator';

const specJson = JSON.stringify({
  openapi: '3.1.0',
  paths: {
    '/api/todos': {
      get: {
        parameters: [{ in: 'query', name: 'cursor', required: true }],
        responses: {},
      },
      post: {
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['text'],
                properties: { text: { type: 'string' }, done: { type: 'boolean' } },
              },
            },
          },
        },
      },
    },
    '/api/todos/{id}': {
      get: { responses: {} },
    },
  },
});

describe('OpenApiSpec.parse', () => {
  it('returns null for empty or invalid input', () => {
    expect(OpenApiSpec.parse(null)).toBeNull();
    expect(OpenApiSpec.parse('')).toBeNull();
    expect(OpenApiSpec.parse('not json')).toBeNull();
    expect(OpenApiSpec.parse('null')).toBeNull();
  });

  it('parses paths and lower-cases operations', () => {
    const spec = OpenApiSpec.parse(specJson);
    expect(spec).not.toBeNull();
    expect(spec!.paths).toHaveLength(2);
    expect(spec!.paths[0].operations.get).toBeDefined();
    expect(spec!.paths[0].operations.post).toBeDefined();
  });

  it('handles a document without paths as an empty spec', () => {
    const spec = OpenApiSpec.parse('{}');
    expect(spec!.paths).toHaveLength(0);
  });
});

describe('OpenApiValidator', () => {
  const spec = OpenApiSpec.parse(specJson)!;

  it('reports UNKNOWN_ROUTE (severity 80) for unmatched paths', () => {
    const result = OpenApiValidator.validate(spec, 'GET', '/nope', {}, {});
    expect(result.route_matched).toBe(false);
    expect(result.valid).toBe(false);
    expect(result.violations[0]).toMatchObject({ type: 'UNKNOWN_ROUTE', severity: 80 });
  });

  it('matches templated paths', () => {
    const result = OpenApiValidator.validate(spec, 'GET', '/api/todos/42', {}, {});
    expect(result.route_matched).toBe(true);
    expect(result.matched_path).toBe('/api/todos/{id}');
    expect(result.valid).toBe(true);
  });

  it('reports UNKNOWN_ROUTE when the method is not defined', () => {
    const result = OpenApiValidator.validate(spec, 'DELETE', '/api/todos', {}, {});
    expect(result.route_matched).toBe(true);
    expect(result.violations[0]).toMatchObject({ type: 'UNKNOWN_ROUTE', severity: 80 });
  });

  it('flags a non-JSON body with INVALID_BODY severity 50', () => {
    const result = OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, '{oops');
    expect(result.valid).toBe(false);
    expect(result.violations[0]).toMatchObject({ type: 'INVALID_BODY', severity: 50 });
  });

  it('accepts a valid JSON body', () => {
    expect(OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, '{"text":"hi"}').valid).toBe(true);
    expect(OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, { text: 'hi' }).valid).toBe(true);
  });

  it('does not require a body on routes without requestBody', () => {
    expect(OpenApiValidator.validate(spec, 'GET', '/api/todos', {}, { cursor: 'c' }, 'anything').valid).toBe(true);
  });

  it('treats an absent body as valid even when JSON is declared', () => {
    expect(OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, null).valid).toBe(true);
  });

  it('reports MISSING_PARAM (severity 60) for a required query parameter', () => {
    const result = OpenApiValidator.validate(spec, 'GET', '/api/todos', {}, {});
    expect(result.valid).toBe(false);
    expect(result.violations[0]).toMatchObject({
      type: 'MISSING_PARAM', field: 'cursor', severity: 60,
    });
    expect(OpenApiValidator.validate(spec, 'GET', '/api/todos', {}, { cursor: 'abc' }).valid).toBe(true);
  });

  it('reports MISSING_PARAM for a required header (case-insensitive)', () => {
    const withHeader = OpenApiSpec.parse(JSON.stringify({
      paths: { '/x': { get: { parameters: [{ in: 'header', name: 'X-Tenant', required: true }] } } },
    }))!;
    expect(OpenApiValidator.validate(withHeader, 'GET', '/x', {}, {}).violations[0])
      .toMatchObject({ type: 'MISSING_PARAM', severity: 60 });
    expect(OpenApiValidator.validate(withHeader, 'GET', '/x', { 'x-tenant': 'acme' }, {}).valid).toBe(true);
  });

  it('reports INVALID_BODY when a required body field is missing', () => {
    const result = OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, '{"done":true}');
    expect(result.violations[0]).toMatchObject({
      type: 'INVALID_BODY', field: 'text', severity: 50,
    });
  });

  it('reports TYPE_MISMATCH (severity 30) for a wrong property type', () => {
    const result = OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, '{"text":42}');
    expect(result.violations[0]).toMatchObject({
      type: 'TYPE_MISMATCH', field: 'text', severity: 30,
    });
    const obj = OpenApiValidator.validate(spec, 'POST', '/api/todos', {}, {}, { text: 'ok', done: 'yes' });
    expect(obj.violations[0]).toMatchObject({ type: 'TYPE_MISMATCH', field: 'done', severity: 30 });
  });

  it('resolves local $ref schemas', () => {
    const refSpec = OpenApiSpec.parse(JSON.stringify({
      components: { schemas: { Todo: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } } } },
      paths: {
        '/todos': {
          post: { requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Todo' } } } } },
        },
      },
    }))!;
    expect(OpenApiValidator.validate(refSpec, 'POST', '/todos', {}, {}, '{"text":"x"}').valid).toBe(true);
    expect(OpenApiValidator.validate(refSpec, 'POST', '/todos', {}, {}, '{}').valid).toBe(false);
  });

  it('never throws, even for a malformed document', () => {
    const malformed = new OpenApiSpec([
      { template: '/x', pattern: /^\/x$/, operations: { get: { parameters: 'nope', requestBody: 5 } } },
    ]);
    expect(() => OpenApiValidator.validate(malformed, 'GET', '/x', {}, {}, 'x')).not.toThrow();
    expect(OpenApiValidator.validate(malformed, 'GET', '/x', {}, {}, 'x').valid).toBe(true);
  });
});
