import { OpenAPIHono, createRoute, z, type RouteConfig } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { stream } from "hono/streaming";
import {
  createDraft,
  createDraftShape,
  designFileEnvelopeSchema,
  designReportSchema,
  dpmmSchema,
  exportZpl,
  exportZplInputSchema,
  exportZplReportSchema,
  getSchema,
  importZpl,
  importZplReportSchema,
  INSIDE_DESIGN_FILE,
  INSIDE_OBJECT_ENTRY,
  patchDesign,
  patchDesignShape,
  schemaResultSchema,
  schemaToolError,
  strictShape,
  toolErrorSchema,
  validateDraft,
  validateDraftReportSchema,
  validateZpl,
  validateZplReportSchema,
  zplInputShape,
  type DesignFileJson,
} from "@zplab/headless";
import { requireToken, toolError } from "./auth.js";
import type { Db } from "./db.js";
import type { Printers } from "./printers.js";
import { MAX_DEADLINE_MS, queryPrinter, replyLineSchema, sendResultSchema, sendToPrinter, type ReplyLine } from "./printerSocket.js";
import {
  addVersion,
  archiveTemplate,
  createTemplate,
  getTemplateWithCurrent,
  getVersion,
  listTemplates,
  listVersions,
  publishTemplate,
  rollback,
  TemplateError,
  updateTemplate,
} from "./templates.js";

export interface AppOptions {
  token: string;
  version: string;
  printers: Printers;
  db: Db;
}

/** Same bound as the MCP transport, see packages/mcp-server/src/http.ts. */
const MAX_BODY_BYTES = 16 * 1024 * 1024;

const strictBody = <T extends z.ZodRawShape>(shape: T, belongs = "") => strictShape(shape, "field", "This route", belongs);

// The generator documents a multi-value literal by its first value only, so the enum restates every value.
const dpmmDoc = dpmmSchema.meta({ type: "number", enum: [...dpmmSchema.values] });
const draftBody = { ...createDraftShape, dpmm: dpmmDoc };
const zplBody = { ...zplInputShape, dpmm: z.optional(dpmmDoc) };

const json = <T extends z.ZodType>(schema: T, description: string) => ({ content: { "application/json": { schema } }, description });
const refusals = {
  400: json(toolErrorSchema, "What the input lacks"),
  401: json(toolErrorSchema, "Missing or wrong bearer token"),
  413: json(toolErrorSchema, "Body over 16 MiB"),
  415: json(toolErrorSchema, "Body is not application/json"),
  500: json(toolErrorSchema, "A server fault"),
};

const post = <T extends z.ZodRawShape, R extends z.ZodType>(operationId: string, path: string, body: T, belongs: string, result: R, summary: string) =>
  createRoute({
    method: "post",
    operationId,
    path,
    summary,
    security: [{ bearerAuth: [] }],
    request: { body: { ...json(strictBody(body, belongs), "request"), required: true } },
    responses: { 200: json(result, "The result and its report"), ...refusals },
  });

const printerPost = <P extends string, T extends z.ZodRawShape, A extends RouteConfig["responses"][number]>(operationId: string, path: P, body: T, answer: A, summary: string) =>
  createRoute({
    method: "post",
    operationId,
    path,
    summary,
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ id: z.string() }), body: { ...json(strictBody(body), "request"), required: true } },
    responses: { 200: answer, 404: json(toolErrorSchema, "No printer with this id"), ...refusals },
  });

const routes = {
  draft: post("createDraft", "/draft", draftBody, INSIDE_OBJECT_ENTRY, designReportSchema, "Build a design file from a size and a list of objects"),
  validate: post("validateDraft", "/validate", designFileEnvelopeSchema.shape, INSIDE_DESIGN_FILE, validateDraftReportSchema, "Report a design file"),
  patch: post("patchDesign", "/patch", patchDesignShape, INSIDE_DESIGN_FILE, designReportSchema, "Edit a design file by operations"),
  export: post("exportZpl", "/export", exportZplInputSchema.shape, INSIDE_DESIGN_FILE, exportZplReportSchema, "Generate the ZPL of a design file"),
  import: post("importZpl", "/import", zplBody, "", importZplReportSchema, "Parse raw ZPL into a design file"),
  validateZpl: post("validateZpl", "/validate-zpl", zplBody, "", validateZplReportSchema, "Report raw ZPL without building a design"),
  schema: createRoute({
    method: "get",
    operationId: "getSchema",
    path: "/schema",
    summary: "The object types and props a design file takes",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(schemaResultSchema, "The schema"),
      401: refusals[401],
      500: refusals[500],
    },
  }),
  printers: createRoute({
    method: "get",
    operationId: "listPrinters",
    path: "/printers",
    summary: "The printers the operator configured",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(z.object({ printers: z.array(z.object({ id: z.string(), name: z.string() })) }), "The printers by id and name"),
      401: refusals[401],
      500: refusals[500],
    },
  }),
  sendToPrinter: printerPost("sendToPrinter", "/printers/{id}/send", { zpl: z.string() }, json(sendResultSchema, "How the send ended"), "Send ZPL to a printer without waiting for a reply"),
  queryPrinter: printerPost(
    "queryPrinter",
    "/printers/{id}/query",
    { zpl: z.string(), deadlineMs: z.number().int().min(1).max(MAX_DEADLINE_MS).meta({ description: "Counts from the end of the write." }) },
    { content: { "application/x-ndjson": { schema: replyLineSchema } }, description: "The reply as it arrives, one JSON object per line. Closing the request ends the read." },
    "Send ZPL to a printer and stream its reply",
  ),
  health: createRoute({
    method: "get",
    operationId: "health",
    path: "/health",
    summary: "Liveness and the running version",
    responses: { 200: json(z.object({ ok: z.literal(true), version: z.string() }), "Alive") },
  }),
};

export const noSuchRoute = (c: Context) => c.json(toolError("no such route"), 404);

// ---- template library ----

const templateStatusSchema = z.enum(["draft", "approved", "archived"]);

const designFileSchema = z
  .custom<DesignFileJson>((value) => typeof value === "object" && value !== null && "label" in value)
  .meta({ type: "object", additionalProperties: {}, description: "A ZPLab design file, with its label and pages" });

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  folder: z.string(),
  widthMm: z.number(),
  heightMm: z.number(),
  dpi: z.number().int(),
  status: templateStatusSchema,
  currentVersion: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const templateVersionSchema = z.object({
  id: z.string(),
  templateId: z.string(),
  version: z.number().int(),
  note: z.string().nullable(),
  author: z.string().nullable(),
  sha256: z.string(),
  createdAt: z.string(),
});

const versionDetailSchema = templateVersionSchema.extend({ designFile: designFileSchema });

const idParams = z.object({ id: z.string() });
const versionParams = z.object({ id: z.string(), version: z.string().regex(/^\d+$/, "must be a version number") });
const versionOf = (raw: string) => Number.parseInt(raw, 10);

const templateRoutes = {
  list: createRoute({
    method: "get",
    operationId: "listTemplates",
    path: "/templates",
    summary: "Search the template library",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        folder: z.string().optional(),
        q: z.string().optional(),
        status: templateStatusSchema.optional().meta({ description: "Defaults to every status but archived." }),
      }),
    },
    responses: { 200: json(z.object({ templates: z.array(templateSchema) }), "Newest first"), ...refusals },
  }),
  create: createRoute({
    method: "post",
    operationId: "createTemplate",
    path: "/templates",
    summary: "Create a template with its first version",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody(
            {
              name: z.string().min(1),
              folder: z.string().optional(),
              designFile: designFileSchema,
              note: z.string().optional(),
              author: z.string().optional(),
            },
            INSIDE_DESIGN_FILE,
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: { 200: json(templateSchema, "The template"), ...refusals },
  }),
  detail: createRoute({
    method: "get",
    operationId: "getTemplate",
    path: "/templates/{id}",
    summary: "A template and the body of its current version",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ template: templateSchema, current: versionDetailSchema }), "The template and its head version"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  patch: createRoute({
    method: "patch",
    operationId: "patchTemplate",
    path: "/templates/{id}",
    summary: "Rename, move or re-status a template",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody({
            name: z.string().min(1).optional(),
            folder: z.string().optional(),
            status: templateStatusSchema.optional().meta({ description: "archived is the same as DELETE." }),
          }),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateSchema, "The template"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  remove: createRoute({
    method: "delete",
    operationId: "archiveTemplate",
    path: "/templates/{id}",
    summary: "Archive a template; its versions stay for the print log",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(templateSchema, "The archived template"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  versions: createRoute({
    method: "get",
    operationId: "listTemplateVersions",
    path: "/templates/{id}/versions",
    summary: "The versions of a template, without their bodies",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ versions: z.array(templateVersionSchema) }), "Newest first"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  addVersion: createRoute({
    method: "post",
    operationId: "addTemplateVersion",
    path: "/templates/{id}/versions",
    summary: "Append a version and move the template's head to it",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody(
            { designFile: designFileSchema, note: z.string().optional(), author: z.string().optional() },
            INSIDE_DESIGN_FILE,
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateVersionSchema, "The new version"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
  versionDetail: createRoute({
    method: "get",
    operationId: "getTemplateVersion",
    path: "/templates/{id}/versions/{version}",
    summary: "The body of one version",
    security: [{ bearerAuth: [] }],
    request: { params: versionParams },
    responses: {
      200: json(versionDetailSchema, "The version and its design"),
      404: json(toolErrorSchema, "No such template or version"),
      ...refusals,
    },
  }),
  rollback: createRoute({
    method: "post",
    operationId: "rollbackTemplate",
    path: "/templates/{id}/rollback/{version}",
    summary: "Copy an old version into a new head version",
    security: [{ bearerAuth: [] }],
    request: { params: versionParams },
    responses: {
      200: json(templateVersionSchema, "The new version"),
      404: json(toolErrorSchema, "No such template or version"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
  publish: createRoute({
    method: "post",
    operationId: "publishTemplate",
    path: "/templates/{id}/publish",
    summary: "Mark a draft as approved",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(templateSchema, "The approved template"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
};

/** The app without a listener, so tests drive it through `app.request()`. */
export function createApp({ token, version, printers, db }: AppOptions) {
  if (token === "") throw new Error("the bearer token must not be empty");
  const app = new OpenAPIHono({
    defaultHook: (result, c) => (result.success ? undefined : c.json(schemaToolError(result.error, "body"), 400)),
  }).basePath("/api/v1");

  // Hono and the validator answer in plain text, so every refusal is mapped to the ToolError shape.
  app.onError((err, c) => {
    if (err instanceof TemplateError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : 409);
    if (err instanceof HTTPException) return c.json(toolError(err.message || "request refused"), err.status);
    process.stderr.write(`${err.stack ?? err.message}\n`);
    return c.json(toolError("internal error"), 500);
  });
  app.notFound(noSuchRoute);

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", { type: "http", scheme: "bearer" });
  app.doc31("/openapi.json", { openapi: "3.1.0", info: { title: "ZPLab server", version } });
  app.openapi(routes.health, (c) => c.json({ ok: true as const, version }, 200));

  // Registered after the two public routes, so they alone answer without a token.
  app.use("*", requireToken(token));
  app.post("*", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json(toolError("body exceeds 16 MiB"), 413) }));

  app.openapi(routes.draft, (c) => {
    const r = createDraft(c.req.valid("json"));
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.validate, (c) => {
    const r = validateDraft(c.req.valid("json").designFile);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.patch, (c) => {
    const { designFile, operations } = c.req.valid("json");
    const r = patchDesign(designFile, operations);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.export, (c) => {
    const { designFile, metadata, batch } = c.req.valid("json");
    const r = exportZpl(designFile, { metadata, batch });
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.import, (c) => {
    const { zpl, dpmm, widthMm, heightMm } = c.req.valid("json");
    const r = importZpl(zpl, dpmm, widthMm, heightMm);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.validateZpl, (c) => {
    const { zpl, dpmm, widthMm, heightMm } = c.req.valid("json");
    const r = validateZpl(zpl, dpmm, widthMm, heightMm);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.schema, (c) => c.json(getSchema(), 200));

  app.openapi(templateRoutes.list, (c) => {
    const { folder, q, status } = c.req.valid("query");
    return c.json({ templates: listTemplates(db, { folder, q, status }) }, 200);
  });
  app.openapi(templateRoutes.create, (c) => c.json(createTemplate(db, c.req.valid("json")), 200));
  app.openapi(templateRoutes.detail, (c) => c.json(getTemplateWithCurrent(db, c.req.valid("param").id), 200));
  app.openapi(templateRoutes.patch, (c) => {
    const { id } = c.req.valid("param");
    return c.json(updateTemplate(db, id, c.req.valid("json")), 200);
  });
  app.openapi(templateRoutes.remove, (c) => c.json(archiveTemplate(db, c.req.valid("param").id), 200));
  app.openapi(templateRoutes.versions, (c) => c.json({ versions: listVersions(db, c.req.valid("param").id) }, 200));
  app.openapi(templateRoutes.addVersion, (c) => {
    const { id } = c.req.valid("param");
    return c.json(addVersion(db, id, c.req.valid("json")), 200);
  });
  app.openapi(templateRoutes.versionDetail, (c) => {
    const { id, version } = c.req.valid("param");
    return c.json(getVersion(db, id, versionOf(version)), 200);
  });
  app.openapi(templateRoutes.rollback, (c) => {
    const { id, version } = c.req.valid("param");
    return c.json(rollback(db, id, versionOf(version)), 200);
  });
  app.openapi(templateRoutes.publish, (c) => c.json(publishTemplate(db, c.req.valid("param").id), 200));

  // The answer leaves out host and port, since a printer is named by id.
  app.openapi(routes.printers, (c) => c.json({ printers: [...printers.values()].map(({ id, name }) => ({ id, name })) }, 200));
  app.openapi(routes.sendToPrinter, async (c) => {
    const printer = printers.get(c.req.valid("param").id);
    if (!printer) return c.json(toolError("no such printer"), 404);
    return c.json(await sendToPrinter(printer, c.req.valid("json").zpl), 200);
  });
  app.openapi(routes.queryPrinter, (c) => {
    const printer = printers.get(c.req.valid("param").id);
    if (!printer) return c.json(toolError("no such printer"), 404);
    const { zpl, deadlineMs } = c.req.valid("json");
    c.header("Content-Type", "application/x-ndjson");
    // nginx buffers a proxied answer by default, which would hold the reply back until the read ends.
    c.header("X-Accel-Buffering", "no");
    // The route types take x-ndjson for a JSON type and allow it no answer, so the cast is needed.
    return stream(c, async (out) => {
      const stop = new AbortController();
      out.onAbort(() => stop.abort());
      const line = (reply: ReplyLine) => out.write(`${JSON.stringify(reply)}\n`);
      const last = await queryPrinter(printer, zpl, deadlineMs, stop.signal, (text) => void line({ kind: "text", text }));
      if (last !== "stopped") await line(last);
    }) as never;
  });
  return app;
}
